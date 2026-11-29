#!/bin/sh
# Mission screen film (assets/Videos/01_intro_legends.mp4) from a still: slow zoom on the image, mission text fades in,
# the home song underneath. Run from repo root: sh scripts/marshall-intro.sh "<image>"
set -e
FF=${FFMPEG:-ffmpeg}
IMG=${1:-"MarshallAssets/Bildassets/Winkende Rockstars an der Hoteltür.png"}
A=assets
T=$(mktemp -d)
SECS=8

python3 - "$T/text.png" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFont
W, H = 1920, 1080
im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
for y in range(H // 2, H):  # dark gradient at the bottom so the text reads on the bright image
    d.line([(0, y), (W, y)], fill=(0, 0, 0, int(200 * (y - H / 2) / (H / 2))))
F = '/System/Library/Fonts/Supplemental/'
label, head, body = (ImageFont.truetype(F + 'Arial Bold.ttf', 34), ImageFont.truetype(F + 'Arial Black.ttf', 112),
                     ImageFont.truetype(F + 'Arial Bold.ttf', 40))
x = 110
d.text((x, 690), 'M I S S I O N', font=label, fill='#FF7300')
d.text((x, 735), 'SYNC THE SUITE', font=head, fill='#F3E9D2')
d.text((x, 885), 'The legends are grabbing drinks at the bar.', font=body, fill='#F3E9D2')
d.text((x, 940), 'Get every room on one song before the party starts.', font=body, fill='#F3E9D2')
im.save(sys.argv[1])
PY

# 25 fps, zoom 1.00 → 1.06 over the film; text fades in after 0.8 s; song fades in and out
$FF -loglevel error -y -loop 1 -i "$IMG" -loop 1 -i "$T/text.png" -i "$A/audio/home.mp3" -t $SECS -filter_complex "\
[0:v]scale=1920:1080,scale=3840:2160,zoompan=z='1+0.06*on/($SECS*25)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=25[bg];\
[1:v]format=rgba,fade=in:st=0.8:d=1:alpha=1[txt];[bg][txt]overlay,format=yuv420p,fade=in:d=0.5[v];\
[2:a]afade=in:d=1,afade=out:st=$((SECS-1)):d=1[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -crf 22 -c:a aac -b:a 128k -movflags +faststart "$A/Videos/01_intro_legends.mp4"
# phone-audio mode plays <Film>.m4a next to the film
$FF -loglevel error -y -i "$A/Videos/01_intro_legends.mp4" -vn -c:a copy "$A/Videos/01_intro_legends.m4a"
rm -rf "$T"
echo "wrote $A/Videos/01_intro_legends.mp4"
