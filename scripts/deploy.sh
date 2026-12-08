#!/usr/bin/env bash
# Bouwt de webapp en zet de inhoud van dist/ als nieuwe commit op de branch gh-pages
# (GitHub Pages: "Deploy from a branch" → gh-pages / root). Geen force-push nodig: elke publicatie is een gewone commit.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
npx tsc -b && npx vitest run && npm run build
touch dist/.nojekyll
git fetch -q origin gh-pages:gh-pages 2>/dev/null || true
TMP=$(mktemp -d)
if git rev-parse -q --verify gh-pages >/dev/null; then
  git worktree add -q "$TMP" gh-pages
else
  git worktree add -q --detach "$TMP" && git -C "$TMP" checkout -q --orphan gh-pages
fi
( cd "$TMP" && git rm -rqf . >/dev/null 2>&1 || true
  cp -a "$ROOT/dist/." . && git add -A
  git commit -qm "Publicatie $(git -C "$ROOT" rev-parse --short HEAD)" || echo "Geen wijzigingen." )
git worktree remove --force "$TMP"
echo "Klaar: branch gh-pages bijgewerkt. Publiceren: git push origin gh-pages"
