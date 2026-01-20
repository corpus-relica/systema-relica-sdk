# Repository Guidelines

## Project Structure & Module Organization
- `packages/protocol`: shared types, enums, and interfaces for the SDK.
- `packages/backend`: backend SDK (producer) with domain operations and Portal integration.
- `packages/frontend`: frontend SDK (consumer) with entity models.
- `docs/`: architecture, migration notes, and status docs.
- `examples/`: sample usage.
- `dist/`: `.tgz` artifacts from `yarn pack:all`.

## Build, Test, and Development Commands
- `yarn install`: install dependencies (Yarn only; avoid `npm install`).
- `yarn build:all`: build protocol → backend → frontend.
- `yarn build:protocol|backend|frontend`: build a single package.
- `yarn clean`: remove package build output and tarballs.
- `yarn test`: run Jest suites across workspaces.
- `yarn test:watch`: run tests in watch mode.
- `yarn pack:all`: create tarballs in `dist/`.
- `yarn local-registry`: start Verdaccio via `.verdaccio/config.yaml`.
- `./scripts/bump-version.sh`: bump all package versions via SemVer triple.
- `yarn publish:local`: publish to the local Verdaccio registry.

## Coding Style & Naming Conventions
- TypeScript, strict mode, ES2020 target, CommonJS (`tsconfig.json`).
- Indentation: 2 spaces; keep formatting consistent with surrounding files.
- Naming: `camelCase` for variables/functions, `PascalCase` for types/classes, `UPPER_SNAKE_CASE` for constants.
- No repo-wide formatter config is present; avoid reformatting unrelated lines.

## Testing Guidelines
- Framework: Jest with `ts-jest` in each package.
- Tests live under `packages/*/src/**/__tests__` and use `*.test.ts` naming.
- Run a single package: `yarn workspace @corpus-relica/sdk-backend test`.
- Coverage: `yarn test:coverage`.
- TDD is the default: write the test first for behavior changes, then implement.

## Commit & Pull Request Guidelines
- Commit style matches Conventional Commits, often prefixed with emojis.
  - Example: `✨ feat(backend): add containment operations`.
- Do not add tool attribution or co-author trailers in commits.
- Keep three package versions aligned when releasing.
- PRs should include: clear description, linked issue, tests run, and any doc updates.

## Release & Configuration Notes
- Publishing steps are documented in `COMMANDS.md` and `PUBLISHING.md`.
- GitHub Packages requires a token in `~/.npmrc` or project `.npmrc`.
- Keep protocol, backend, and frontend on the same version to avoid nested mismatches.

## Pull Specs & Architecture References
- Pull specs use `_field` for intrinsic fields and `_via` for relations; add `_array: true` for one-to-many and `_reverse: true` to traverse backwards.
  - Example: `{ name: { _field: 'lh_object_name' }, vehicles: { _via: 1726, _reverse: true, _array: true, name: { _field: 'lh_object_name' } } }`
- Architectural details live in `docs/ARCHITECTURE.md` and `docs/SEMANTIC_API.md`; see `docs/SEMANTIC_API_EPIC.md` for active domain work.
