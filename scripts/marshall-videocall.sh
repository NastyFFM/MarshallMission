#!/bin/sh
# Video call film for the phone (assets/Videos/02_videocall.mp4, portrait) from a still: slow zoom with a slight
# hand-held sway, two subtitle lines over the top. Sound: the legends' voice (assets/audio/phonecall.m4a) from 0.5 s.
# No music: the synced suite already plays the song on the TV (ducked during the call), a second copy would clash.
# Looks like marshall-films.sh: LOOK=neon (default) → assets/Videos/, LOOK=color → assets/color/Videos/.
# Run from repo root: sh scripts/marshall-videocall.sh "<image>"
set -e
FF=${FFMPEG:-ffmpeg}
IMG=${1:-MarshallAssets/Bildassets/Videocall.png}
A=assets
T=$(mktemp -d)
. scripts/marshall-neon.sh
SECS=10
LOOK=${LOOK:-neon}
if [ "$LOOK" = color ]; then OUT=$A/color/Videos; LF=null; else OUT=$A/Videos; LF=$NEON; fi
mkdir -p "$OUT"
$FF -loglevel error -y -i "$IMG" -vf "$LF" -frames:v 1 "$T/img.png"  # the look once per still, not per frame

python3 - "$T" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFont
W, H = 1080, 1920
F = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Black.ttf', 64)
# the phone shows the caller header on top and the call buttons at the bottom: subtitles go just below the header
for n, lines in enumerate([['Hey! Look what we', 'brought from the bar!'], ['Start the party song', 'and open the door!']]):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for y in range(0, 760):  # dark fade from the top so the text reads on the bright crowd
        d.line([(0, y), (W, y)], fill=(0, 0, 0, int(190 * (1 - y / 760))))
    for i, t in enumerate(lines):
        d.text((W / 2, 330 + i * 90), t, font=F, fill='#FFFFFF', anchor='mm', stroke_width=4, stroke_fill='#000000')
    im.save(f'{sys.argv[1]}/sub{n}.png')
PY

$FF -loglevel error -y -loop 1 -t $SECS -i "$T/img.png" -loop 1 -t $SECS -i "$T/sub0.png" -loop 1 -t $SECS -i "$T/sub1.png" -i "$A/audio/phonecall.m4a" -t $SECS \
  -filter_complex "\
[0:v]scale=2160:3840:flags=lanczos,unsharp=5:5:0.6,zoompan=z='1.04+0.06*on/($SECS*25)':x='iw/2-iw/zoom/2+20*sin(on/17)':y='ih/2-ih/zoom/2+14*sin(on/23)':d=1:s=1080x1920:fps=25[bg];\
[1:v]format=rgba,fade=in:st=0.6:d=0.4:alpha=1,fade=out:st=4.6:d=0.3:alpha=1[s0];\
[2:v]format=rgba,fade=in:st=5.0:d=0.4:alpha=1[s1];\
[bg][s0]overlay[b1];[b1][s1]overlay,format=yuv420p[v];\
[3:a]adelay=500|500,apad,atrim=0:$SECS[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -crf 18 -preset slow -tune stillimage -c:a aac -b:a 128k -movflags +faststart "$OUT/02_videocall.mp4"
$FF -loglevel error -y -i "$OUT/02_videocall.mp4" -vn -c:a copy "$OUT/02_videocall.m4a"
rm -rf "$T"
echo "wrote $OUT/02_videocall.mp4 ($LOOK)"
