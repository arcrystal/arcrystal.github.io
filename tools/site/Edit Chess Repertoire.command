#!/bin/zsh
# Double-click from Finder to start the local opening editor.
cd "${0:A:h}/../.." || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
exec node tools/site/repertoire.mjs --open
