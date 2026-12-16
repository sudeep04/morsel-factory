#!/usr/bin/env bash
# publish-evidence.sh <folder> <file>...
#
# Uploads the agent's screenshots, /tmp/evidence/*.png, to the
# `factory-evidence` side branch under <folder>/<run id>/, then swaps every
# /tmp/evidence/<name> in the given files for the screenshot's URL. Pull
# requests and Jira comments can then show them without adding images to the
# code change.
#
# Needs GH_TOKEN (FACTORY_PAT), GITHUB_REPOSITORY and GITHUB_RUN_ID.
set -euo pipefail

folder=$1
shift
repo=$GITHUB_REPOSITORY

shopt -s nullglob
pngs=(/tmp/evidence/*.png)
if [ ${#pngs[@]} -eq 0 ]; then
  echo "No screenshots to publish."
  exit 0
fi

if ! gh api "repos/$repo/branches/factory-evidence" > /dev/null 2>&1; then
  default=$(gh api "repos/$repo" --jq .default_branch)
  sha=$(gh api "repos/$repo/git/ref/heads/$default" --jq .object.sha)
  gh api "repos/$repo/git/refs" -f ref=refs/heads/factory-evidence -f sha="$sha" > /dev/null
fi

for png in "${pngs[@]}"; do
  name=$(basename "$png")
  # The agent chose the name. Anything odd in it is skipped, not escaped.
  if [[ ! "$name" =~ ^[A-Za-z0-9._-]+$ ]]; then
    echo "::warning::Skipping a screenshot with an unexpected name: $name"
    continue
  fi
  dest="$folder/$GITHUB_RUN_ID/$name"
  base64 -w0 "$png" > /tmp/png.b64
  # Two runs can write to the branch at once; the loser retries.
  for attempt in 1 2 3; do
    if gh api -X PUT "repos/$repo/contents/$dest" \
      -f message="Evidence: $folder, run $GITHUB_RUN_ID" \
      -f branch=factory-evidence \
      -F content=@/tmp/png.b64 > /dev/null; then
      break
    fi
    [ "$attempt" -lt 3 ] || exit 1
    sleep $((attempt * 3))
  done
  url="https://raw.githubusercontent.com/$repo/factory-evidence/$dest"
  for file in "$@"; do
    [ -f "$file" ] && sed -i "s#/tmp/evidence/$name#$url#g" "$file"
  done
  echo "Published $name"
done
