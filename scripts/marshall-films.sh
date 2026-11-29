#!/bin/sh
# TV films from stills (slow zoom, text overlay, home song underneath), plus the <Film>.m4a sibling for phone audio:
#   assets/Videos/01_intro_legends.mp4  mission screen: waving legends → sound-wave suite
#   assets/Videos/03_party_end.mp4      the legends storm the suite (voucher arrives 8 s in, see VOUCHER_AT in tv.js)
# Run from repo root: sh scripts/marshall-films.sh   (images from MarshallAssets/Bildassets/, not in git)
set -e
FF=${FFMPEG:-ffmpeg}
B=MarshallAssets/Bildassets
A=assets
T=$(mktemp -d)

# overlay <out.png> <anchor top|bottom> <label> <headline> <line>...: transparent 1920x1080 text layer with a dark fade
overlay() {
  python3 - "$@" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFont
out, where, label, head, *lines = sys.argv[1:]
W, H = 1920, 1080
im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
top = where == 'top'
for i in range(H // 2):  # dark fade behind the text
    y = i if top else H - 1 - i
    d.line([(0, y), (W, y)], fill=(0, 0, 0, int(210 * (1 - i / (H / 2)))))
F = '/System/Library/Fonts/Supplemental/'
fl, fh, fb = (ImageFont.truetype(F + 'Arial Bold.ttf', 34), ImageFont.truetype(F + 'Arial Black.ttf', 112),
              ImageFont.truetype(F + 'Arial Bold.ttf', 40))
y = 90 if top else 1000 - 160 - 55 * len(lines)
x = 110
d.text((x, y), ' '.join(label.upper()), font=fl, fill='#FF7300')
d.text((x, y + 45), head, font=fh, fill='#F3E9D2')
for i, t in enumerate(lines):
    d.text((x, y + 195 + i * 55), t, font=fb, fill='#F3E9D2')
im.save(out)
PY
}

# zoom <image> <secs> <z0> <z1>: filter chain for one still, 25 fps, 1920x1080
# lanczos upscale + light sharpening: the stills are only 1672 px wide, a plain bilinear upscale looks soft on a TV
zoom() { echo "scale=3840:2160:flags=lanczos,unsharp=5:5:0.6,zoompan=z='$3+($4-$3)*on/($2*25)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=25"; }

# --- mission screen: 7 s legends leave for the bar, 1 s crossfade, 7 s the sound-wave suite
overlay $T/t1.png bottom 'Mission' 'PARTY TONIGHT' 'The legends are grabbing drinks at the bar.' 'Get the suite ready before they come back.'
overlay $T/t2.png top 'Your job' 'SYNC THE SUITE' 'Every room plays its own song. Walk into each room' 'and press SYNC until the whole suite plays one song.'
$FF -loglevel error -y \
  -loop 1 -t 7 -i "$B/Winkende Rockstars an der Hoteltür.png" -loop 1 -t 7 -i "$T/t1.png" \
  -loop 1 -t 8 -i "$B/Klangwellen in der Luxus-Suite.png" -loop 1 -t 8 -i "$T/t2.png" -i "$A/audio/home.mp3" -filter_complex "\
[0:v]$(zoom x 7 1 1.05)[b1];[1:v]format=rgba,fade=in:st=0.8:d=1:alpha=1[x1];[b1][x1]overlay,format=yuv420p[s1];\
[2:v]$(zoom x 8 1 1.05)[b2];[3:v]format=rgba,fade=in:st=1.2:d=1:alpha=1[x2];[b2][x2]overlay,format=yuv420p[s2];\
[s1][s2]xfade=transition=fade:duration=1:offset=6,fade=in:d=0.5[v];\
[4:a]atrim=0:14,afade=in:d=1,afade=out:st=13:d=1[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -crf 16 -preset slow -tune stillimage -c:a aac -b:a 128k -movflags +faststart "$A/Videos/01_intro_legends.mp4"
$FF -loglevel error -y -i "$A/Videos/01_intro_legends.mp4" -vn -c:a copy "$A/Videos/01_intro_legends.m4a"

# --- end: the legends storm in, faster zoom, title fades in at 2 s; 12 s so the voucher (8 s) lands inside
overlay $T/t3.png bottom 'Loud is coming home' 'PARTY OF THE CENTURY' 'Every room. One song. Marshall Swift.'
$FF -loglevel error -y -loop 1 -t 12 -i "$B/Rocklegenden stürmen die Suite.png" -loop 1 -t 12 -i "$T/t3.png" -i "$A/audio/home.mp3" -filter_complex "\
[0:v]$(zoom x 12 1 1.06)[b];[1:v]format=rgba,fade=in:st=2:d=1:alpha=1[x];[b][x]overlay,format=yuv420p,fade=in:d=0.3,fade=out:st=11.3:d=0.7[v];\
[2:a]atrim=30:42,asetpts=PTS-STARTPTS,afade=in:d=0.3,afade=out:st=11:d=1[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -crf 16 -preset slow -tune stillimage -c:a aac -b:a 128k -movflags +faststart "$A/Videos/03_party_end.mp4"
$FF -loglevel error -y -i "$A/Videos/03_party_end.mp4" -vn -c:a copy "$A/Videos/03_party_end.m4a"
rm -rf "$T"
echo "wrote $A/Videos/01_intro_legends.mp4 and $A/Videos/03_party_end.mp4"
