# Quick Start: Publishing to GitHub Packages

## 1. Get Your GitHub Token

Visit: https://github.com/settings/tokens

Click **"Generate new token (classic)"** and select:
- ✅ `write:packages`
- ✅ `read:packages`
- ✅ `repo`

Copy the token!

## 2. Configure npm Authentication

Create `~/.npmrc` in your home directory:

```bash
echo "//npm.pkg.github.com/:_authToken=YOUR_TOKEN_HERE" >> ~/.npmrc
echo "@corpus-relica:registry=https://npm.pkg.github.com" >> ~/.npmrc
```

Replace `YOUR_TOKEN_HERE` with your actual token.

## 3. Create GitHub Repository

1. Go to https://github.com/new
2. Name: `systema-relica-sdk`
3. Privacy: Your choice (private recommended)
4. Click **Create repository**

## 4. Initialize Git & Push

```bash
cd /home/marc/Relica/labs/systema-relica-sdk

# Update package.json files with your GitHub username
# Replace corpus-relica in all three package.json files:
sed -i 's/corpus-relica/your-actual-username/g' packages/*/package.json

# Initialize git
git init
git add .
git commit -m "Initial commit: Systema Relica SDK"

# Connect to GitHub (replace corpus-relica)
git remote add origin https://github.com/corpus-relica/systema-relica-sdk.git
git branch -M main
git push -u origin main
```

## 5. Publish Packages

```bash
# Build all packages
yarn build:all

# Publish in order (protocol first, then others)
cd packages/protocol && npm publish
cd ../backend && npm publish
cd ../frontend && npm publish
cd ../..
```

## 6. Use in Other Projects

In your project (like rlc_lightcone), create `.npmrc`:

```
@corpus-relica:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=YOUR_TOKEN_HERE
```

Update `package.json`:

```json
{
  "dependencies": {
    "@corpus-relica/sdk-protocol": "^1.0.0",
    "@corpus-relica/sdk-backend": "^1.0.0",
    "@corpus-relica/sdk-frontend": "^1.0.0"
  }
}
```

Then:
```bash
npm install
# or
yarn install
```

## Usage Examples

### Bidirectional Relation Traversal

Query relationships in multiple directions using the `direction` parameter:

**Backend SDK:**
```typescript
import { RelicaBackendSDK, RELATION_DIRECTIONS } from '@corpus-relica/sdk-backend';

// Initialize SDK
const backendSdk = new RelicaBackendSDK(portalClient, userToken);

// Get outbound connections (default - entities this object connects to)
const outbound = await backendSdk.physicalObjects.getConnections(tableUid);

// Get inbound connections (entities connecting TO this object)
const inbound = await backendSdk.physicalObjects.getConnections(tableUid, {
  direction: 'inbound'
});

// Get all connections in both directions (merged and deduplicated)
const allConnections = await backendSdk.physicalObjects.getConnections(tableUid, {
  direction: RELATION_DIRECTIONS.BOTH
});

// Combine with depth traversal and kind filtering
const deepInbound = await backendSdk.physicalObjects.getConnections(tableUid, {
  direction: 'inbound',
  depth: 2,
  kindUid: PUMP_KIND_UID
});
```

**Frontend SDK:**
```typescript
import { RelicaFrontendSDK } from '@corpus-relica/sdk-frontend';

// Initialize SDK
const frontendSdk = new RelicaFrontendSDK(apiBaseUrl);

// Fetch entity with connection data
const table = await frontendSdk.getPhysicalObject(tableUid);

// Get outbound connections (default)
const connections = table.getConnections();

// Get inbound connections
const inbound = table.getConnections('inbound');

// Get all connections (both directions)
const allConnections = table.getConnections('both');
```

**Key Points:**
- Direction parameter is optional (defaults to `'outbound'` for backward compatibility)
- `'outbound'`: Standard direction (entity → connected entities)
- `'inbound'`: Reverse direction (entities → this entity)
- `'both'`: Combines both directions with automatic deduplication
- Use `RELATION_DIRECTIONS` constants for type-safe direction specification

## Updating SDK

When you make changes:

```bash
# 1. Make your code changes

# 2. Bump version (choose one)
cd packages/protocol
npm version patch  # 1.0.0 -> 1.0.1
# or npm version minor  # 1.0.0 -> 1.1.0
# or npm version major  # 1.0.0 -> 2.0.0

# 3. Rebuild and republish
cd ../..
yarn build:all
cd packages/protocol && npm publish
cd ../backend && npm publish
cd ../frontend && npm publish
```

## Troubleshooting

**"401 Unauthorized"**
- Check your token in `~/.npmrc`
- Verify token has `write:packages` permission

**"404 Package not found"**
- Ensure packages are published: https://github.com/corpus-relica/systema-relica-sdk/packages
- Check `.npmrc` has `@corpus-relica:registry=https://npm.pkg.github.com`

**"Cannot resolve @corpus-relica/sdk-protocol"**
- Publish protocol package first
- Make sure consuming project has `.npmrc` configured

That's it! You can now use different versions of the SDK across multiple projects.
