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

# layers <dir> <prefix> <top|bottom> <label> <headline> <line>...: separate transparent 1920x1080 layers
# (<prefix>g dark fade, <prefix>l label, <prefix>h headline, <prefix>t body) so each can slide in on its own
layers() {
  python3 - "$@" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFont
d_, pre, where, label, head, *lines = sys.argv[1:]
W, H = 1920, 1080
F = '/System/Library/Fonts/Supplemental/'
fl, fh, fb = (ImageFont.truetype(F + 'Arial Black.ttf', 38), ImageFont.truetype(F + 'Arial Black.ttf', 132),
              ImageFont.truetype(F + 'Arial Bold.ttf', 44))
top = where == 'top'
y = 80 if top else 1010 - 215 - 62 * len(lines)
new = lambda: Image.new('RGBA', (W, H), (0, 0, 0, 0))
g = new(); d = ImageDraw.Draw(g)
for i in range(int(H * .62)):  # dark fade behind the text
    yy = i if top else H - 1 - i
    d.line([(0, yy), (W, yy)], fill=(0, 0, 0, int(240 * (1 - i / (H * .62)) ** 0.6)))
g.save(f'{d_}/{pre}g.png')
x = 110
l = new(); d = ImageDraw.Draw(l)  # label on an orange tag
w = d.textlength(label, font=fl)
d.rounded_rectangle([x - 14, y - 8, x + w + 14, y + 50], 8, fill='#FF7300')
d.text((x, y), label, font=fl, fill='#000')
l.save(f'{d_}/{pre}l.png')
h = new(); d = ImageDraw.Draw(h)
d.text((x + 6, y + 70 + 6), head, font=fh, fill=(0, 0, 0, 160))  # hard shadow
d.text((x, y + 70), head, font=fh, fill='#F3E9D2')
h.save(f'{d_}/{pre}h.png')
b = new(); d = ImageDraw.Draw(b)
for i, s in enumerate(lines):
    d.text((x, y + 235 + i * 62), s, font=fb, fill='#FF7300' if i == len(lines) - 1 else '#F3E9D2', stroke_width=3, stroke_fill='#000')
b.save(f'{d_}/{pre}t.png')
PY
}
inx() { echo "x='if(lt(t,$1),-W,-W*pow(max(0,1-(t-$1)/0.45),3))'"; }

# --- mission screen (15 s): briefing on the legends leaving for the bar, white flash, then the job on the
# sound-wave suite. Text pieces shoot in one after another; a whoosh+hit on each headline and on the flash.
layers $T a bottom 'MISSION BRIEFING' '300 FANS. ONE SUITE.' 'The legends are grabbing drinks at the bar.' 'When they get back, this suite has to rock.'
layers $T b top 'ONLY YOU CAN DO THIS' 'SYNC THE SUITE!' 'Right now every room blasts its own song: total chaos.' 'Walk in. Press SYNC. One song in every room. GO!'
$FF -loglevel error -y \
  -loop 1 -t 7.5 -i "$B/Winkende Rockstars an der Hoteltür.png" \
  -loop 1 -t 7.5 -i $T/ag.png -loop 1 -t 7.5 -i $T/al.png -loop 1 -t 7.5 -i $T/ah.png -loop 1 -t 7.5 -i $T/at.png \
  -loop 1 -t 8 -i "$B/Klangwellen in der Luxus-Suite.png" \
  -loop 1 -t 8 -i $T/bg.png -loop 1 -t 8 -i $T/bl.png -loop 1 -t 8 -i $T/bh.png -loop 1 -t 8 -i $T/bt.png \
  -i "$A/audio/home.mp3" -i "$A/audio/sync.m4a" -filter_complex "\
[0:v]$(zoom x 7.5 1 1.08)[b1];[1:v]format=rgba,fade=in:st=0.3:d=0.6:alpha=1[g1];[b1][g1]overlay[c1];\
[2:v]format=rgba[l1];[c1][l1]overlay=$(inx 0.6)[d1];[3:v]format=rgba[h1];[d1][h1]overlay=$(inx 0.9)[e1];\
[4:v]format=rgba[t1];[e1][t1]overlay=$(inx 1.6),format=yuv420p[s1];\
[5:v]$(zoom x 8 1.10 1.0)[b2];[6:v]format=rgba[g2];[b2][g2]overlay[c2];\
[7:v]format=rgba[l2];[c2][l2]overlay=$(inx 0.7)[d2];[8:v]format=rgba[h2];[d2][h2]overlay=$(inx 1.0)[e2];\
[9:v]format=rgba[t2];[e2][t2]overlay=$(inx 1.8),format=yuv420p[s2];\
[s1][s2]xfade=transition=fadewhite:duration=0.5:offset=7,fade=in:d=0.4[v];\
[10:a]atrim=0:15,volume=0.6,afade=in:d=1,afade=out:st=14:d=1[m];\
[11:a]volume=0.6,asplit=3[w1][w2][w3];[w1]adelay=300|300[x1];[w2]adelay=6300|6300[x2];[w3]adelay=7400|7400[x3];\
[m][x1][x2][x3]amix=inputs=4:normalize=0:duration=first[a]" \
  -map "[v]" -map "[a]" -t 15 -c:v libx264 -crf 16 -preset slow -tune stillimage -c:a aac -b:a 128k -movflags +faststart "$A/Videos/01_intro_legends.mp4"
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
