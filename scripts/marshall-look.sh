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
echo "wrote idle video, voucher and avatar (neon + color)"
