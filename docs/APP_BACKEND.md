# What the frontend SDK needs from your backend

`RelicaFrontendSDK` (`@corpus-relica/sdk-frontend`) runs in the browser and
never talks to Relica itself. It talks to **your app's backend**, at the URL
you give it (`new RelicaFrontendSDK('https://your-app/api', { token })`),
and your backend talks to Relica through `RelicaBackendSDK`
(`@corpus-relica/sdk-backend`). This page lists everything the frontend SDK
calls, so you can provide it.

There is no ready-made backend in this repository yet. For a script or a
server that only reads, you don't need the frontend SDK at all: use
`PortalClient` from the backend package (see `examples/hello-world`).

## The token

The frontend SDK sends a person's **login JWT** (from Relica's
`/auth/login`, through `sdk.auth.login` on your backend), not an API token:

- it reads the JWT's `defaultCollectionId`, `visibleCollections` and
  `environmentId` claims for its session scope, and refuses a token without
  them;
- every HTTP request carries `Authorization: Bearer <jwt>` and
  `x-environment-id: <environmentId>`;
- the socket.io handshake carries `{ access_token: <jwt> }` as its `auth`
  payload.

On your backend, make one scoped SDK per request from that token,
`sdk.withToken(jwt)`, so concurrent people never share a token.
`RelicaBackendSDK` refuses an API token (`srt_…`): it needs the JWT's claims.

When a request answers 401 and the app passed `refreshToken` (a function
answering a new access token), the frontend SDK calls it once and retries.

## HTTP routes

Paths are relative to the URL given to `RelicaFrontendSDK`. UIDs are text
and arrive URL-encoded (`%2334E-1` for `#34E-1`).

| Frontend call | Request | Answer | On your backend |
|---|---|---|---|
| `sdk.get(uid)` | `GET /entities/:uid` | `EntityData` | `scoped.get(uid)` |
| `sdk.getByKind(kindUid)` | `GET /entities?kindUid=` | `EntityData[]` | `scoped.getByKind({ kindUid })` |
| `sdk.create(kindUid, data)` | `POST /entities`, body `{ kindUid, data }` | `EntityData` | `scoped.create(kindUid, data)` |
| `sdk.delete(uids)` | `DELETE /entities`, body `{ uids }` | anything | `scoped.delete(uids)` |
| every entity behaviour (`entity.addPart(…)`, `entity.setName(…)` …) | `POST /entities/commands`, body an `EntityCommand` | the `CommandResult` | `scoped.execute(command)` |
| `sdk.switchEnvironment(id)` | `POST /auth/switch-environment`, body `{ environmentId, refresh_token? }` | `{ access_token, … }` | `sdk.auth.switchEnvironment({ access_token, environmentId, refresh_token })` |
| `sdk.aspects.getQualificationsForKind(uid)` | `GET /aspects/kinds/:uid/qualifications` | `{ uid, name }[]` | `scoped.aspects.getQualificationsForKind(uid)` |

A command that Relica refuses answers `{ success: false, error }`, with a
2xx status or not: the frontend SDK throws either way and undoes its
optimistic change. Answer the `CommandResult` as `execute` returns it.

## Socket.io

The frontend SDK opens a socket.io connection (websocket transport) to the
same URL, in the browser only (not under Node).

| Direction | Event | Payload | What it's for |
|---|---|---|---|
| client → server | `subscribe` | `{ entityUid }` | send this connection the events of one entity |
| client → server | `subscribeToKind` | `{ kindUid }` | send it the events of every entity of a kind |
| client → server | `auth:reauth` (with an ack callback) | `{ access_token, … }` | the client's token was refreshed; answer `{ success: true }` (or emit `auth:reauth:ack`) once the connection uses it |
| server → client | `entity:created`, `entity:updated`, `entity:deleted` | an `EntityEvent` | the entity changed; the SDK refetches or drops it |

The client sends its subscriptions again after a reconnect.

`RelicaBackendSDK` publishes every event through the `PubSubAdapter` you
give it, on `entity:<uid>` and on `entity:all`. Bridge them to the sockets:
for `subscribe`, `scoped.subscribe(entityUid, emit)`; for
`subscribeToKind`, `scoped.subscribeToKind(kindUid, emit)`. Note the
names: an `EntityEvent`'s `type` is written with a dot
(`EntityEventType.CREATED` is `'entity.created'`), and the socket event
with a colon (`entity:created`), so emit `entity:created`,
`entity:updated` and `entity:deleted` for the three types (the SDK listens
for no `refreshed` event). Unsubscribe when the socket disconnects.
