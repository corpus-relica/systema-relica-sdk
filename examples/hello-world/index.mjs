// Search a Relica instance by name and meaning, then read the first hit's
// model. Needs Node 18 or later and an API token (see README.md).
//
//   RELICA_API_TOKEN=srt_… node index.mjs "physical object"

import { PortalClient } from '@corpus-relica/sdk-backend';

const baseUrl = process.env.RELICA_BASE_URL ?? 'http://localhost:8204';
const apiToken = process.env.RELICA_API_TOKEN;
const query = process.argv[2] ?? 'physical object';

if (!apiToken) {
  console.error('Set RELICA_API_TOKEN to an API token (srt_…) made on Settings in Relica.');
  process.exit(1);
}

const client = new PortalClient({ baseUrl, apiToken });

const health = await client.checkHealth();
if (!health.success) {
  console.error(`No Relica answering at ${baseUrl}: ${health.error}`);
  process.exit(1);
}

// The first argument is a per-call token; undefined sends the client's own.
let hits;
try {
  ({ hits } = await client.search(undefined, query, { limit: 5 }));
} catch (error) {
  const hint = error.statusCode === 401 ? ' (is RELICA_API_TOKEN a token of this Relica?)' : '';
  console.error(`${error.message}${hint}`);
  process.exit(1);
}
if (hits.length === 0) {
  console.log(`Nothing found for "${query}".`);
  process.exit(0);
}

console.log(`Search "${query}":`);
for (const hit of hits) {
  const kind = hit.parents[0]?.name;
  console.log(`  ${hit.uid}  ${hit.name}  (${hit.nature}, ${hit.category}${kind ? `, under ${kind}` : ''})`);
}

// UIDs are text: pass them on as they come.
const first = hits[0];
const response = await client.getModel(first.uid, undefined);
if (!response.success || !response.data?.model) {
  console.error(`Couldn't read the model of ${first.uid}: ${response.error ?? response.data?.error}`);
  process.exit(1);
}

const model = response.data.model;
const named = (refs) => (refs ?? []).map((ref) => ref.name).join(', ');

console.log(`\nModel of ${model.name} (${model.uid}):`);
console.log(`  nature:      ${model.nature}`);
console.log(`  category:    ${model.category}`);
if (model.definitions?.length) console.log(`  definition:  ${model.definitions[0]}`);
if (model.supertypes?.length) console.log(`  supertypes:  ${named(model.supertypes)}`);
if (model.classifiers?.length) console.log(`  classified:  ${named(model.classifiers)}`);
if (model.subtypes_total != null) console.log(`  subtypes:    ${model.subtypes_total}`);
if (model.individuals_total != null) console.log(`  individuals: ${model.individuals_total}`);
