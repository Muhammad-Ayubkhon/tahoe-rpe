#!/bin/bash
# Build the static web app and deploy it to Netlify.
#   NETLIFY_AUTH_TOKEN=... ./webapp/deploy_netlify.sh     # token: Netlify → User settings → Applications → Personal access tokens
# Without a token it only builds webapp/dist/: drag that folder onto https://app.netlify.com/drop
# The first deploy creates a site and stores its id in webapp/.netlify_site; later deploys update it.
set -euo pipefail
cd "$(dirname "$0")/.."
.venv/bin/python webapp/build_static.py

if [ -z "${NETLIFY_AUTH_TOKEN:-}" ]; then
  echo
  echo "Built webapp/dist/. To publish: open https://app.netlify.com/drop and drag the webapp/dist folder there,"
  echo "or run again with NETLIFY_AUTH_TOKEN set to deploy from here."
  exit 0
fi

ZIP="$(mktemp -d)/site.zip"
.venv/bin/python -c "import shutil, sys; shutil.make_archive(sys.argv[1][:-4], 'zip', 'webapp/dist')" "$ZIP"
SITE_FILE=webapp/.netlify_site
if [ -f "$SITE_FILE" ]; then
  URL="https://api.netlify.com/api/v1/sites/$(cat "$SITE_FILE")/deploys"
else
  URL="https://api.netlify.com/api/v1/sites"
fi
echo "Uploading $(du -h "$ZIP" | cut -f1) to Netlify…"
RESP=$(curl -sS --fail-with-body -H "Content-Type: application/zip" -H "Authorization: Bearer $NETLIFY_AUTH_TOKEN" \
  --data-binary "@$ZIP" "$URL")
echo "$RESP" | .venv/bin/python -c "
import json, sys
d = json.load(sys.stdin)
site = d.get('site_id') or d.get('id')
open('$SITE_FILE', 'w').write(site)
print('Deployed:', d.get('ssl_url') or d.get('deploy_ssl_url') or d.get('url'))
print('Admin:   ', d.get('admin_url', 'https://app.netlify.com'))
"
