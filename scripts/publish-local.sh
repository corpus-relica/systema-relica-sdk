#!/bin/bash
set -e

# Usage: ./scripts/publish-local.sh [registry-url]
# Builds all packages and publishes them to a local Verdaccio registry.
# Default registry: http://localhost:4873 (or $VERDACCIO_URL)
#
# The ~/.npmrc scope mapping @corpus-relica:registry=https://npm.pkg.github.com
# outranks both `npm publish --registry` and publishConfig.registry, so a plain
# "local" publish goes to GitHub. This script points each package's
# publishConfig.registry at Verdaccio AND passes the scope flag, then puts the
# package.json files back (also on failure). See docs/design-notes.md, "Releasing".

REGISTRY=${1:-${VERDACCIO_URL:-http://localhost:4873}}
PACKAGES="protocol backend frontend"

cd "$(dirname "$0")/.."

if ! curl -sf -o /dev/null "$REGISTRY/-/ping"; then
  echo "❌ Error: No registry answering at $REGISTRY"
  echo ""
  echo "Start Verdaccio first: yarn local-registry (or verdaccio)"
  exit 1
fi

if ! npm whoami --registry "$REGISTRY" >/dev/null 2>&1; then
  echo "❌ Error: Not logged in to $REGISTRY"
  echo ""
  echo "Log in first: npm adduser --registry $REGISTRY"
  exit 1
fi

VERSION=$(sed -n 's/^  "version": "\([^"]*\)".*/\1/p' packages/protocol/package.json)
echo "📦 Publishing @corpus-relica SDK $VERSION to $REGISTRY"
echo ""

echo "🔨 Building..."
yarn build:all >/dev/null
echo "  ✓ build:all"
echo ""

# Keep the original package.json files and put them back however we exit
BACKUP=$(mktemp -d)
restore() {
  for pkg in $PACKAGES; do
    if [ -f "$BACKUP/$pkg.json" ]; then
      cp "$BACKUP/$pkg.json" "packages/$pkg/package.json"
    fi
  done
  rm -rf "$BACKUP"
  rm -f package-lock.json
}
trap restore EXIT

for pkg in $PACKAGES; do
  cp "packages/$pkg/package.json" "$BACKUP/$pkg.json"
  sed -i "s#\"registry\": \"[^\"]*\"#\"registry\": \"$REGISTRY\"#" "packages/$pkg/package.json"
done

# Protocol first: backend and frontend depend on it
echo "🚀 Publishing..."
for pkg in $PACKAGES; do
  (cd "packages/$pkg" && npm publish --registry "$REGISTRY" "--@corpus-relica:registry=$REGISTRY" --loglevel=error)
  echo "  ✓ @corpus-relica/sdk-$pkg@$VERSION"
done
echo ""

echo "🔎 Verifying..."
for pkg in $PACKAGES; do
  LATEST=$(npm view "@corpus-relica/sdk-$pkg" version --registry "$REGISTRY" "--@corpus-relica:registry=$REGISTRY")
  if [ "$LATEST" != "$VERSION" ]; then
    echo "❌ Error: $REGISTRY answers @corpus-relica/sdk-$pkg@$LATEST, not $VERSION"
    exit 1
  fi
  echo "  ✓ sdk-$pkg latest is $LATEST"
done
echo ""

echo "✅ Published $VERSION to $REGISTRY"
echo ""
echo "Install in a consuming project:"
echo "  npm install @corpus-relica/sdk-backend@$VERSION @corpus-relica/sdk-frontend@$VERSION \\"
echo "    --@corpus-relica:registry=$REGISTRY"
