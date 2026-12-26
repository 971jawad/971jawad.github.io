#!/bin/bash
set -euo pipefail
# Read the prior ledger on every iteration. Never bootstrap a missing state.
for ((i=1; i<=PASSES; i++)); do
  if [ "$i" -gt 1 ]; then sleep 300; fi
  gh api "repos/$GITHUB_REPOSITORY/contents/ledger.json?ref=fvg-forward-ledger" > "$RUNNER_TEMP/prior.json"
  jq -er .content "$RUNNER_TEMP/prior.json" | base64 --decode > ledger.json
  test -s ledger.json
  env -u GH_TOKEN python3 -u trader.py
  jq -r '.markets|to_entries[]|"- \(.key) • \(.value.status) • \(.value.counts.signals) signals to date"' ledger.json >> "$GITHUB_STEP_SUMMARY"
  jq -n --arg sha "$(jq -er .sha "$RUNNER_TEMP/prior.json")" --rawfile data ledger.json '{branch:"fvg-forward-ledger",message:"FVG forward paper checkpoint",sha:$sha,content:($data|@base64)}' |
    gh api -X PUT "repos/$GITHUB_REPOSITORY/contents/ledger.json" --input - --jq .commit.sha
  jq -e '.asof as $t | any(.markets[]; (.last_ok // 0) >= ($t - 120))' ledger.json >/dev/null
done
