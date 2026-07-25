#!/bin/sh
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
version=$(node -p "JSON.parse(require('fs').readFileSync('$project_dir/manifest.json','utf8')).version")
output_dir="$project_dir/dist"
output_file="$output_dir/yuyutsu-$version.zip"

mkdir -p "$output_dir"
rm -f "$output_file"

cd "$project_dir"
node --test
node scripts/check.mjs
zip -q -r "$output_file" \
  manifest.json \
  background.js \
  gmail-context.js \
  gmail-content.js \
  sidepanel.html \
  sidepanel.css \
  sidepanel.js \
  prompt-engine.js \
  storage.js \
  context-scope.js \
  icons/icon-16.png \
  icons/icon-32.png \
  icons/icon-48.png \
  icons/icon-128.png

printf 'Created %s\n' "$output_file"
