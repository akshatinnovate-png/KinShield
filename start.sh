#!/bin/sh
# Starts KinShield with its demo bank and opens the browser.
cd "$(dirname "$0")/bank" || exit 1
for p in python3.13 python3.12 python3.14 python3.11 python3; do
  "$p" -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null && exec "$p" tasks.py start "$@"
done
echo "KinShield needs Python 3.11 or newer: https://www.python.org/downloads/"; exit 1
