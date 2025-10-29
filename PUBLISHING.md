# Publishing systema-relica-sdk to GitHub Packages

## Prerequisites

1. **GitHub Personal Access Token (PAT)** with `write:packages` and `read:packages` permissions
   - Go to: https://github.com/settings/tokens
   - Click "Generate new token (classic)"
   - Select scopes: `write:packages`, `read:packages`, `repo`
   - Copy the token (you'll need it for authentication)

2. **GitHub Repository** for systema-relica-sdk
   - Create at: https://github.com/new
   - Name it `systema-relica-sdk` (or your preferred name)
   - Can be private or public

## Step 1: Configure Authentication

### On Your Development Machine

Create or edit `~/.npmrc` (in your home directory):

```
//npm.pkg.github.com/:_authToken=YOUR_GITHUB_TOKEN
@corpus-relica:registry=https://npm.pkg.github.com
```

Replace `YOUR_GITHUB_TOKEN` with your GitHub Personal Access Token.

**Important**: Never commit `.npmrc` with tokens to git!

## Step 2: Update Package Configurations

The packages are already configured with `publishConfig` pointing to GitHub Packages.

Each package has:
```json
{
  "name": "@corpus-relica/sdk-protocol",
  "publishConfig": {
    "registry": "https://npm.pkg.github.com"
  }
}
```

## Step 3: Initialize Git Repository

```bash
cd /home/marc/Relica/labs/systema-relica-sdk
git init
git add .
git commit -m "Initial commit: Systema Relica SDK"
```

## Step 4: Link to GitHub

```bash
# Replace corpus-relica with your GitHub username
git remote add origin https://github.com/corpus-relica/systema-relica-sdk.git
git branch -M main
git push -u origin main
```

## Step 5: Publish Packages

### Publish All Packages (First Time)

```bash
# From systema-relica-sdk root
yarn build:all

# Publish protocol first (no dependencies)
cd packages/protocol
npm publish

# Then backend (depends on protocol)
cd ../backend
npm publish

# Then frontend (depends on protocol)
cd ../frontend
npm publish
```

### Update Workflow (After Changes)

```bash
# 1. Bump versions in package.json files
# 2. Rebuild
yarn build:all

# 3. Publish updated packages
cd packages/protocol && npm publish
cd ../backend && npm publish
cd ../frontend && npm publish
```

## Step 6: Use in Other Projects

### Configure Project to Use GitHub Packages

In any project that wants to use the SDK, create/update `.npmrc` in the project root:

```
@corpus-relica:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=YOUR_GITHUB_TOKEN
```

### Install Packages

In `package.json`:

```json
{
  "dependencies": {
    "@corpus-relica/sdk-protocol": "^1.0.0",
    "@corpus-relica/sdk-backend": "^1.0.0",
    "@corpus-relica/sdk-frontend": "^1.0.0"
  }
}
```

Then run:
```bash
npm install
# or
yarn install
```

## Versioning Strategy

### Semantic Versioning

- **Patch** (1.0.X): Bug fixes, no breaking changes
- **Minor** (1.X.0): New features, no breaking changes
- **Major** (X.0.0): Breaking changes

### Version Bump Workflow

```bash
# In each package directory

# Patch version (1.0.0 -> 1.0.1)
npm version patch

# Minor version (1.0.1 -> 1.1.0)
npm version minor

# Major version (1.1.0 -> 2.0.0)
npm version major
```

This automatically updates `package.json` and creates a git tag.

## Automation (Optional)

### GitHub Actions Workflow

Create `.github/workflows/publish.yml`:

```yaml
name: Publish to GitHub Packages

on:
  push:
    tags:
      - 'v*'

jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write

    steps:
      - uses: actions/checkout@v3

      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          registry-url: 'https://npm.pkg.github.com'
          scope: '@relica'

      - name: Install dependencies
        run: yarn install

      - name: Build packages
        run: yarn build:all

      - name: Publish packages
        run: |
          cd packages/protocol && npm publish
          cd ../backend && npm publish
          cd ../frontend && npm publish
        env:
          NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

Usage:
```bash
# Tag a release
git tag v1.0.0
git push origin v1.0.0

# GitHub Actions will automatically publish
```

## Troubleshooting

### Authentication Issues

If you get 401/403 errors:
1. Verify your token has `write:packages` permission
2. Check token hasn't expired
3. Ensure `.npmrc` is configured correctly
4. Try: `npm login --registry=https://npm.pkg.github.com`

### Package Not Found

If installation fails:
1. Verify package is published: https://github.com/corpus-relica/systema-relica-sdk/packages
2. Check `.npmrc` has correct registry
3. Ensure you have access to the repository

### Version Conflicts

If you get version resolution errors:
1. Check all packages are published with compatible versions
2. Update `package.json` to use exact versions (`1.0.0` instead of `^1.0.0`)
3. Clear package manager cache: `npm cache clean --force` or `yarn cache clean`
