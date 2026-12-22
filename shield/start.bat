@echo off
title KinShield
cd /d "%~dp0"
echo   KinShield is starting at http://localhost:8090
start "" http://localhost:8090
python -m http.server 8090
