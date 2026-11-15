# Security policy

ALL 0.2 is a release candidate. Its execution and approval boundaries are documented in [privacy-security.md](docs/privacy-security.md); it is not an audited sandbox.

## Reporting a vulnerability

Please do not put credentials, private transcripts, sensitive source code or exploit details in a public issue. Use GitHub's private vulnerability reporting from this repository's Security tab if that option is enabled. Otherwise, open an issue titled **Private security contact requested** without sensitive details so a maintainer can arrange a private channel.

Describe the affected version, the required access and a minimal disposable reproduction. We do not currently promise a response-time SLA or operate a bug bounty.

## Relevant boundaries

Default verification executes repository code with the user's OS permissions. Git snapshots are file isolation, not a security sandbox. The optional experimental macOS provider allows outside reads. Same-account CLI automation cannot be cryptographically distinguished from a human authorisation.

Host hooks, model output and captured content are untrusted inputs. No host trust or authentication bypass is supported. A vulnerability in an upstream coding-agent host should also be reported through that project's security process.

## Versions

Security fixes are developed against the current 0.2 candidate. The archived 0.1 evidence is retained for regression history; it does not imply a separate maintained release line.
