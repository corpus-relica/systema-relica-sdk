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

# Update version in the root package.json and the three packages' (the
# root is never published, but it states the version the repo is at)
echo "📝 Updating package versions..."
for pkg in . packages/protocol packages/backend packages/frontend; do
  sed -i "s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" "$pkg/package.json"
  echo "  ✓ ${pkg#./}/package.json"
done
echo ""

# The README states the version
sed -i "s/^\*\*Version:\*\* \`[^\`]*\`/**Version:** \`$VERSION\`/" README.md
echo "  ✓ README.md"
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
if [ "$VERSION_TYPE" = "dev" ]; then
  echo "  yarn publish:local   (builds from clean, publishes to Verdaccio)"
else
  echo "  1. Add the version to CHANGELOG.md and commit"
  echo "  2. Follow docs/RELEASING.md: checks, then yarn publish:npm"
fi
