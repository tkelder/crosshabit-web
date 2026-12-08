#!/usr/bin/env bash
# Bouwt de webapp en zet de inhoud van dist/ op de branch gh-pages (GitHub Pages: "Deploy from a branch" → gh-pages / root).
set -euo pipefail
cd "$(dirname "$0")/.."
npx tsc -b && npx vitest run && npm run build
touch dist/.nojekyll
TMP=$(mktemp -d)
git worktree add -f "$TMP" --detach >/dev/null
( cd "$TMP" && git checkout -q --orphan gh-pages && git rm -rqf . >/dev/null 2>&1 || true
  cp -a "$OLDPWD/dist/." . && git add -A && git commit -qm "Publicatie $(git -C "$OLDPWD" rev-parse --short HEAD)" )
git branch -f gh-pages "$(git -C "$TMP" rev-parse HEAD)"
git worktree remove --force "$TMP"
echo "Klaar: branch gh-pages bijgewerkt. Push met: git push -f origin gh-pages"
