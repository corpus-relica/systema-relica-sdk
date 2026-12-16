#!/bin/bash
set -e

# Usage: ./scripts/publish.sh <registry-url>
#   yarn publish:local   publishes to a local Verdaccio (http://localhost:4873,
#                        or $VERDACCIO_URL)
#   yarn publish:npm     publishes the release to https://registry.npmjs.org/
# Builds all three packages from clean and publishes them, protocol first.
# Steps and checks before a release: docs/RELEASING.md.
#
# A ~/.npmrc scope mapping such as @corpus-relica:registry=<another registry>
# outranks both `npm publish --registry` and publishConfig.registry, so a
# plain publish can go to the wrong registry. This script points each
# package's publishConfig.registry at the target AND passes the scope flag,
# then puts the package.json files back (also on failure). See
# docs/design-notes.md, "Releasing".

REGISTRY=${1:?Usage: ./scripts/publish.sh <registry-url>}
REGISTRY=${REGISTRY%/}
PACKAGES="protocol backend frontend"

cd "$(dirname "$0")/.."

if ! curl -sf -o /dev/null "$REGISTRY/-/ping"; then
  echo "❌ Error: No registry answering at $REGISTRY"
  echo ""
  echo "For Verdaccio, start it first: yarn local-registry"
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

echo "🔨 Building from clean..."
yarn clean >/dev/null
yarn build:all >/dev/null
echo "  ✓ clean, build:all"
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
  # A public registry can take a moment to answer the new version
  for try in 1 2 3 4 5 6; do
    LATEST=$(npm view "@corpus-relica/sdk-$pkg" version --registry "$REGISTRY" "--@corpus-relica:registry=$REGISTRY" 2>/dev/null || true)
    [ "$LATEST" = "$VERSION" ] && break
    sleep 5
  done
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
