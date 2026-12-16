# @corpus-relica/sdk-frontend

The browser half of the [Systema Relica SDK](https://github.com/corpus-relica/systema-relica-sdk):
entities with methods for their category (a physical object can `addPart`,
`connect`, `putIn` …), optimistic updates, and live changes over socket.io.

```bash
npm install @corpus-relica/sdk-frontend
```

It doesn't talk to Relica itself: it talks to **your app's backend**,
which serves it with `@corpus-relica/sdk-backend`. The routes and socket
events that backend provides are listed in the SDK's
[docs/APP_BACKEND.md](https://github.com/corpus-relica/systema-relica-sdk/blob/main/docs/APP_BACKEND.md).

```typescript
import { RelicaFrontendSDK } from '@corpus-relica/sdk-frontend';

const sdk = new RelicaFrontendSDK('https://your-app.example/api', { token: loginJwt });
const pump = await sdk.get('130206');
```

`token` is the person's login JWT from Relica, not an API token: the SDK
reads its scope claims. The package is an ES module for bundlers, and it
has no React provider or hooks of its own. Every UID is text.

Licensed under the Apache License 2.0.
