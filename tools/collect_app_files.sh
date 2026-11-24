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
cp index.html favicon.ico "$out/"
cp -R js fonts icons reference fuel-prices "$out/"
cp samples/bills.json "$out/samples/"
find "$out" -name .gitkeep -delete
if find "$out" -iname '*.pdf' | grep -q .; then
  echo "::error::A PDF would be published; nothing is published."
  exit 1
fi
find "$out" -type f | sort
