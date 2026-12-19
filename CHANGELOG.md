# Changelog

All notable changes to this project are listed here. This project follows [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-19

First public release.

### Added

- `claude-oss-check <username>` command that checks all five Claude for Open Source eligibility routes.
- Package discovery from `package.json`, `pyproject.toml` and `Cargo.toml`.
- Download counts from npm, PyPI and crates.io.
- Dependent-package counts from deps.dev, with a fallback for releases that are not indexed yet.
- Merged pull request count outside the user's own repositories, using GitHub search.
- External contributor count per repository, with bot and owner filtering.
- General requirement checks: account age, recent public activity, OSI license.
- Markdown proof sheet output with `--markdown <file>` and JSON output with `--json`.
- Optional `--criticality <score>` check for the OpenSSF criticality route.
- Zero runtime dependencies. Node.js 20 or newer.
