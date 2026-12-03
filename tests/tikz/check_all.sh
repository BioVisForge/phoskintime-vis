#!/usr/bin/env bash
# Every TikZ export on the synthetic bundles: paper layout at every target (panels and comparison
# sections) with the layout and PDF checks, and the "as on screen" layout compiled as before.
# Needs the fixtures, dist-single/ (npm run build:single), Chromium and TeX Live.
set -euo pipefail
cd "$(dirname "$0")/../.."
out=tests/tikz/out
targets=single,double,a4-portrait,a4-landscape,slide
rm -rf "$out/paper" "$out/compare-paper" "$out/work" "$out/screen"
node tests/tikz/export_paper.mjs network "$out/paper" "$targets"
node tests/tikz/export_paper.mjs small-protwise "$out/paper" "$targets"
node tests/tikz/export_paper.mjs network-v11 "$out/paper" "$targets"
for t in ${targets//,/ }; do node tests/tikz/export_compare.mjs "$out/compare-paper/$t" tikz "$t"; done
cp "$out"/compare-paper/compare__*.zip "$out/paper/"
npx tsx tests/tikz/check_paper.mjs "$out/paper" "$out/work"
# as on screen: unchanged behaviour (pdfLaTeX only where the export says it fits)
node tests/tikz/export_all.mjs network "$out/screen" tikz
node tests/tikz/export_all.mjs small-protwise "$out/screen" tikz
node tests/tikz/export_all.mjs network-v11 "$out/screen" tikz
for z in "$out"/screen/*.zip; do bash tests/tikz/compile_all.sh "$z" "$out/screen/work-$(basename "$z" .zip)"; done
