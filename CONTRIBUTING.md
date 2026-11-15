# Contributing to ALL

Start with a reproducible problem or a small improvement to the daily workflow. For changes to host integration, verification, approval or storage, open an issue describing the intended behaviour before a large implementation.

## Build and check

Use Node.js 24.13 or later and Git:

```sh
npm ci --ignore-scripts
npm run verify
```

See [building and testing](docs/building.md) for the distinction between software tests, replay evaluations and live host experiments.

## Keep the boundaries intact

Preserve explicit authorisation for verification and separate approval of exact verified contents. A coding agent must never provide those decisions on a user's behalf. Keep private state outside tracked files, preserve unrelated settings and uncommitted work, and fail open when a host payload is unsupported.

Use bounded fixtures for behavioural tests. Do not use real account history, credentials or complete private transcripts. Changes affecting normal-check integration should demonstrate both detection of the broken state and success on the corrected state. A newly created test file alone is insufficient evidence of enforcement.

## Pull requests

Describe the concrete problem, the resulting behaviour and the checks you ran. State any host/version limitations. Keep software tests, synthetic replays and actual native-host observations separate in your claims.

Do not run credentialed host experiments as ordinary tests or grant workspace/hook trust through scripts. Use disposable repositories for live trials, with explicit user permission at consequential boundaries.

## Bug reports

Include the ALL, Node, Git and host versions; the command or minimal prompt that triggered the problem; expected behaviour; and a small reproduction if possible. Redact paths, identifiers and private project content before attaching logs. Follow [SECURITY.md](SECURITY.md) for vulnerabilities.

Contributions are licensed under the repository's [MIT license](LICENSE). Preserve upstream notices when adapting third-party work.
