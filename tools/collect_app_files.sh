#!/usr/bin/env bash
# Copies the files the app loads (CONTRIBUTING.md §7, App files) into OUTPUT_DIR for a deploy.
# Used by .github/workflows/deploy-production.yml and deploy-staging.yml, so the list lives in one place.
# deploy-staging.yml's APP_FILES pattern names the same files (which pushes and commits change the app): keep both in step.
# --release: refuse a draft version (X.Y.Z) or a leftover pull request number (data-pr).
# Never publishes docs, tools, per-month samples or a PDF.
set -euo pipefail
out="${1:?usage: collect_app_files.sh OUTPUT_DIR [--release]}"

if [ "${2:-}" = "--release" ]; then
  version=$(sed -n 's/.*<html[^>]*data-version="\([^"]*\)".*/\1/p' index.html)
  echo "index.html version: $version"
  if [ -z "$version" ] || [ "$version" = "X.Y.Z" ]; then
    echo "::error::index.html has no version or still has the X.Y.Z placeholder; nothing is published."
    exit 1
  fi
  if grep -q '<html[^>]*data-pr="[^"]' index.html; then
    echo "::error::index.html still has a pull request number (data-pr); nothing is published."
    exit 1
  fi
fi

mkdir -p "$out/samples"
cp index.html "$out/"
cp -R js fonts reference fuel-prices "$out/"
# The icon files (#227) and LICENSE (#293) came after many open branches were made, and staging builds those branches with
# this script (#232): copy them when they're there. A release must have them. LICENSE is served as LICENSE.txt, so browsers
# show it rather than download it.
for f in favicon.ico icons LICENSE; do
  if [ -e "$f" ]; then
    if [ "$f" = LICENSE ]; then cp LICENSE "$out/LICENSE.txt"; else cp -R "$f" "$out/"; fi
  elif [ "${2:-}" = "--release" ]; then
    echo "::error::$f is missing; nothing is published."
    exit 1
  fi
done
cp samples/bills.json "$out/samples/"
find "$out" -name .gitkeep -delete
if find "$out" -iname '*.pdf' | grep -q .; then
  echo "::error::A PDF would be published; nothing is published."
  exit 1
fi
find "$out" -type f | sort
