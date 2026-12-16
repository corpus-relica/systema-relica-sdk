# Repository Guidelines

## Project Structure & Module Organization
- `packages/protocol`: shared types, enums, and interfaces for the SDK.
- `packages/backend`: backend SDK (producer) with domain operations and Portal integration.
- `packages/frontend`: frontend SDK (consumer) with entity models.
- `docs/`: architecture, design notes, the app backend the frontend SDK needs, and releasing.
- `examples/`: sample usage (`hello-world`: search and read a model with `PortalClient`).
- `dist/`: `.tgz` artifacts from `yarn pack:all`.

## Build, Test, and Development Commands
- `yarn install`: install dependencies (Yarn only; avoid `npm install`).
- `yarn build:all`: build protocol → backend → frontend.
- `yarn build:protocol|backend|frontend`: build a single package.
- `yarn clean`: remove package build output and tarballs.
- `yarn test`: run Jest suites across workspaces.
- `yarn test:watch`: run tests in watch mode.
- `yarn pack:all`: create tarballs in `dist/`.
- `./scripts/bump-version.sh`: bump all package versions via SemVer triple.
- `yarn publish:local` / `yarn publish:npm`: publish (maintainers only; see `docs/RELEASING.md`).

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
- Releasing to npmjs, and the local Verdaccio loop, are in `docs/RELEASING.md`.
- Keep protocol, backend, and frontend on the same version to avoid nested mismatches.

## Pull Specs & Architecture References
- Pull specs use `_field` for intrinsic fields and `_via` for relations; add `_array: true` for one-to-many and `_reverse: true` to traverse backwards.
  - Example: `{ name: { _field: 'lh_object_name' }, vehicles: { _via: '1726', _reverse: true, _array: true, name: { _field: 'lh_object_name' } } }`
- How the packages fit is in README.md ("How the pieces fit"); every backend operation, with what it means, in `docs/SEMANTIC_API.md` (regenerate its tables with `yarn docs:api` after changing a method).
