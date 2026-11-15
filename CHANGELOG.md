# Changelog

## 0.2.0-rc.1 — 2026-11-16

First tagged GitHub prerelease. Includes a downloadable npm tarball, SHA-256 checksum and [release notes](docs/releases/v0.2.0-rc.1.md). CLI and package versions match the prerelease tag.

### Daily workflow

- Interactive batched review with separate verification authorisation and exact-content approval/application decisions.
- Reviewed small edits to existing files, including constrained verification integration changes, with exact original hashes and conflict detection.
- Separate safeguard stages for verified, applied, integrated and observed checks; drift invalidates current integration claims.
- Broader deterministic correction signals and relevance-aware delivery across tasks within a session.
- A unique `bstack-all` executable and optional independent `bstack` namespace dispatcher.
- An optional experimental macOS execution provider, with outside reads explicitly allowed.

### Verification

The recorded release-candidate evidence includes 65 passing software tests, fourteen deterministic replay scenarios, installation/upgrade/uninstall checks and an independent review. A complete controlled Claude CLI trial generated and verified a real boundary test, applied it after separate user approval, and detected a later deliberately introduced recurrence.

Trusted Codex dispatch and the official VS Code integrations remain blocked on host/UI trust verification. Correction detection has known misses; long-term productivity and recurrence reduction have not been measured. [Release report](docs/release-report.md)

## 0.1.0 — early release candidate

Established native hook adapters, local incident/evidence storage, bounded semantic handoff through an existing agent, immutable add-only proposals, explicit historical verification and approval, and reversible project integration. [Archived report](docs/0.1.0/release-report.md)
