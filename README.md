# Systema Relica SDK

TypeScript packages for building applications on
[Relica](https://github.com/corpus-relica/systema-relica), a semantic
knowledge platform built on the Gellish language: everything it knows is a
fact relating two things, and the SDK turns those facts into objects you can
read and change.

**Version:** `7.1.0`, for a Relica whose UIDs are text (the Gellish 2020
library).

| Package | What it is for |
|---|---|
| [`@corpus-relica/sdk-backend`](packages/backend) | Node: talk to Relica. `PortalClient` for scripts and tools; `RelicaBackendSDK` for a server acting for signed-in people |
| [`@corpus-relica/sdk-frontend`](packages/frontend) | The browser: rich entities with domain methods, kept live over a socket. Talks to *your* backend, not to Relica |
| [`@corpus-relica/sdk-protocol`](packages/protocol) | The types and constants the other two share; installed with them |

## How the pieces fit

```
browser                        your server                     Relica
RelicaFrontendSDK ── HTTP + ──▶ your routes, RelicaBackendSDK ── HTTP ──▶ Portal
                     socket.io  (one per request, the person's
                                login JWT)
scripts, tools: PortalClient ─────────────────────── HTTP ──────▶ Portal
```

- **The backend SDK** runs on a server you control and is the only part
  that talks to Relica. Every call acts as one person, with their login
  JWT, so Relica decides what they may read and write.
- **The frontend SDK** runs in the browser and talks only to your server,
  never to Relica. It holds entities as objects with methods for their
  category, updates them optimistically, and listens for changes. Your
  server provides the routes and socket events it calls,
  [docs/APP_BACKEND.md](docs/APP_BACKEND.md).
- **`PortalClient`**, part of the backend package, is the thin client
  underneath: on its own, it suits a script or tool with an API token.
- **The protocol package** holds the types and Relica UIDs both sides use.

## Before you start: a Relica to talk to

The SDK needs a running Relica. To run one on your own machine, follow
[Relica's getting-started page](https://github.com/corpus-relica/systema-relica/blob/main/docs/getting-started.md):
it starts Relica's appliance, which answers on `http://localhost:8204`, runs
its setup wizard and shows where in **Settings** to make an API token
(`srt_…`) for scripts.

To use Relica from Claude instead of from code, see
[relica-mcp](https://github.com/corpus-relica/relica-mcp), Relica's MCP
server.

## Install

```bash
npm install @corpus-relica/sdk-backend      # Node
npm install @corpus-relica/sdk-frontend     # the browser (needs an app backend)
```

The packages are on npmjs; no token or registry setting is needed. Node 18
or later.

## First use: search and read

```typescript
import { PortalClient } from '@corpus-relica/sdk-backend';

const client = new PortalClient({
  baseUrl: 'http://localhost:8204',
  apiToken: process.env.RELICA_API_TOKEN, // srt_…
});

// Each call's first argument is a per-call token; undefined sends apiToken.
const { hits } = await client.search(undefined, 'pump', { limit: 5 });
const { data } = await client.getModel(hits[0].uid, undefined);
console.log(data.model.name, data.model.category, data.model.definitions);
```

[`examples/hello-world`](examples/hello-world) is this as a script you can
run. `PortalClient` answers most calls as `{ success, data, error }`; a
search that Relica refuses throws `PortalRequestError`.

**A client acts as the token it was created with.** A token passed to a
call wins. Created without a token, every call must bring one, and a call
without one throws `AuthenticationError` before anything is sent. So in a
server acting for several people, don't store the server's own token in a
shared client: create it without one, or make one client per person.

## A server acting for signed-in people

`RelicaBackendSDK` works with a person's **login JWT** (from Relica's
`/auth/login`), whose claims carry the collections that person may see and
write; it refuses an API token. Make one scoped SDK per request with
`withToken`, so concurrent people never share a token:

```typescript
import {
  RelicaBackendSDK,
  PortalClient,
  InMemoryCacheAdapter,
  InMemoryPubSubAdapter,
} from '@corpus-relica/sdk-backend';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';

const sdk = new RelicaBackendSDK(
  new PortalClient({ baseUrl: 'http://localhost:8204' }),
  new InMemoryCacheAdapter(),
  new InMemoryPubSubAdapter()
);

const login = await sdk.auth.login({ username, password });

// per request, with that person's token
const scoped = sdk.withToken(login.access_token);
const thing = await scoped.get('730044');
const occurrences = await scoped.getByKind({ kindUid: QuintessentialTypes.OCCURRENCE });
const { hits } = await scoped.search('pump');
```

`sdk.auth` also has `refresh`, `switchEnvironment` and `logout`. The domain
operations (`scoped.physicalObjectOps`, `scoped.occurrences`,
`scoped.states`, `scoped.aspects`, `scoped.methods`, …), what each means in
Relica's model and every method they have, are in
[docs/SEMANTIC_API.md](docs/SEMANTIC_API.md). Use your own cache and
pub/sub adapters (Redis, say) when you run more than one server process.

## The browser: `RelicaFrontendSDK`

The frontend SDK keeps entities in the browser, gives each one methods for
its category (a physical object can `addPart`, `connect`, `putIn` …),
updates them optimistically, and listens for changes. It talks to **your
app's backend**, which serves it with `RelicaBackendSDK`:
[docs/APP_BACKEND.md](docs/APP_BACKEND.md) lists the routes and socket
events it needs. It has no React provider or hooks of its own.

```typescript
import { RelicaFrontendSDK } from '@corpus-relica/sdk-frontend';

const sdk = new RelicaFrontendSDK('https://your-app.example/api', {
  token: loginJwt,                       // the person's login JWT
  refreshToken: () => yourApp.refresh(), // optional: answers a new JWT
});

const pump = await sdk.get('130206');
sdk.onEntityUpdate((entity) => console.log('updated', entity.getUid()));
```

Its session scope comes from the token's claims (`defaultCollectionId`,
`visibleCollections`, `environmentId`):

```typescript
const session = sdk.getSessionContext();
sdk.onSessionContextChanged((next) => console.log('scope changed', next));
await sdk.switchEnvironment('env-b');
sdk.setDefaultCollectionId('1000000007');
```

### UIDs Are Text

From 7.0.0 every UID is text (`Uid`): digits such as `"730044"`, or for a
number `#` and its written value (`"#34E-1"` is 3.4). Pass UIDs as text,
compare them with `===` and order them with `compareUids`; never turn one
into a number. A number's UID follows from how it is written, so pass a
number as the text you mean (`"3.40"` and `"3.4"` are different numbers).
See CHANGELOG.md, 7.0.0, for moving from 6.x.

## Documentation

- [examples/hello-world](examples/hello-world): search and read a model with `PortalClient`
- [docs/SEMANTIC_API.md](docs/SEMANTIC_API.md): the backend SDK's operations, area by area, and every method
- [docs/APP_BACKEND.md](docs/APP_BACKEND.md): what your backend provides for the frontend SDK
- [docs/design-notes.md](docs/design-notes.md): rules for changing the SDK
- [docs/RELEASING.md](docs/RELEASING.md): releasing (maintainers)
- [CHANGELOG.md](CHANGELOG.md): what changed in each version

## Development

```bash
yarn install        # Yarn only
yarn build:all      # protocol, then backend, then frontend
yarn test
```

## Contributing

Issues and discussion are welcome. Pull requests require a CLA — see [CONTRIBUTING.md](CONTRIBUTING.md). Before changing the code, read [docs/design-notes.md](docs/design-notes.md).

Until the public release (2026-12-16) the SDK used a private issue tracker.
Issue and pull request numbers in commits from before that date, and in the
code, docs and CHANGELOG entries that describe work from before it, refer to
that tracker, not to this repository's issues. `systema-relica#N` refers to
the platform's private tracker, which it used until 2026-12-07; newer
references name `systema-relica-public#N`. `git blame` shows when a line was
written.

## License

[Apache License 2.0](LICENSE) © Ad Specmentis Foundation. See [NOTICE](NOTICE).

The Systema Relica platform itself is licensed under the [AGPL-3.0](https://github.com/corpus-relica/systema-relica). This client is permissively licensed so you can build applications on Relica under whatever terms you choose.
