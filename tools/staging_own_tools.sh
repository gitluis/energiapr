#!/usr/bin/env bash
# A pull request that changes the staging tools (#250) is shown with its own: deploy-staging.yml builds the whole site with
# master's tools/make_staging_site.py first, then runs this for each such pull request (tools/staging_prs.py marks it
# "tools"). It builds a site with the pull request's own make_staging_site.py (and so its own staging_edit.js, which that
# script inlines), from the same inputs, and puts its pr-<N> folder in place of master's. Every other pull request, the
# start page and Live keep master's tools. If its own tools fail, or make no pr-<N> folder, master's folder stays and this
# says so; it never fails the deploy.
#   bash tools/staging_own_tools.sh SITE N SRC BUILDS LIVE LIVE_SHA LIVE_MESSAGE < prs.json
# SRC is a checkout of the pull request's latest commit. Its script runs without the GitHub token: it needs none.
set -u
site=$1 n=$2 src=$3 builds=$4 live=$5 live_sha=$6 live_msg=$7
script="$src/tools/make_staging_site.py"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/prs.json"
if [ -f "$script" ] && env -u GH_TOKEN -u GITHUB_TOKEN python3 "$script" "$tmp/site" --builds "$builds" --live "$live" \
     --live-sha "$live_sha" --live-message "$live_msg" < "$tmp/prs.json" > "$tmp/log" 2>&1 \
   && [ -d "$tmp/site/pr-$n" ]; then
  rm -rf "$site/pr-$n"
  cp -R "$tmp/site/pr-$n" "$site/pr-$n"
  echo "#$n: shown with its own staging tools"
else
  echo "#$n: its own staging tools didn't build, so it keeps master's:"
  sed 's/^/  /' "$tmp/log" 2>/dev/null | tail -n 20
fi
exit 0
