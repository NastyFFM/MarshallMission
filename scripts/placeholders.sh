#!/bin/sh
# (this ffmpeg build has no drawtext, so text is rendered to PNG with Pillow and overlaid)
# Placeholder heist media from the stills in Christof/. Run from repo root: sh scripts/placeholders.sh
set -e
FF=${FFMPEG:-/opt/homebrew/bin/ffmpeg}
FONT=/System/Library/Fonts/Helvetica.ttc
S=Christof/vlcsnap-2026-11-19
A=assets

T=$(mktemp -d)
# txt <out.png> <WxH> <fontsize> <y> <color> <text>: transparent PNG with centered outlined text
txt() {
  python3 - "$@" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFont
out, size, fs, y, col, text = sys.argv[1:7]
w, h = map(int, size.split('x'))
im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
f = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', int(fs), index=1)
d.text((w / 2, int(y)), text, font=f, fill=col, anchor='mt', stroke_width=max(2, int(fs) // 20), stroke_fill='black')
im.save(out)
PY
}

# vid <still> <out> <label> <WxH>
vid() {
  W=${4%x*}; H=${4#*x}
  txt $T/l.png ${W}x${H} $((H/10)) $((H*8/100)) white "$3"
  $FF -loglevel error -y -loop 1 -i "$1" -i $T/l.png -f lavfi -i anullsrc=r=44100:cl=stereo -t 6 \
    -filter_complex "[0]scale=$((W*2)):$((H*2)):force_original_aspect_ratio=increase,crop=$((W*2)):$((H*2)),zoompan=z='min(zoom+0.0008,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=180:s=${W}x${H}:fps=30[v];[v][1]overlay,format=yuv420p" \
    -c:v libx264 -crf 28 -preset medium -c:a aac -b:a 48k -map 2:a -shortest -movflags +faststart "$A/$2"
}
vid $S-14h30m23s614.png steal_code.mp4     'STEAL CODE'    1920x1080
vid $S-14h31m29s443.png out_to_car.mp4     'OUT TO CAR'    1920x1080
vid $S-14h34m12s033.png escape_route.mp4   'ESCAPE ROUTE'  720x1280
vid $S-14h30m55s114.png getaway_chase.mp4  'GETAWAY CHASE' 1920x1080
vid $S-14h33m35s596.png extraction.mp4     'EXTRACTION'    1920x1080
vid $S-14h29m32s871.png lose.mp4           'MISSION FAILED' 1920x1080

# Rico avatar (face crop of the call still), pier backdrop
$FF -loglevel error -y -i $S-14h34m12s033.png -vf "crop=480:480:120:20,scale=512:512" -frames:v 1 -update 1 -q:v 3 $A/rico.jpg
$FF -loglevel error -y -i $S-14h29m58s232.png -vf "scale=1080:-2" -frames:v 1 -update 1 -q:v 3 $A/pier.jpg


# Voucher 1080x1350: magenta->teal gradient, dark panel, text layers
txt $T/v1.png 1080x1350 170 340 white 'YOUR CUT'
txt $T/v2.png 1080x1350 120 640 '#00e5d0' 'XMAS-DEMO'
txt $T/v3.png 1080x1350 60 1050 white 'Samsung x MediaMarkt'
$FF -loglevel error -y -f lavfi -i "gradients=s=1080x1350:c0=0xff2bd6:c1=0x00e5d0:x0=0:y0=0:x1=1080:y1=1350:d=1" \
  -i $T/v1.png -i $T/v2.png -i $T/v3.png \
  -filter_complex "[0]drawbox=x=60:y=60:w=960:h=1230:color=black@0.78:t=fill[b];[b][1]overlay[c];[c][2]overlay[d];[d][3]overlay" \
  -frames:v 1 -update 1 $A/voucher.png
