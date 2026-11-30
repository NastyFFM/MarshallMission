#!/bin/sh
# TV films from stills (zoom, text that shoots in, home song underneath), plus the <Film>.m4a sibling for phone audio.
#   01_intro_legends.mp4  mission briefing: the legends leave for the bar → flash → the sound-wave suite
#   03_party_end.mp4      party montage (party song audio/party.mp3 from the top): the legends storm in, then EndScreen/*-N.png; Marshall logo + claim throughout
#   04_party_loop.mp4     endless loop of the EndScreen stills for the end screen (layout videos.won)
# Two looks (see public/look.js):
#   LOOK=neon  (default) black and white with neon green highlights → assets/Videos/
#   LOOK=color original colours, orange accents                    → assets/color/Videos/
# Run from repo root: sh scripts/marshall-films.sh; LOOK=color sh scripts/marshall-films.sh
# Images come from MarshallAssets/ (not in git).
set -e
FF=${FFMPEG:-ffmpeg}
B=MarshallAssets/Bildassets
LOOK=${LOOK:-neon}
A=assets
T=$(mktemp -d)
. scripts/marshall-neon.sh
if [ "$LOOK" = color ]; then
  OUT=$A/color/Videos; export ACC='#FF7300' TXT='#F3E9D2'; F1=null; F2=null
else
  OUT=$A/Videos; export ACC='#D2FF00' TXT='#FFFFFF'; F1=$NEON; F2=$NEON_STRONG
fi
mkdir -p "$OUT"

# prep <src> <dst.png> <filter>: the look is applied once per still (a per-frame geq would take minutes)
prep() { $FF -loglevel error -y -i "$1" -vf "$3" -frames:v 1 "$2"; }

# lanczos upscale + light sharpening (the stills are only 1672 px wide), then a slow zoom z0 → z1
zoom() { echo "scale=3840:2160:flags=lanczos,unsharp=5:5:0.6,zoompan=z='$3+($4-$3)*on/($2*25)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=25"; }

# layers <dir> <prefix> <top|bottom> <label> <headline> <line>...: separate transparent 1920x1080 layers
# (<prefix>g dark fade, <prefix>l label tag, <prefix>h headline, <prefix>t body) so each can slide in on its own
layers() {
  python3 - "$@" <<'PY'
import os, sys
from PIL import Image, ImageDraw, ImageFont
d_, pre, where, label, head, *lines = sys.argv[1:]
ACC, TXT = os.environ['ACC'], os.environ['TXT']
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
l = new(); d = ImageDraw.Draw(l)  # label on an accent tag
w = d.textlength(label, font=fl)
d.rounded_rectangle([x - 14, y - 8, x + w + 14, y + 50], 8, fill=ACC)
d.text((x, y), label, font=fl, fill='#000')
l.save(f'{d_}/{pre}l.png')
h = new(); d = ImageDraw.Draw(h)
d.text((x + 6, y + 70 + 6), head, font=fh, fill=(0, 0, 0, 160))  # hard shadow
d.text((x, y + 70), head, font=fh, fill=TXT)
h.save(f'{d_}/{pre}h.png')
b = new(); d = ImageDraw.Draw(b)
for i, s in enumerate(lines):
    d.text((x, y + 235 + i * 62), s, font=fb, fill=ACC if i == len(lines) - 1 else TXT, stroke_width=3, stroke_fill='#000')
b.save(f'{d_}/{pre}t.png')
PY
}
# inx <start s>: overlay x that shoots the layer in from the left (ease-out over 0.45 s)
inx() { echo "x='if(lt(t,$1),-W,-W*pow(max(0,1-(t-$1)/0.45),3))'"; }

# --- mission screen (15 s)
prep "$B/Winkende Rockstars an der Hoteltür.png" $T/p1.png "$F1"
prep "$B/Klangwellen in der Luxus-Suite.png" $T/p2.png "$F2"
layers $T a bottom 'MISSION BRIEFING' '300 FANS. ONE SUITE.' 'The legends are grabbing drinks at the bar.' 'When they get back, this suite has to rock.'
layers $T b top 'ONLY YOU CAN DO THIS' 'SYNC THE SUITE!' 'Right now every room blasts its own song: total chaos.' 'Walk in. Press SYNC. One song in every room. GO!'
$FF -loglevel error -y \
  -loop 1 -t 7.5 -i $T/p1.png -loop 1 -t 7.5 -i $T/ag.png -loop 1 -t 7.5 -i $T/al.png -loop 1 -t 7.5 -i $T/ah.png -loop 1 -t 7.5 -i $T/at.png \
  -loop 1 -t 8 -i $T/p2.png -loop 1 -t 8 -i $T/bg.png -loop 1 -t 8 -i $T/bl.png -loop 1 -t 8 -i $T/bh.png -loop 1 -t 8 -i $T/bt.png \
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
  -map "[v]" -map "[a]" -t 15 -c:v libx264 -crf 16 -preset slow -tune stillimage -c:a aac -b:a 128k -movflags +faststart "$OUT/01_intro_legends.mp4"
$FF -loglevel error -y -i "$OUT/01_intro_legends.mp4" -vn -c:a copy "$OUT/01_intro_legends.m4a"

# --- party montage: the legends storm in, then EndScreen/*-N.png sorted by N, 0.5 s crossfades, alternating zoom.
# Marshall logo + "LEGENDS ON TOUR WITH YOU" stay on top the whole time; the title comes on the first and last shot.
# The voucher reaches the phone 2 s in (VOUCHER_AT in tv.js).
# brand layer: the Marshall script logo cut from the idle video (white on dark → alpha from brightness), claim below
$FF -loglevel error -y -ss 3 -i MarshallAssets/kling_20261128_VIDEO_Use_the_up_845_0.mp4 -frames:v 1 $T/k.png
python3 - $T <<'PY'
import os, sys
from PIL import Image, ImageDraw, ImageFont
t = sys.argv[1]; ACC = os.environ['ACC']
W, H = 1920, 1080
logo = Image.open(f'{t}/k.png').convert('L').crop((480, 8, 804, 92))
logo = logo.resize((logo.width * 2, logo.height * 2), Image.LANCZOS)
alpha = logo.point(lambda v: max(0, min(255, (v - 110) * 3)))
im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
for y in range(300):  # dark fade at the top behind the brand
    d.line([(0, y), (W, y)], fill=(0, 0, 0, int(200 * (1 - y / 300))))
white = Image.new('RGBA', logo.size, (255, 255, 255, 255)); white.putalpha(alpha)
im.alpha_composite(white, ((W - logo.width) // 2, 30))
f = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Black.ttf', 44)
d.text((W / 2, 30 + logo.height + 30), 'LEGENDS ON TOUR WITH YOU', font=f, fill=ACC, anchor='mm', stroke_width=3, stroke_fill='#000')
im.save(f'{t}/brand.png')
PY
python3 - $T/t3.png <<'PY'
import os, sys
from PIL import Image, ImageDraw, ImageFont
ACC, TXT = os.environ['ACC'], os.environ['TXT']
W, H = 1920, 1080
im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
for i in range(H // 2):
    d.line([(0, H - 1 - i), (W, H - 1 - i)], fill=(0, 0, 0, int(210 * (1 - i / (H / 2)))))
F = '/System/Library/Fonts/Supplemental/'
d.text((110, 1000 - 215), 'PARTY OF THE CENTURY', font=ImageFont.truetype(F + 'Arial Black.ttf', 112), fill=TXT)
d.text((110, 1000 - 60), 'Every room. One song. Marshall Swift.', font=ImageFont.truetype(F + 'Arial Bold.ttf', 40), fill=ACC)
im.save(sys.argv[1])
PY
n=0
prep "$B/Rocklegenden stürmen die Suite.png" $T/e0.png "$F1"
for f in $(ls "$B/EndScreen/"*.png | sed -E 's/.*-([0-9]+)\.png$/\1/' | sort -n); do
  n=$((n+1)); prep "$(ls "$B/EndScreen/"*-$f.png)" $T/e$n.png "$F1"
done
N=$((n+1)); FIRST=4.5; MID=3.2; LAST=4; XF=0.5
INPUTS=""; FILTER=""; TOTAL=0; i=0
while [ $i -lt $N ]; do
  d=$MID; [ $i -eq 0 ] && d=$FIRST; [ $i -eq $((N-1)) ] && d=$LAST
  z0=1; z1=1.07; [ $((i % 2)) -eq 1 ] && { z0=1.07; z1=1; }
  INPUTS="$INPUTS -loop 1 -t $d -i $T/e$i.png"
  FILTER="$FILTER[$i:v]$(zoom x $d $z0 $z1),format=yuv420p[c$i];"
  TOTAL=$(echo "$TOTAL + $d" | bc); i=$((i+1))
done
TOTAL=$(echo "$TOTAL - ($N - 1) * $XF" | bc)
TI=$N
INPUTS="$INPUTS -loop 1 -t $TOTAL -i $T/t3.png -loop 1 -t $TOTAL -i $T/t3.png -loop 1 -t $TOTAL -i $T/brand.png -i $A/audio/party.mp3"
prev=c0; acc=$FIRST; j=1
while [ $j -lt $N ]; do
  d=$MID; [ $j -eq $((N-1)) ] && d=$LAST
  FILTER="$FILTER[$prev][c$j]xfade=transition=fade:duration=$XF:offset=$(echo "$acc - $XF" | bc)[m$j];"
  prev=m$j; acc=$(echo "$acc + $d - $XF" | bc); j=$((j+1))
done
LS=$(echo "$TOTAL - $LAST" | bc)
FILTER="$FILTER[$TI:v]format=rgba,fade=in:st=1:d=0.8:alpha=1,fade=out:st=3.6:d=0.4:alpha=1[t1];\
[$((TI+1)):v]format=rgba,fade=in:st=$LS:d=0.8:alpha=1[t2];[$((TI+2)):v]format=rgba,fade=in:st=0.3:d=0.6:alpha=1[br];\
[$prev][t1]overlay[o1];[o1][t2]overlay[o2];[o2][br]overlay,fade=in:d=0.3,fade=out:st=$(echo "$TOTAL - 0.8" | bc):d=0.8[v];\
[$((TI+3)):a]atrim=0:$TOTAL,asetpts=PTS-STARTPTS,afade=in:d=0.1,afade=out:st=$(echo "$TOTAL - 1.2" | bc):d=1.2[a]"
$FF -loglevel error -y $INPUTS -filter_complex "$FILTER" -map '[v]' -map '[a]' -t $TOTAL \
  -c:v libx264 -crf 16 -preset slow -tune stillimage -c:a aac -b:a 128k -movflags +faststart "$OUT/03_party_end.mp4"
$FF -loglevel error -y -i "$OUT/03_party_end.mp4" -vn -c:a copy "$OUT/03_party_end.m4a"
# --- party loop for the end screen (endless, silent: the background music plays on the TV): the EndScreen stills
# again with crossfades and the brand on top; it ends crossfading into its own first frame, so the loop has no cut.
INPUTS=""; FILTER=""; i=1; D=4; LOOPT=0
while [ $i -lt $N ]; do
  z0=1; z1=1.06; [ $((i % 2)) -eq 0 ] && { z0=1.06; z1=1; }
  INPUTS="$INPUTS -loop 1 -t $D -i $T/e$i.png"
  FILTER="$FILTER[$((i-1)):v]$(zoom x $D $z0 $z1),format=yuv420p[p$i];"
  i=$((i+1))
done
K=$((N-1))  # number of party stills
INPUTS="$INPUTS -loop 1 -t 1 -i $T/e1.png -loop 1 -t 60 -i $T/brand.png"
FILTER="$FILTER[$K:v]$(zoom x $D 1 1.06),format=yuv420p,trim=0:$XF,setpts=PTS-STARTPTS[pz];"
prev=p1; acc=$D; j=2
while [ $j -le $K ]; do
  FILTER="$FILTER[$prev][p$j]xfade=transition=fade:duration=$XF:offset=$(echo "$acc - $XF" | bc)[q$j];"
  prev=q$j; acc=$(echo "$acc + $D - $XF" | bc); j=$((j+1))
done
LOOPT=$acc
FILTER="$FILTER[$prev][pz]xfade=transition=fade:duration=$XF:offset=$(echo "$LOOPT - $XF" | bc)[lp];[$((K+1)):v]format=rgba[bb];[lp][bb]overlay=shortest=1,format=yuv420p[v]"
$FF -loglevel error -y $INPUTS -filter_complex "$FILTER" -map '[v]' -an -t $LOOPT \
  -c:v libx264 -crf 18 -preset slow -tune stillimage -movflags +faststart "$OUT/04_party_loop.mp4"

rm -rf "$T"
echo "wrote $OUT/01_intro_legends.mp4, 03_party_end.mp4 and 04_party_loop.mp4 ($LOOK)"
