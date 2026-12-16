# @corpus-relica/sdk-backend

The Node half of the [Systema Relica SDK](https://github.com/corpus-relica/systema-relica-sdk):
talk to a [Relica](https://github.com/corpus-relica/systema-relica)
instance from scripts, tools and servers.

```bash
npm install @corpus-relica/sdk-backend
```

- **`PortalClient`**: one call per Portal route (search, models, methods,
  scripts, collections, facts). Created with an API token (`srt_…`, made
  on Relica's Settings page), it acts as that token.
- **`RelicaBackendSDK`**: for a server acting for signed-in people. It
  works with a person's login JWT, one scoped SDK per request
  (`sdk.withToken(jwt)`), and gives domain operations and commands that
  the browser package, `@corpus-relica/sdk-frontend`, calls through your
  backend.

```typescript
import { PortalClient } from '@corpus-relica/sdk-backend';

const client = new PortalClient({ baseUrl: 'http://localhost:8204', apiToken: 'srt_…' });
const { hits } = await client.search(undefined, 'pump');
const { data } = await client.getModel(hits[0].uid, undefined);
```

Every UID is text (`"730044"`, or `"#34E-1"` for the number 3.4). The
SDK's README covers the rest: installing Relica, a server with signed-in
people, and what the frontend package needs from your backend. Every
operation of `RelicaBackendSDK`, area by area, is in
[docs/SEMANTIC_API.md](https://github.com/corpus-relica/systema-relica-sdk/blob/main/docs/SEMANTIC_API.md).

Licensed under the Apache License 2.0.
