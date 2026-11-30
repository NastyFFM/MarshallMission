#!/usr/bin/env python3
"""Party slideshow with quick flash zooms: every still gets its slow zoom, and between two stills three very short,
fast-zooming shots of *other* stills from the gallery cut in (never the current or the next one), so it feels like
a party. Video only, 1920x1080 at 25 fps; text, logo and sound are added afterwards by marshall-films.sh.

usage: marshall-montage.py OUT FIRST_S MID_S LAST_S [--loop] IMG...
  --loop  also flash between the last and the first still, so the video loops without a visible seam
"""
import subprocess
import sys

FLASHES, FLASH_S = 3, 0.18  # per transition; tune here


def zoom(dur, z0, z1):
    return (f"scale=3840:2160:flags=lanczos,unsharp=5:5:0.6,zoompan=z='{z0}+({z1}-{z0})*on/({dur}*25)'"
            f":x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=25,setsar=1,format=yuv420p")


def main(argv):
    out, first, mid, last, *rest = argv
    loop = rest[0] == '--loop'
    imgs = rest[1:] if loop else rest
    n = len(imgs)
    segs = []  # (image index, seconds, zoom from, zoom to)
    for i in range(n):
        d = float(first if i == 0 else last if i == n - 1 else mid)
        segs.append((i, d, *((1, 1.07) if i % 2 == 0 else (1.07, 1))))
        nxt = (i + 1) % n
        if i < n - 1 or loop:
            pool = [k for k in range(n) if k not in (i, nxt)]
            for f in range(FLASHES):  # rotate through the pool so every transition gets other shots
                k = pool[(i * FLASHES + f) % len(pool)]
                segs.append((k, FLASH_S, *((1.12, 1.4) if f % 2 == 0 else (1.4, 1.12))))
    args = ['ffmpeg', '-loglevel', 'error', '-y']
    for k, d, *_ in segs:
        args += ['-loop', '1', '-t', f'{d}', '-i', imgs[k]]
    filt = ''.join(f'[{j}:v]{zoom(d, z0, z1)}[s{j}];' for j, (k, d, z0, z1) in enumerate(segs))
    filt += ''.join(f'[s{j}]' for j in range(len(segs))) + f'concat=n={len(segs)}:v=1:a=0[v]'
    args += ['-filter_complex', filt, '-map', '[v]', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', out]
    subprocess.run(args, check=True)


if __name__ == '__main__':
    main(sys.argv[1:])
