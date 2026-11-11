#!/bin/sh
# Santa Mission on a Mac at the TV: Chrome fullscreen (kiosk) with sound, no click needed.
# Autostart: System Settings > General > Login Items > add this file. Quit the kiosk with Cmd+Q.
URL=https://santamission-production.up.railway.app/
exec "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --user-data-dir="$HOME/Library/Application Support/SantaMissionKiosk" \
  --kiosk --autoplay-policy=no-user-gesture-required --no-first-run --disable-session-crashed-bubble --disable-features=Translate "$URL"
