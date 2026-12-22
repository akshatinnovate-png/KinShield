#!/bin/sh
cd "$(dirname "$0")"
echo "KinShield is starting at http://localhost:8090"
(sleep 1; (xdg-open http://localhost:8090 || open http://localhost:8090) >/dev/null 2>&1) &
python3 -m http.server 8090
