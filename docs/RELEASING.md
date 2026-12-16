# Releasing the SDK

For maintainers. The three packages, `@corpus-relica/sdk-protocol`,
`@corpus-relica/sdk-backend` and `@corpus-relica/sdk-frontend`, are
published to npmjs, publicly, always together and always with the same
version. Users install them with a plain `npm install`; nothing in this
page is needed to use the SDK.

## Before you start

- An npmjs account that may publish to the `@corpus-relica` organization,
  logged in: `npm login`. `npm whoami --registry https://registry.npmjs.org/`
  answers your name.
- The repository is Yarn-only: `yarn install`, never `npm install`.
- npm sends everything in a scope to the registry the npm configuration
  maps that scope to: a line `@corpus-relica:registry=<url>` in a
  `~/.npmrc` or a project's `.npmrc`, such as one pointing at a local
  Verdaccio. Such a mapping outranks both `npm publish --registry` and the
  packages' `publishConfig`. The publish script works around it when
  publishing, but `npm install` and `npm view` still follow it.
  `npm config get @corpus-relica:registry` shows the mapping in effect: it
  should be `undefined` or `https://registry.npmjs.org/` wherever the
  published packages are installed.

## A release

1. **Version.** `./scripts/bump-version.sh X.Y.Z` sets the version of the
   three packages, of the root `package.json` and of the README, and the
   backend's and frontend's dependency on the protocol, and refreshes
   `yarn.lock`. Follow semver: a change to what an existing call
   accepts or answers is a major version.
2. **CHANGELOG.md.** Turn "Unreleased" into `## X.Y.Z — <date>`.
3. **Tests.** Protocol and frontend in full; the backend's unit suites with
   `npx jest --testPathIgnorePatterns='/integration/'` (the backend's Jest
   stops at the first failing suite, and its integration suites need a
   running Portal: run those one at a time against a development Relica).
4. **What would be published.** `yarn clean && yarn build:all`, then in each
   package `npm pack --dry-run`: `dist` (no `__tests__`), `LICENSE`,
   `NOTICE`, `package.json`, and a `README.md`. The backend's
   `publish-config.test.ts` checks the settings behind this.
5. **Install it as a user would.** `yarn pack:all` writes the three
   tarballs to `dist/`. In a copy of `examples/hello-world` outside the
   repository, `npm install <the protocol and backend tarballs>`, then run
   it against a development Relica with an API token
   (`RELICA_BASE_URL=http://localhost:2204 RELICA_API_TOKEN=srt_… node index.mjs`).
6. **Commit** the version, the lockfile and the CHANGELOG.
7. **Publish.** `yarn publish:npm` (`scripts/publish.sh
   https://registry.npmjs.org/`): it checks you're logged in, builds from
   clean, publishes protocol, then backend, then frontend, and waits until
   npmjs answers the new version for each, up to 10 minutes. npm may ask
   you to sign in through the browser for each package. A package's first
   version can take several minutes to appear, with a `0.0.0-stage`
   placeholder shown meanwhile; that is npmjs processing it, not a failure.
   The script puts the package.json files back however it ends. Then
   install the hello-world in a new folder straight from npmjs
   (`npm install`) and run it as in step 5.
8. **Tag** the commit `vX.Y.Z` and push the branch and the tag.

A version can't be published twice, and npmjs allows an unpublish only
within 72 hours; a broken release is fixed with the next version (and
`npm deprecate` on the broken one).

## Trying a change in another project first: Verdaccio

[Verdaccio](https://verdaccio.org) is a registry on your own machine, for
publishing development versions to a project that uses the SDK (Sightcone,
say) without publishing them for everyone. Its settings are in
`.verdaccio/config.yaml`; what it stores stays in `.verdaccio/storage/`,
which git ignores.

Once:

```bash
npm install -g verdaccio
yarn local-registry                              # keep it running
npm adduser --registry http://localhost:4873     # any name and password
```

Each round:

```bash
./scripts/bump-version.sh 7.1.0-dev.1            # the next version, -dev.N
yarn publish:local                               # builds from clean, publishes, checks

# in the project that uses the SDK
npm install @corpus-relica/sdk-backend@7.1.0-dev.1 \
  --@corpus-relica:registry=http://localhost:4873
```

Don't publish to Verdaccio by hand with `npm publish --registry`: a scope
mapping in an `.npmrc` sends it elsewhere (a 409 over an existing version is
the sign). The scope flag on `npm install` is needed for the same reason.
A dev version is never published to npmjs; set the release version with
`bump-version.sh` before a release.

- "Cannot publish over existing version": bump to the next `-dev.N`.
- "ECONNREFUSED localhost:4873": Verdaccio isn't running (`yarn local-registry`).
- "need auth": `npm adduser --registry http://localhost:4873` again.
- Start over: stop Verdaccio, `rm -rf .verdaccio/storage`, start it again.
