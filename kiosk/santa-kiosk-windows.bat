@echo off
rem Santa Mission on the store PC: Chrome fullscreen (kiosk) with sound, no click needed.
rem Autostart: press Win+R, type shell:startup, put a shortcut to this file there.
set URL=https://santamission-production.up.railway.app/
set CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe
if not exist "%CHROME%" set CHROME=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe
rem own profile, so the flags also apply when another Chrome window is already open
start "" "%CHROME%" --user-data-dir="%LOCALAPPDATA%\SantaMissionKiosk" --kiosk --autoplay-policy=no-user-gesture-required --no-first-run --disable-session-crashed-bubble --disable-features=Translate %URL%
