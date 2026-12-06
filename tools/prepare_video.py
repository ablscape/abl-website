#!/usr/bin/env python3
"""Prepare videos for a project page.

Usage:
    python3 tools/prepare_video.py content/projects/<slug> clip1.mp4 clip2.mov ...

For each video, in the order given, this writes into content/projects/<slug>/videos/ a copy for the web named
01.mp4 and its first frame as 01.jpg, which the page shows until a visitor presses play. Numbering continues
after any videos already in the folder.

The copy is 1,920 pixels wide (or the original's width, if smaller), 30 frames a second, in H.264, which every
browser plays, at about 10 megabits a second at most: a 15-second clip from a camera's 4K file of 195 MB comes
out near 20 MB. The copy is H.264 High profile at level 4.0, which phones' own decoders accept. Sound is kept if the original has any. Location data and other camera details are removed, so
a client's address never travels inside a file.

Needs ffmpeg and ffprobe on the path (https://ffmpeg.org).
"""

import os
import re
import shutil
import subprocess
import sys

WIDTH = 1920


def run(args):
    done = subprocess.run(args, capture_output=True, text=True)
    if done.returncode:
        sys.exit(f"ffmpeg stopped:\n{done.stderr[-1500:]}")
    return done.stdout


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        sys.exit("ffmpeg is missing. Install it from https://ffmpeg.org and run this again.")
    project_dir = sys.argv[1].rstrip("/")
    sources = sys.argv[2:]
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
        probe = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                     "-of", "csv=p=0", source]).strip().split(",")
        width = min(WIDTH, int(probe[0]))
        width -= width % 2
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", source,
             "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1",
             "-vf", f"scale={width}:-2:flags=lanczos,fps=30000/1001,format=yuv420p",
             "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-maxrate", "10M", "-bufsize", "20M",
             # High profile at level 4.0 with no more than three reference frames: the form every phone's and
             # computer's own decoder accepts at this size. Left to itself the encoder kept five and marked the
             # file level 5.0, which a hardware decoder may refuse.
             "-profile:v", "high", "-level:v", "4.0", "-refs", "3",
             "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
             "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out])
        # The still is the copy's own first frame, so nothing jumps when the video starts.
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", out, "-frames:v", "1", "-q:v", "3",
             "-pix_fmt", "yuvj420p", poster])
        seconds = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).strip())
        size = os.path.getsize(out) / 1e6
        print(f"{base}: {os.path.basename(source)} -> {base}.mp4 ({seconds:.0f} seconds, {size:.0f} MB) and {base}.jpg")
        lines.append(f'    {{ "file": "{base}", "alt": "", "caption": "" }}')

    print('\nAdd these to "videos" in project.json, then say in "alt" what each video shows:\n')
    print(",\n".join(lines))


if __name__ == "__main__":
    main()
