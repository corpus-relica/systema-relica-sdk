# Command Reference

## Setup (One-Time)

```bash
# 1. Get token from https://github.com/settings/tokens
# 2. Add to ~/.npmrc:
echo "//npm.pkg.github.com/:_authToken=YOUR_TOKEN" >> ~/.npmrc
echo "@corpus-relica:registry=https://npm.pkg.github.com" >> ~/.npmrc

# 3. Update package.json files with your GitHub username
cd /home/marc/Relica/labs/systema-relica-sdk
sed -i 's/corpus-relica/corpus-relica/g' packages/*/package.json

# 4. Initialize and push to GitHub
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/corpus-relica/systema-relica-sdk.git
git push -u origin main
```

## Publishing

### First Time Publish

```bash
cd /home/marc/Relica/labs/systema-relica-sdk

# Build all packages
yarn build:all

# Publish in order (protocol has no deps, must be first)
cd packages/protocol && npm publish && cd ../..
cd packages/backend && npm publish && cd ../..
cd packages/frontend && npm publish && cd ../..
```

### Update & Republish

```bash
# 1. Make your code changes

# 2. Bump version (do this in each changed package)
cd packages/protocol
npm version patch    # or minor, or major
cd ../..

# 3. Rebuild
yarn build:all

# 4. Republish changed packages
cd packages/protocol && npm publish && cd ../..
cd packages/backend && npm publish && cd ../..
cd packages/frontend && npm publish && cd ../..
```

### Quick Version Bumps

```bash
# Patch (1.0.0 -> 1.0.1) - bug fixes
npm version patch

# Minor (1.0.0 -> 1.1.0) - new features
npm version minor

# Major (1.0.0 -> 2.0.0) - breaking changes
npm version major
```

## Development

### Build Commands

```bash
# Build all packages
yarn build:all

# Build individual packages
yarn build:protocol
yarn build:backend
yarn build:frontend

# Watch mode (auto-rebuild on changes)
cd packages/protocol && yarn watch
```

### Clean Build

```bash
# Clean all dist directories
yarn clean

# Rebuild from scratch
yarn clean && yarn build:all
```

### Create Local .tgz Files (for testing)

```bash
yarn pack:all

# Creates files in dist/:
# - relica-sdk-protocol-1.0.0.tgz
# - relica-sdk-backend-1.0.0.tgz
# - relica-sdk-frontend-1.0.0.tgz
```

## Using in Projects

### Project Setup

```bash
cd /path/to/your/project

# Create .npmrc in project root
cat > .npmrc << 'EOF'
@corpus-relica:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=YOUR_TOKEN
EOF

# Update package.json
# Add dependencies manually or:
npm install @corpus-relica/sdk-protocol@^1.0.0
npm install @corpus-relica/sdk-backend@^1.0.0
npm install @corpus-relica/sdk-frontend@^1.0.0
```

### Update SDK Version in Project

```bash
# Update to latest version
npm update @corpus-relica/sdk-protocol
npm update @corpus-relica/sdk-backend
npm update @corpus-relica/sdk-frontend

# Or install specific version
npm install @corpus-relica/sdk-protocol@1.2.0
```

## Troubleshooting

### Check Published Packages

```bash
# View on GitHub
# Visit: https://github.com/corpus-relica/systema-relica-sdk/packages

# List versions via npm
npm view @corpus-relica/sdk-protocol versions
npm view @corpus-relica/sdk-backend versions
npm view @corpus-relica/sdk-frontend versions
```

### Clear Caches

```bash
# npm
npm cache clean --force

# yarn
yarn cache clean

# Remove and reinstall
rm -rf node_modules package-lock.json yarn.lock
npm install
```

### Test Package Before Publishing

```bash
# Create tarball
cd packages/protocol
npm pack

# Install in test project
cd /path/to/test/project
npm install /home/marc/Relica/labs/systema-relica-sdk/packages/protocol/relica-sdk-protocol-1.0.0.tgz
```

### Unpublish (if needed)

```bash
# Unpublish specific version (within 72 hours)
npm unpublish @corpus-relica/sdk-protocol@1.0.0

# Deprecate instead (better practice)
npm deprecate @corpus-relica/sdk-protocol@1.0.0 "Use version 1.0.1 instead"
```

## Git Workflow

### Tag Releases

```bash
# Tag a version
git tag v1.0.0
git push origin v1.0.0

# List tags
git tag -l

# Delete tag (if mistake)
git tag -d v1.0.0
git push origin :refs/tags/v1.0.0
```

### Branch for Development

```bash
# Create feature branch
git checkout -b feature/new-functionality

# Make changes, commit
git add .
git commit -m "Add new functionality"

# Push and create PR
git push -u origin feature/new-functionality
```

## Quick Reference

| Task | Command |
|------|---------|
| Build all | `yarn build:all` |
| Publish all | `cd packages/protocol && npm publish && cd ../backend && npm publish && cd ../frontend && npm publish` |
| Bump version | `npm version patch/minor/major` |
| Install in project | `npm install @corpus-relica/sdk-backend` |
| Update project SDK | `npm update @corpus-relica/sdk-*` |
| View versions | `npm view @corpus-relica/sdk-protocol versions` |
| Clear cache | `npm cache clean --force` |

## Common Workflows

### Workflow: Fix Bug and Republish

```bash
# 1. Fix the bug in source code
# 2. Bump version
cd packages/backend
npm version patch

# 3. Rebuild
cd ../..
yarn build:all

# 4. Republish
cd packages/backend && npm publish
```

### Workflow: Add New Feature

```bash
# 1. Create branch
git checkout -b feature/my-feature

# 2. Implement feature
# ... make code changes ...

# 3. Test locally
yarn build:all

# 4. Commit and push
git add .
git commit -m "feat: add new feature"
git push -u origin feature/my-feature

# 5. After merge to main:
npm version minor
yarn build:all
npm publish
```

### Workflow: Breaking Change

```bash
# 1. Make breaking changes
# ... update code ...

# 2. Update documentation about breaking changes

# 3. Bump major version
npm version major  # 1.0.0 -> 2.0.0

# 4. Rebuild and republish
yarn build:all
npm publish

# 5. Tag release
git tag v2.0.0
git push origin v2.0.0
```
