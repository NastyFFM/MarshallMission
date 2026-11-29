#!/bin/sh
# Placeholder Marshall media (audio loops, films, stills). Re-runnable; run from repo root: sh scripts/marshall-placeholders.sh
# (this ffmpeg build has no drawtext, so text is rendered to PNG with Pillow and overlaid)
# Real files (suite.glb, 00_idle_legends.mp4, home.mp3) are copied by hand, not touched here.
set -e
FF=${FFMPEG:-/opt/homebrew/bin/ffmpeg}
A=assets
mkdir -p $A/audio $A/Videos
T=$(mktemp -d)

# --- room loops: 30 s mono 44.1 kHz mp3, deliberately clashing tempo + pitch
loop() { # <out> <expr>
  $FF -loglevel error -y -f lavfi -i "aevalsrc=$(echo "$2" | sed 's/,/\\,/g'):s=44100:d=30" -ac 1 -b:a 128k "$A/audio/$1.mp3"
}
# jimi: 72 BPM (1.2 Hz) low drone + slow pulse
loop jimi "0.5*(sin(2*PI*55*t)+0.4*sin(2*PI*82.5*t))*(0.55+0.45*pow(sin(PI*1.2*t),2))"
# slash: 124 BPM (2.0667 Hz) saw-ish riff
loop slash "0.22*(sin(2*PI*220*t)+0.5*sin(2*PI*440*t)+0.33*sin(2*PI*660*t)+0.25*sin(2*PI*880*t))*(0.3+0.7*pow(sin(PI*2.0667*t),2))"
# iggy: 152 BPM (2.5333 Hz) noisy pulse
loop iggy "(0.6*(random(0)*2-1)+0.3*sin(2*PI*330*t))*pow(sin(PI*2.5333*t),4)*0.7"
# sync: 1.2 s rising sweep into a hit
$FF -loglevel error -y -f lavfi -i "aevalsrc=if(lt(t\,0.9)\,0.5*sin(2*PI*(200*t+700*t*t))*t/0.9\,0.9*(random(0)*2-1)*exp(-14*(t-0.9))+0.5*sin(2*PI*90*t)*exp(-8*(t-0.9))):s=44100:d=1.2" -ac 1 -c:a aac -b:a 96k "$A/audio/sync.m4a"

# --- text card PNG: txt <out> <WxH> <fontsize> <text>
txt() {
  python3 - "$@" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFont
out, size, fs, text = sys.argv[1:5]
w, h = map(int, size.split('x'))
im = Image.new('RGB', (w, h), (0, 0, 0))
f = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', int(fs), index=1)
ImageDraw.Draw(im).text((w / 2, h / 2), text, font=f, fill='#F3E9D2', anchor='mm')
im.save(out)
PY
}
# film <name> <WxH> <secs> <fontsize> <text>: black card + silent AAC, plus <name>.m4a sibling for phone audio
film() {
  txt $T/c.png $2 $4 "$5"
  $FF -loglevel error -y -loop 1 -framerate 30 -i $T/c.png -f lavfi -i anullsrc=r=44100:cl=stereo -t $3 \
    -vf format=yuv420p -c:v libx264 -crf 28 -c:a aac -b:a 48k -shortest -movflags +faststart "$A/Videos/$1.mp4"
  $FF -loglevel error -y -f lavfi -i anullsrc=r=44100:cl=stereo -t $3 -c:a aac -b:a 48k "$A/Videos/$1.m4a"
}
film 01_intro_legends 1920x1080 6 80 "We're getting drinks - sync the suite!"
film 02_videocall 1080x1920 8 56 "Video call: Legends on Tour"
film 03_party_end 1920x1080 12 120 "PARTY OF THE CENTURY"

# --- stills
python3 - <<'PY'
from PIL import Image, ImageDraw, ImageFont
F = '/System/Library/Fonts/Helvetica.ttc'
OR = '#F26A1B'
v = Image.new('RGB', (1080, 1350), 'black'); d = ImageDraw.Draw(v)
d.rectangle([30, 30, 1049, 1319], outline=OR, width=14)
d.text((540, 600), 'YOUR VOUCHER', font=ImageFont.truetype(F, 100, index=1), fill='#F3E9D2', anchor='mm')
d.text((540, 750), 'MARSHALL LEGENDS', font=ImageFont.truetype(F, 60), fill=OR, anchor='mm')
v.save('assets/marshall_voucher.png')
a = Image.new('RGB', (512, 512), OR)
ImageDraw.Draw(a).text((256, 256), 'L', font=ImageFont.truetype(F, 360, index=1), fill='black', anchor='mm')
a.save('assets/legends_avatar.jpg', quality=90)
p = Image.new('RGB', (1000, 1000), 'black'); d = ImageDraw.Draw(p)
d.rectangle([40, 40, 959, 959], outline=OR, width=10)
d.text((500, 500), 'LEGENDS\nON TOUR', font=ImageFont.truetype(F, 140, index=1), fill='#F3E9D2', anchor='mm', align='center')
p.save('assets/party_cover.jpg', quality=90)
PY
