# Releasing ALL

ALL is released like [ContextLens](https://github.com/bstack-tools/ContextLens): one build, tested and then published unchanged on GitHub, with a Homebrew formula that installs that file. Nothing goes to the npm registry.

A push never publishes anything. You need `gh`, signed in.

1. **Get `main` ready.** Set the version in `package.json`, add its section to `CHANGELOG.md` and its notes in `docs/releases/`. Merge, and wait for the checks.
2. **Prepare.** This runs every test, builds the package, and installs it through Homebrew on a clean Mac. It publishes nothing.

   ```sh
   gh workflow run release.yml -f operation=prepare -f version=1.1.0
   gh run list --workflow release.yml
   ```

3. **Publish** the files from that run, using its number. They go to a draft first, are downloaded again and compared, and only then made public. It stops if `main` has moved or the version exists.

   ```sh
   gh workflow run release.yml -f operation=publish -f version=1.1.0 -f prepare_run_id=NUMBER -f confirmation="PUBLISH 1.1.0"
   ```

4. **Update Homebrew.** From `main`, write the formula into a checkout of the tap, then open a pull request there.

   ```sh
   gh repo clone Brendan-Lim/homebrew-tap ../homebrew-tap
   node scripts/release.mjs formula ../homebrew-tap
   ```

5. **Check it as a user would:** `brew install Brendan-Lim/tap/bstack-all`, then `bstack-all --version`.

Each release carries `SHA256SUMS` and `provenance.json`, which names the commit and the run that built it. Published files are never replaced. If something is wrong, release a new version.
