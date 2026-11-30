#!/bin/sh
# Idle video and voucher/avatar photos for both looks: neon (scripts/marshall-neon.sh) → assets/, colour → assets/color/.
# Run from repo root: sh scripts/marshall-look.sh
set -e
FF=${FFMPEG:-ffmpeg}
. scripts/marshall-neon.sh
B=MarshallAssets
$FF -loglevel error -y -i "$B/kling_20261128_VIDEO_Use_the_up_845_0.mp4" -vf "$NEON,format=yuv420p" -an \
  -c:v libx264 -crf 16 -preset slow -movflags +faststart assets/Videos/00_idle_legends.mp4
$FF -loglevel error -y -i "$B/Bildassets/Voucher background.png" -vf "$NEON,scale=900:900:flags=lanczos" -q:v 3 assets/voucher_legends.jpg
$FF -loglevel error -y -i "$B/Bildassets/Voucher background.png" -vf "$NEON,scale=512:512:flags=lanczos" -q:v 3 assets/legends_avatar.jpg
mkdir -p assets/color/Videos
cp "$B/kling_20261128_VIDEO_Use_the_up_845_0.mp4" assets/color/Videos/00_idle_legends.mp4
$FF -loglevel error -y -i "$B/Bildassets/Voucher background.png" -vf "scale=900:900:flags=lanczos" -q:v 3 assets/color/voucher_legends.jpg
$FF -loglevel error -y -i "$B/Bildassets/Voucher background.png" -vf "scale=512:512:flags=lanczos" -q:v 3 assets/color/legends_avatar.jpg
# Marshall script logo for the phone's voucher card: cut from the idle video (white on dark → alpha from brightness)
$FF -loglevel error -y -ss 3 -i "$B/kling_20261128_VIDEO_Use_the_up_845_0.mp4" -frames:v 1 /tmp/marshall-logo-frame.png
python3 - <<'PY'
from PIL import Image
g = Image.open('/tmp/marshall-logo-frame.png').convert('L').crop((480, 8, 804, 92))
g = g.resize((g.width * 2, g.height * 2), Image.LANCZOS)
logo = Image.new('RGBA', g.size, (255, 255, 255, 255))
logo.putalpha(g.point(lambda v: max(0, min(255, (v - 110) * 3))))
logo = logo.crop(logo.getbbox())
logo.save('assets/marshall_logo.png', optimize=True)
PY
rm -f /tmp/marshall-logo-frame.png
echo "wrote idle video, voucher, avatar (neon + color) and marshall_logo.png"
