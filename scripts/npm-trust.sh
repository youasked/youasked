#!/usr/bin/env bash
# One-time: let GitHub Actions (.github/workflows/publish.yml) publish our npm packages.
# Run it yourself: it logs you in to npm in the browser, then links each package.
# On the first 2FA prompt, tick "skip two-factor authentication for the next 5 minutes".
set -euo pipefail
NPM="npx -y npm@11"

$NPM whoami >/dev/null 2>&1 || $NPM login --auth-type=web

for pkg in @youasked/react @youasked/js @youasked/react-native @youasked/mcp youasked; do
  echo "== $pkg"
  $NPM trust github "$pkg" --repo youasked/youasked --file publish.yml --allow-publish --yes \
    || echo "   (skipped: maybe already linked; check with: $NPM trust list $pkg)"
  sleep 2
done

echo
echo "Done. Pushing a bumped package.json to master now publishes it from GitHub."
