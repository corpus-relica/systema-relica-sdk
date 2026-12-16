# Hello, Relica

A Node script that searches a Relica instance by name and meaning, then
reads the first hit's model, with `PortalClient` from
`@corpus-relica/sdk-backend`.

## What you need

- Node 18 or later.
- A running Relica. The self-hosted install answers on
  `http://localhost:8204` (the script's default); a development setup's
  Portal is `http://localhost:2204`.
- An API token for your account. Sign in to Relica, open **Settings**, and
  make one; it starts with `srt_`. A token reads only what your account may
  see.

## Run it

```bash
npm install
RELICA_API_TOKEN=srt_… node index.mjs "physical object"
```

Point it at another Relica with `RELICA_BASE_URL`:

```bash
RELICA_BASE_URL=http://localhost:2204 RELICA_API_TOKEN=srt_… node index.mjs pump
```

It prints up to five hits, then the first one's model. On the Gellish
library that a new Relica starts with:

```
$ RELICA_API_TOKEN=srt_… node index.mjs pump
Search "pump":
  130206  pump  (kind, physical-object, under rotating equipment item)
  130199  positive displacement pump  (kind, physical-object, under pump)
  131378  pulp pump  (kind, role, under application)
  131389  shaft pump  (kind, physical-object, under pump)
  131399  sump pump  (kind, role, under application)

Model of pump (130206):
  nature:      kind
  category:    physical-object
  definition:  is a rotating equipment item that is a driven piece of equipment in which energy is either constantly or periodically added to an amount of pumped liquid in order to increase the pressure required for the process in which the pump is in operation
  supertypes:  rotating equipment item
  subtypes:    146
  individuals: 0
```

## What it shows

- `new PortalClient({ baseUrl, apiToken })` makes a client that acts as
  that token. Each call's first argument is a per-call token; `undefined`
  sends the client's own. In a server that acts for several people, read
  the note on `apiToken` in the SDK's README before storing a token in a
  shared client.
- `client.search(undefined, query, { limit })` answers `{ hits, retrieval }`.
  Each hit has its `uid`, `name`, `nature` (kind or individual),
  `category` and `parents`. A refused search throws `PortalRequestError`.
- `client.getModel(uid, undefined)` answers `{ success, data }`, with the
  model in `data.model`: what the thing is, its definitions, supertypes or
  kinds, and more, depending on what it is.
- Every UID is text (`"730044"`, or `"#34E-1"` for the number 3.4). Pass
  UIDs on as they come; never turn one into a number.

`RelicaBackendSDK`, the rest of the backend package, works with a
person's login token, not an API token: see the SDK's README.
