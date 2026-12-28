#!/bin/bash
set -euo pipefail
# One job owns all paper books. All writes require the exact prior blob.
gh api "repos/$GITHUB_REPOSITORY/contents/ledger.json?ref=fvg-forward-ledger" > "$RUNNER_TEMP/prior.json"
sha=$(jq -er .sha "$RUNNER_TEMP/prior.json")
jq -er .content "$RUNNER_TEMP/prior.json" | base64 --decode > ledger.json
test -s ledger.json
last=0
step=0
start=$SECONDS
duration=0
if [[ "$EVENT" == schedule || "$EVENT" == push ]]; then duration=18000; fi
if [[ "$EVENT" == workflow_dispatch && "${EXTENDED:-false}" == true ]]; then duration=18000; fi
while true; do
  rm -f activity.flag
  args=()
  if (( step == 0 )); then args+=(--initial); fi
  env -u GH_TOKEN python3 -u observe.py "${args[@]}"
  step=$((step+1))
  final=false
  if (( (duration==0 && step>=2) || (duration>0 && SECONDS-start>=duration) )); then final=true; fi
  if [[ -f activity.flag || "$final" == true ]] || (( step==1 || SECONDS-last>=120 )); then
    sha=$(jq -n --arg sha "$sha" --rawfile data ledger.json '{branch:"fvg-forward-ledger",message:"FVG forward paper checkpoint",sha:$sha,content:($data|@base64)}' |
      gh api -X PUT "repos/$GITHUB_REPOSITORY/contents/ledger.json" --input - --jq .content.sha)
    test "${#sha}" -eq 40
    last=$SECONDS
  fi
  if [[ "$final" == true ]]; then break; fi
  if (( duration==0 )) || jq -e 'any(.markets[]; .book.position != null or .lagged.position != null or any(.signals[]; .live=="pending" or .lagged=="pending"))' ledger.json >/dev/null; then
    sleep 15
  else
    sleep 60
  fi
done
jq -r '.markets|to_entries[]|"- \(.key) • \(.value.quality) • \(.value.status) • \(.value.counts.signals) signals to date"' ledger.json >> "$GITHUB_STEP_SUMMARY"
jq -e '.asof as $t | any(.markets[]; (.last_ok // 0) >= ($t - 2400) or (.received // 0) >= ($t - 120))' ledger.json >/dev/null
