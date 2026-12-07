#!/usr/bin/env python3
"""Prepare videos for a project page.

Usage:
    python3 tools/prepare_video.py content/projects/<slug> clip1.mp4 clip2.mov ...
    python3 tools/prepare_video.py --lead [--from=1.4] [--to=16.4] content/projects/<slug> clip.mp4

For each video, in the order given, this writes into content/projects/<slug>/videos/ a copy for the web named
01.mp4 and its first frame as 01.jpg, which the page shows until the video starts. Numbering continues after
any videos already in the folder.

The copy is 1,920 pixels wide (or the original's width, if smaller), 30 frames a second, in H.264 High profile
at level 4.0, which every browser plays and phones' own decoders accept, at about 10 megabits a second at most:
a 15-second clip from a camera's 4K file of 195 MB comes out near 20 MB. Sound is kept if the original has any.
Location data and other camera details are removed, so a client's address never travels inside a file.

--lead makes the copy for a video that stands at the head of a page and runs by itself in a loop (one video
at a time). It differs in four ways:
  - an original shot at 50 frames a second or more is slowed to half speed, which stays smooth because every
    frame of the original is used once;
  - --from and --to, in seconds of the original, cut away the stillness before the camera starts to move and
    after it stops (leave them out to keep the whole clip);
  - the end dissolves into the beginning over 1.2 seconds, so the loop has no jump;
  - it is silent, lighter (6 megabits a second at most), and comes with a second, smaller copy for phones,
    01-small.mp4 (1,280 pixels wide, 2.5 megabits a second at most).

Needs ffmpeg and ffprobe on the path (https://ffmpeg.org).
"""

import os
import re
import shutil
import subprocess
import sys

WIDTH = 1920
SMALL = 1280
DISSOLVE = 1.2

# High profile at level 4.0 with no more than three reference frames: the form every phone's and computer's own
# decoder accepts at this size. Left to itself the encoder kept five and marked the file level 5.0, which a
# hardware decoder may refuse.
SAFE = ["-profile:v", "high", "-level:v", "4.0", "-refs", "3",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]


def run(args):
    done = subprocess.run(args, capture_output=True, text=True)
    if done.returncode:
        sys.exit(f"ffmpeg stopped:\n{done.stderr[-1500:]}")
    return done.stdout


def probe(source):
    out = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
               "stream=width,r_frame_rate:format=duration", "-of", "default=nw=1", source])
    facts = dict(line.split("=", 1) for line in out.strip().splitlines() if "=" in line)
    top, _, bottom = facts["r_frame_rate"].partition("/")
    return int(facts["width"]), float(top) / float(bottom or 1), float(facts["duration"])


def even(n):
    return int(n) - int(n) % 2


def lead_copy(source, out, width, megabits, start, end, slow):
    """The looping copy: cut, slowed if the original allows it, its end dissolved into its beginning."""
    length = (end - start) * (2 if slow else 1)
    if length < DISSOLVE * 4:
        sys.exit("The part between --from and --to is too short to loop.")
    steps = [f"trim=start={start}:end={end}", "setpts=PTS-STARTPTS", f"scale={width}:-2:flags=lanczos"]
    if slow:
        steps.append("setpts=2*PTS")
    steps += ["fps=30000/1001", "split[a][b]"]
    graph = (f"[0:v]{','.join(steps)};"
             f"[a]trim=start={DISSOLVE},setpts=PTS-STARTPTS[main];[b]trim=end={DISSOLVE},setpts=PTS-STARTPTS[head];"
             f"[main][head]xfade=transition=fade:duration={DISSOLVE}:offset={length - 2 * DISSOLVE:.3f},format=yuv420p[v]")
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", source, "-an", "-map_metadata", "-1",
         "-map_chapters", "-1", "-filter_complex", graph, "-map", "[v]",
         "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-maxrate", f"{megabits}M", "-bufsize", f"{2 * megabits}M",
         *SAFE, "-movflags", "+faststart", out])


def main():
    flags = [a for a in sys.argv[1:] if a.startswith("--")]
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    lead = "--lead" in flags
    cut = {name: float(value) for name, _, value in (f[2:].partition("=") for f in flags) if name in ("from", "to") and value}
    unknown = [f for f in flags if f != "--lead" and f[2:].partition("=")[0] not in ("from", "to")]
    if len(args) < 2 or unknown or (cut and not lead) or (lead and len(args) != 2):
        sys.exit(__doc__)
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        sys.exit("ffmpeg is missing. Install it from https://ffmpeg.org and run this again.")
    project_dir = args[0].rstrip("/")
    sources = args[1:]
    if not os.path.isdir(project_dir):
        sys.exit(f"Folder not found: {project_dir}")
    videos_dir = os.path.join(project_dir, "videos")
    os.makedirs(videos_dir, exist_ok=True)

    taken = [int(m.group(1)) for m in (re.match(r"^(\d+)\.mp4$", name) for name in os.listdir(videos_dir)) if m]
    number = max(taken, default=0)

    lines = []
    for source in sources:
        if not os.path.isfile(source):
            sys.exit(f"File not found: {source}")
        number += 1
        base = f"{number:02d}"
        out = os.path.join(videos_dir, f"{base}.mp4")
        poster = os.path.join(videos_dir, f"{base}.jpg")
        source_width, rate, duration = probe(source)
        width = even(min(WIDTH, source_width))
        note = ""
        if lead:
            start, end = cut.get("from", 0.0), min(cut.get("to", duration), duration)
            slow = rate >= 50
            lead_copy(source, out, width, 6, start, end, slow)
            small = os.path.join(videos_dir, f"{base}-small.mp4")
            lead_copy(source, small, even(min(SMALL, source_width)), 2.5, start, end, slow)
            note = f", {base}-small.mp4 ({os.path.getsize(small) / 1e6:.0f} MB)" + (", at half speed" if slow else "")
        else:
            run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", source,
                 "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1",
                 "-vf", f"scale={width}:-2:flags=lanczos,fps=30000/1001,format=yuv420p",
                 "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-maxrate", "10M", "-bufsize", "20M",
                 *SAFE, "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out])
        # The still is the copy's own first frame, so nothing jumps when the video starts.
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", out, "-frames:v", "1", "-q:v", "3",
             "-pix_fmt", "yuvj420p", poster])
        seconds = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).strip())
        size = os.path.getsize(out) / 1e6
        print(f"{base}: {os.path.basename(source)} -> {base}.mp4 ({seconds:.0f} seconds, {size:.0f} MB){note} and {base}.jpg")
        lines.append('    { "file": "%s", %s"alt": "", "caption": "" }' % (base, '"lead": true, ' if lead else ""))

    print('\nAdd these to "videos" in project.json, then say in "alt" what each video shows:\n')
    print(",\n".join(lines))


if __name__ == "__main__":
    main()
