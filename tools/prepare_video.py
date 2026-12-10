#!/usr/bin/env python3
"""Prepare videos for a project page.

Usage:
    python3 tools/prepare_video.py content/projects/<slug> clip1.mp4 clip2.mov ...
    python3 tools/prepare_video.py --lead [--from=1.4] [--to=16.4] content/projects/<slug> clip.mp4
    python3 tools/prepare_video.py --lead --rest [--from=1.8] --to=9.55 content/projects/<slug> clip.mp4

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

--lead --rest makes the copy for a leading video that plays once and comes to rest on a chosen picture. --to
names that picture, in seconds of the original: the camera slows over the copy's last three seconds and stops
exactly on it, and the copy holds it for a moment. There is no dissolve, because nothing repeats. Until the
slowing begins every frame of the original is used once, untouched. While the camera slows, the copy's frames
fall between the original's, so ffmpeg works out the pictures in between from the movement in the original
(a plain mix of two neighbouring frames came out soft and shimmering on the brick walk at the picture's foot,
where the movement is greatest). This one also needs numpy (pip install numpy).

Needs ffmpeg and ffprobe on the path (https://ffmpeg.org).
"""

import collections
import os
import re
import shutil
import subprocess
import sys
import tempfile

WIDTH = 1920
SMALL = 1280
DISSOLVE = 1.2
REST = 3.0      # seconds of the copy over which the camera slows to its rest
NEAR = 0.02     # of a frame of the original: closer to the last picture than this, the copy shows the last picture
HOLD = 0.25     # seconds the copy holds its last picture, so that every player ends on it
BETWEEN = 4     # pictures worked out for each step between two frames of the original while the camera slows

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
               "stream=width,height,r_frame_rate:format=duration", "-of", "default=nw=1", source])
    facts = dict(line.split("=", 1) for line in out.strip().splitlines() if "=" in line)
    top, _, bottom = facts["r_frame_rate"].partition("/")
    return int(facts["width"]), int(facts["height"]), (int(top), int(bottom or 1)), float(facts["duration"])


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


def rest_copy(source, out, width, height, megabits, start, end, rate, slow):
    """The copy that plays once: cut, slowed if the original allows it, the camera easing to a stop on the frame at
    `end`. The original's frames come through a pipe one by one, and each goes into the copy once, untouched,
    until the slowing begins. From there the copy's frames fall between the original's. A second pass over
    the last stretch has ffmpeg work out BETWEEN pictures for every step between two frames from the movement
    in the original, and each of the copy's frames is taken from the two of those it lies between (they are a
    fraction of a pixel apart, so mixing them costs no sharpness). The camera's speed falls along a smooth curve,
    level at both ends, so the slowing has no visible beginning and the stop no jolt."""
    try:
        import numpy as np
    except ImportError:
        sys.exit("--rest needs numpy. Install it (pip install numpy) and run this again.")
    top, bottom = rate
    cut = [f"trim=start={start}:end={end + 0.5 * bottom / top}", "setpts=PTS-STARTPTS"]
    if not slow and top / bottom > 31:
        cut.append("fps=30000/1001")      # a rate between the two: bring it to 30 first
        top, bottom = 30000, 1001
    out_rate = f"{top}/{bottom * 2}" if slow else f"{top}/{bottom}"
    per_second = top / bottom / (2 if slow else 1)
    sized = [f"scale={width}:{height}:flags=lanczos", "format=yuv420p"]
    size = width * height * 3 // 2
    ease = even(round(REST * per_second))    # the copy's frames spent slowing; they cover half as many of the original's
    reach = ease // 2
    hold = round(HOLD * per_second)
    before = 2                               # frames of the original given to the second pass ahead of the slowing
    place = lambda k: ease * (k / ease - (k / ease) ** 3 + (k / ease) ** 4 / 2)   # the speed is 1 - (3u² - 2u³): one frame a frame, falling to none
    settle = next(k for k in range(ease + 1) if reach - place(k) < NEAR)

    # A picture that has come to rest is sharper than one in motion, because the encoder has little to spend on
    # each moving frame and a whole frame to spend on a still one: the detail arrives with the next frame it
    # writes in full. So one is asked for at the very frame the camera comes to rest, and the regular ones are
    # spaced to end there; left to fall where they may, the sharpening came some frames after the stop, or
    # before it. Where it falls is known only once the frames are counted, so they are counted first.
    keys = []
    counted = None
    if cut[-1] != "fps=30000/1001":
        stamps = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time",
                      "-of", "csv=p=0", source]).split()
        counted = sum(1 for t in stamps if t.replace(".", "").isdigit() and start <= float(t) < end + 0.5 * bottom / top)
        rest_at = counted - 1 - reach + settle
        if rest_at > 0:
            keys = ["-g", str(-(-rest_at // -(-rest_at // 250))), "-force_key_frames", f"expr:eq(n,{rest_at})"]

    notes = [tempfile.TemporaryFile() for _ in range(3)]
    quiet = ["ffmpeg", "-hide_banner", "-loglevel", "error"]
    raw = ["-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "yuv420p", "pipe:1"]
    reader = subprocess.Popen([*quiet, "-i", source, "-an", "-vf", ",".join(cut + sized), *raw],
                              stdout=subprocess.PIPE, stderr=notes[0])
    writer = subprocess.Popen(
        [*quiet, "-y", "-f", "rawvideo", "-pix_fmt", "yuv420p", "-video_size", f"{width}x{height}",
         "-framerate", out_rate, "-color_range", "tv", "-i", "pipe:0",
         "-an", "-map_metadata", "-1", "-c:v", "libx264", "-preset", "slow", "-crf", "22",
         "-maxrate", f"{megabits}M", "-bufsize", f"{2 * megabits}M", *keys, *SAFE, "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", out],
        stdin=subprocess.PIPE, stderr=notes[1])
    running = [reader, writer]

    def stopped(which, note=None):
        for process in running:
            process.kill()
        said = ""
        if note:
            note.seek(0)
            said = ":\n" + note.read().decode(errors="replace")[-1500:]
        sys.exit(f"Stopped while {which}{said}")

    def put(frame):
        try:
            writer.stdin.write(frame)
        except BrokenPipeError:
            stopped("writing the copy", notes[1])

    # First pass. The last frames are kept back until the original ends: the slowing is made from them.
    last = collections.deque()
    count = 0
    while True:
        frame = reader.stdout.read(size)
        if len(frame) < size:
            break
        count += 1
        last.append(frame)
        if len(last) > reach + 1:
            put(last.popleft())
    if reader.wait():
        stopped("reading the original", notes[0])
    if len(last) < reach + 1 or count < 2 * ease + before:
        stopped("measuring the clip: the part between --from and --to is too short to come to rest in")
    if counted is not None and counted != count:
        stopped(f"counting the frames: {counted} by their times and {count} read. Move --from or --to by a hundredth of a second and run this again")

    # Second pass: the same last stretch with the pictures in between, a few frames ahead for the estimate to
    # settle and the last frame repeated after the end so that none of the stretch is dropped.
    first = count - 1 - reach - before
    steps = cut + [f"select='gte(n\\,{first})'", "tpad=stop_mode=clone:stop=4", *sized,
                   f"minterpolate=fps={top * BETWEEN}/{bottom}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none"]
    finer = subprocess.Popen([*quiet, "-i", source, "-an", "-vf", ",".join(steps), *raw],
                             stdout=subprocess.PIPE, stderr=notes[2])
    running.append(finer)
    held = {}

    def between(index):
        """Picture number `index` of the finer stretch; they are asked for in rising order."""
        while not held or max(held) < index:
            frame = finer.stdout.read(size)
            if len(frame) < size:
                stopped("working out the pictures in between", notes[2])
            number = max(held) + 1 if held else 0
            held[number] = frame
            for old in [n for n in held if n < number - 1]:
                del held[old]
        return held[index]

    if between(before * BETWEEN) != last[0]:
        stopped("working out the pictures in between: they did not line up with the original's frames")
    for k in range(ease + 1):
        if k >= settle:
            put(last[reach])
            continue
        fine = (before + place(k)) * BETWEEN
        whole = int(fine)
        weight = round((fine - whole) * 256)
        if weight == 256:
            whole, weight = whole + 1, 0
        if weight == 0:
            # On one of the original's own frames: take it as it came, not the second pass's copy of it.
            put(last[whole // BETWEEN - before] if whole % BETWEEN == 0 and whole // BETWEEN >= before else between(whole))
        else:
            a = np.frombuffer(between(whole), dtype=np.uint8).astype(np.uint16)
            b = np.frombuffer(between(whole + 1), dtype=np.uint8).astype(np.uint16)
            put(((a * (256 - weight) + b * weight + 128) >> 8).astype(np.uint8).tobytes())
    finer.kill()
    for _ in range(hold):
        put(last[reach])
    writer.stdin.close()
    if writer.wait():
        stopped("writing the copy", notes[1])
    return count


def main():
    flags = [a for a in sys.argv[1:] if a.startswith("--")]
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    lead = "--lead" in flags
    rest = "--rest" in flags
    cut = {name: float(value) for name, _, value in (f[2:].partition("=") for f in flags) if name in ("from", "to") and value}
    unknown = [f for f in flags if f not in ("--lead", "--rest") and f[2:].partition("=")[0] not in ("from", "to")]
    if len(args) < 2 or unknown or (cut and not lead) or (lead and len(args) != 2) or (rest and not (lead and "to" in cut)):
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
        source_width, source_height, rate, duration = probe(source)
        width = even(min(WIDTH, source_width))
        note = ""
        if lead:
            start, end = cut.get("from", 0.0), min(cut.get("to", duration), duration)
            slow = rate[0] / rate[1] >= 50
            small = os.path.join(videos_dir, f"{base}-small.mp4")
            small_width = even(min(SMALL, source_width))
            if rest:
                tall = lambda w: even(round(w * source_height / source_width))
                rest_copy(source, out, width, tall(width), 6, start, end, rate, slow)
                rest_copy(source, small, small_width, tall(small_width), 2.5, start, end, rate, slow)
            else:
                lead_copy(source, out, width, 6, start, end, slow)
                lead_copy(source, small, small_width, 2.5, start, end, slow)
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
        kind = '"lead": true, "rest": true, ' if rest else '"lead": true, ' if lead else ""
        lines.append('    { "file": "%s", %s"alt": "", "caption": "" }' % (base, kind))

    print('\nAdd these to "videos" in project.json, then say in "alt" what each video shows:\n')
    print(",\n".join(lines))


if __name__ == "__main__":
    main()
