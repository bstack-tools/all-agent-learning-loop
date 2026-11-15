# Upgrading from 0.1.0

0.2 preserves the local companion architecture. Stop active agent sessions before upgrading. Keep a private backup of the state directory while all ALL processes are closed if rollback matters: schema 4 cannot be opened by 0.1. Schema 2/3 upgrades are transactional and preserve records; approved/verified proposal digests are not rewritten.

```sh
npm install --global /absolute/path/to/bstack-all-0.2.0.tgz
cd /path/to/enrolled/repository
bstack-all init --dry-run
bstack-all init
bstack-all doctor
```

Use the same `--data` override for all commands if you previously selected custom storage. Repeat init for each enrolled worktree and the same adapter set. Existing privacy/pause settings, unrelated hook groups, original configuration backups and user changes survive re-init. Changed skill copies with user edits are refused for inspection rather than overwritten. Host trust may need renewed review after changes; ALL never edits trust databases.

## Executable ownership

Inspection at the start of this release found no global `bstack` executable on PATH and no globally installed `@bstack/all`; unrelated global packages were left untouched. 0.1's npm manifest declared `bstack`, which could collide with future products. 0.2 owns only `bstack-all`.

An npm upgrade removes its own old `bstack` symlink. ALL does not overwrite an unrelated namespace executable. Use `bstack-all` directly, or opt into a standalone dispatcher:

```sh
bstack-all namespace inspect --bin-dir "$HOME/.local/bin"
bstack-all namespace install --bin-dir "$HOME/.local/bin"
```

Ensure this bin directory and the directory containing `bstack-all` are on PATH. The dispatcher invokes `bstack-<product>` with argv, without a shell or product registry. It has no ALL dependency after installation and can remain if ALL is removed. Another product can independently provide its own unique executable; no other product is implemented here.

If `inspect` reports an existing command or symlink, identify its owner first. Do not use npm `--force`, replace it blindly or install over it. Retain an already-owned shared namespace and use `bstack-all` unless its owner supports dispatching ALL. Remove our exact unmodified dispatcher only with `namespace remove --bin-dir ...`; product uninstall intentionally leaves shared namespace ownership alone.

## Data and proposal compatibility

Schema 3 adds per-safeguard deliveries and enforcement receipts. Schema 4 adds bounded retrieval metadata so unrelated prompts don't load full historical file bodies. Migration builds metadata once; run init before restarting hooks to keep the ordinary capture path fast. 0.1 applied safeguards remain **applied** unless there is evidence their normal verification command detects the failure and passes the correction. Existing files are not automatically relabelled integrated.

Old add-only proposals remain valid. New existing-file edits pair `originalContent`, `expectedOriginalHash` and a purpose. Draft revisions never inherit verification/approval. Executable-file modes are preserved. The normal command's package declaration/hash is captured in integration receipts and checked for drift.

## Rollback and removal

After a schema upgrade, use the private pre-upgrade backup with 0.1 for rollback rather than pointing old code at schema 4. Copying back a database while active processes have it open is unsafe. Repository safeguards survive uninstall and do not require restoring ALL's database.

```sh
bstack-all uninstall
npm uninstall --global @bstack/all
```

Uninstall every enrolled worktree before removing the package. To delete local repository history across all its enrolled worktrees, use `privacy --delete --confirm` before uninstall, with sessions stopped. This is logical deletion, not forensic erasure of backups/WAL/free pages.
