#!/usr/bin/env bash
# Installs the prepared package through Homebrew, tests it and removes it.
# Only for throwaway CI machines, because it changes the Homebrew it runs in.
set -euo pipefail
test "${CI:-}" = true || { echo "This only runs in CI."; exit 1; }
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
brew tap-new --no-git local/trial
tap="$(brew --repository local/trial)"
node scripts/release.mjs formula "$tap" "$1"
brew trust local/trial 2>/dev/null || true
brew style local/trial/bstack-all
brew install --formula local/trial/bstack-all
brew test local/trial/bstack-all
# Hooks must point at the link that survives an upgrade, not at this version's folder.
project="$(mktemp -d)" && git init -q "$project"
mkdir -p "$project/bin" && printf '#!/bin/sh\necho 2.1.353\n' > "$project/bin/claude" && chmod +x "$project/bin/claude"
PATH="$project/bin:$PATH" "$(brew --prefix)/bin/bstack-all" init --agents claude-code --repo "$project" --data "$(mktemp -d)/data"
hooks="$project/.claude/settings.local.json"
grep -q "/opt/bstack-all/" "$hooks" && grep -q "/opt/node/bin/node" "$hooks" && ! grep -q "/Cellar/" "$hooks"
brew uninstall local/trial/bstack-all
echo "Homebrew install, test, hooks and uninstall all work."
