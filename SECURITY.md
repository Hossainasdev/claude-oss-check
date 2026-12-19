# Security policy

## Supported versions

Only the latest published version of `claude-oss-check` receives fixes.

## Reporting a problem

Do not open a public issue for security problems. Use GitHub private vulnerability reporting:

https://github.com/Hossainasdev/claude-oss-check/security/advisories/new

Include the version, the steps to reproduce and the impact. You will get a reply within 7 days.

## Notes on tokens

The tool reads a GitHub token from `--token`, `GITHUB_TOKEN` or `GH_TOKEN`. It sends that token only to `api.github.com`. It does not write tokens to disk and does not print them. Reports and proof sheets do not contain the token.

If you paste a token into a shell history or a CI log, revoke it in GitHub settings.
