# Contributing to Systema Relica SDK

Thanks for your interest. Systema Relica SDK is part of [Systema Relica](https://github.com/corpus-relica/systema-relica); the project is early and largely built by one person, so outside eyes are genuinely valuable, including "I don't get it."

## Issues and discussion

Open a [GitHub issue](https://github.com/corpus-relica/systema-relica-sdk/issues) for bugs, questions, confusing docs, or ideas. For anything larger than a small fix, open an issue before writing code.

Until the public release (2026-12-16) the SDK used a private issue tracker.
Issue and pull request numbers in commits from before that date, and in the
code, docs and CHANGELOG entries that describe work from before it, refer to
that tracker, not to this repository's issues. `systema-relica#N` refers to
the platform's private tracker, which it used until 2026-12-07; newer
references name `systema-relica-public#N`. `git blame` shows when a line was
written.

## Pull requests and the CLA

Systema Relica SDK is licensed under the [Apache License 2.0](LICENSE). To keep licensing consistent across the Systema Relica projects, **pull requests require a signed Contributor License Agreement** with Ad Specmentis Foundation. You keep the copyright to your work.

The CLA process is being set up. Until it is in place, pull requests can be opened and discussed but won't be merged. If you'd like to contribute, open an issue or email xtof@relica.io.

## Ground rules

- Run the build and tests before opening a PR.
- Read [docs/design-notes.md](docs/design-notes.md): the rules for changing the SDK that the code doesn't make obvious (UIDs are text, new methods go on the backend first, what to change together).
- Never commit secrets or tokens, including in docs and examples.
