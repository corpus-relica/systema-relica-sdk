# Local Registry Setup with Verdaccio

Use Verdaccio to publish and test SDK versions locally without polluting the GitHub registry.

## One-Time Setup

```bash
# 1. Install Verdaccio globally
npm install -g verdaccio

# 2. Start Verdaccio (keep running in background)
yarn local-registry

# 3. In another terminal, create a local user
npm adduser --registry http://localhost:4873
# Username: test
# Password: test
# Email: test@test.com
```

The Verdaccio config (`.verdaccio/config.yaml`) is already set up with:
- `max_users: 1000` - allows user registration
- `publish: $all` for `@corpus-relica/*` - allows anyone to publish scoped packages

## Daily Development Workflow

### In SDK Repo (Testing Changes)

```bash
# 1. Make your code changes

# 2. Bump to a dev version
./scripts/bump-version.sh 4.1.0-dev.1

# 3. Build and publish to local registry
yarn publish:local          # or ./scripts/publish-local.sh [registry-url]

# 4. Continue iterating
./scripts/bump-version.sh 4.1.0-dev.2
yarn publish:local
```

`publish:local` builds everything, publishes protocol, backend and frontend in
that order, and checks the registry answers the new version. Your `~/.npmrc`
maps `@corpus-relica` to GitHub Packages, and that mapping outranks both
`npm publish --registry` and `publishConfig.registry`. So the script points
each package's `publishConfig.registry` at Verdaccio and passes
`--@corpus-relica:registry` while it publishes, then restores the
package.json files, even on failure.

### In Consuming Projects

```bash
# First time: point to local registry
npm config set @corpus-relica:registry http://localhost:4873

# Install latest from local registry
npm install @corpus-relica/sdk-protocol@latest
npm install @corpus-relica/sdk-backend@latest
npm install @corpus-relica/sdk-frontend@latest

# Or install specific alpha version
npm install @corpus-relica/sdk-backend@1.1.6-alpha.1

# Update to latest alpha
npm update @corpus-relica/sdk-protocol @corpus-relica/sdk-backend @corpus-relica/sdk-frontend
```

### Publishing Release to GitHub

```bash
# 1. Bump to release version (patch, minor, or major)
yarn version:release  # Uses npm version patch

# 2. Publish to GitHub Packages
yarn publish:remote

# 3. Point consuming projects back to GitHub
npm config set @corpus-relica:registry https://npm.pkg.github.com
```

## Advantages

- **Fast iteration**: Publish takes ~2 seconds vs minutes for remote
- **Multiple versions**: Different projects can test different alpha versions
- **No registry pollution**: Alpha versions stay local
- **Offline work**: No internet required
- **Real npm workflow**: Full package resolution testing

## Maintenance

### Stop Verdaccio
```bash
# Just Ctrl+C in terminal or:
pkill -f "verdaccio --config"
```

### Clear Local Registry
```bash
rm -rf .verdaccio/storage
# Restart Verdaccio after clearing
```

### Check What's Published
Browse to http://localhost:4873 in your browser

## Troubleshooting

**"Cannot publish over existing version"**
```bash
./scripts/bump-version.sh 4.1.0-dev.3  # Bump to the next dev version
yarn publish:local
```

**A 409 from npm.pkg.github.com during a "local" publish**: the `~/.npmrc` scope mapping sent it to GitHub. Use `yarn publish:local`, not a hand-run `npm publish --registry`.

**"ECONNREFUSED localhost:4873"**
```bash
yarn local-registry  # Start Verdaccio
```

**"need auth" or "not allowed to publish"**
```bash
npm adduser --registry http://localhost:4873
# Then try publishing again
```
