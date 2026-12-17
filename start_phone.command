#!/bin/bash
# Tahoe Gym for a phone: https on the local network (the phone camera needs https). Phone and Mac on the same Wi-Fi.
cd "$(dirname "$0")" || exit 1
echo "On the phone open the https:// address printed below and accept the certificate warning once."
exec .venv/bin/python -u webapp/server.py --lan
