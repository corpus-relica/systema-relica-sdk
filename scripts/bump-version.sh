#!/bin/bash
set -e

# Usage: ./scripts/bump-version.sh <version>
# Examples:
#   ./scripts/bump-version.sh 1.3.0-dev.3   # Dev version
#   ./scripts/bump-version.sh 1.3.0         # Release version

VERSION=$1

if [ -z "$VERSION" ]; then
  echo "❌ Error: Version required"
  echo ""
  echo "Usage: ./scripts/bump-version.sh <version>"
  echo ""
  echo "Examples:"
  echo "  ./scripts/bump-version.sh 1.3.0-dev.3   # Development version"
  echo "  ./scripts/bump-version.sh 1.3.0         # Release version"
  exit 1
fi

# Validate version format (basic semver or semver-dev.x)
if ! [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-dev\.[0-9]+)?$ ]]; then
  echo "❌ Error: Invalid version format"
  echo ""
  echo "Version must be in format:"
  echo "  - X.Y.Z (release version)"
  echo "  - X.Y.Z-dev.N (development version)"
  exit 1
fi

# Determine if this is a dev or release version
if [[ "$VERSION" =~ -dev\. ]]; then
  VERSION_TYPE="dev"
else
  VERSION_TYPE="release"
fi

echo "🔧 Bumping to $VERSION ($VERSION_TYPE version)..."
echo ""

# Update version in all package.json files
echo "📝 Updating package versions..."
for pkg in packages/protocol packages/backend packages/frontend; do
  sed -i "s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" "$pkg/package.json"
  echo "  ✓ $pkg"
done
echo ""

# Update internal protocol dependency references
echo "📝 Updating internal dependencies..."
for pkg in packages/backend packages/frontend; do
  sed -i "s/\"@corpus-relica\/sdk-protocol\": \"[^\"]*\"/\"@corpus-relica\/sdk-protocol\": \"^$VERSION\"/" "$pkg/package.json"
  echo "  ✓ $pkg"
done
echo ""

# Update yarn lockfile
echo "📦 Updating yarn lockfile..."
yarn install --silent
echo "  ✓ yarn.lock updated"
echo ""

echo "✅ Successfully bumped to version $VERSION"
echo ""
echo "Next steps:"
echo "  1. Build: yarn build:all"
if [ "$VERSION_TYPE" = "dev" ]; then
  echo "  2. Publish to Verdaccio:"
  echo "     cd packages/protocol && npm publish --registry http://localhost:4873 && cd ../.."
  echo "     cd packages/backend && npm publish --registry http://localhost:4873 && cd ../.."
  echo "     cd packages/frontend && npm publish --registry http://localhost:4873 && cd ../.."
else
  echo "  2. Commit and push changes"
  echo "  3. Publish to GitHub Packages:"
  echo "     cd packages/protocol && npm publish && cd ../.."
  echo "     cd packages/backend && npm publish && cd ../.."
  echo "     cd packages/frontend && npm publish && cd ../.."
fi
