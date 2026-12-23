#!/bin/sh
# Downloads EPUBCheck once into .tools (needs Java), then checks every generated test EPUB.
set -eu
cd "$(dirname "$0")/.."
version=5.4.0
sha256=33350c61038e71dfb3d45a76aed04bf5481e6d5500cb780f6e98db8bbd15a28c
jar=".tools/epubcheck-$version/epubcheck.jar"
if [ ! -f "$jar" ]; then
  mkdir -p .tools
  zip=".tools/epubcheck-$version.zip"
  curl -fsSL -o "$zip" "https://github.com/w3c/epubcheck/releases/download/v$version/epubcheck-$version.zip"
  echo "$sha256  $zip" | shasum -a 256 -c -
  unzip -q "$zip" -d .tools
  rm "$zip"
fi
EPUBCHECK_JAR="$jar" npx vitest run tests/epubcheck.test.ts
