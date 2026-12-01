# TikZ / PGFPlots paper export (design)

Status: approved 2026-11-30. Builds on [decision 0003](../decisions/0003-tikz-export.md).

## Goals and limits

- Figures that are readable in a paper without hand editing: a layout computed per plot from its
  content and the chosen target, with every default overridable.
- Nothing existing changes. The "as on screen" TikZ layout (decision 0003) stays the default and
  keeps its output; PNG, PDF, SVG and CSV are untouched.
- Code is generated from the figure spec (marks, data, scales), never from the rendered SVG.
- No new runtime dependency. TeX Live is used in CI only.

## Approaches considered

1. **A layout step over the existing emitter (chosen).** The emitter already turns every mark into
   PGFPlots. A new, pure layout module decides sizes, ticks, legend and colour bar.
2. One hand-written exporter per panel: duplicates the plotting logic of 36 panels and drifts from
   what is on screen.
3. SVG → TikZ conversion: ruled out (decision 0003, and the requirement).

## Pieces

| File | Role |
|---|---|
| `src/lib/tikz/metrics.ts` | text widths from the PKV Sans advance widths |
| `src/lib/tikz/paper/settings.ts` | targets, settings, per-panel presets, the saved comment block |
| `src/lib/tikz/paper/labels.ts` | math symbols, parameters, units, wrapping, abbreviation |
| `src/lib/tikz/paper/model.ts` | what a figure contains (cells, scales, legend, colour bar) |
| `src/lib/tikz/paper/layout.ts` | pure layout: positions and a box for every text; overlap check |
| `src/lib/tikz/paper/emit.ts` | PGFPlots from the layout; data layers reuse `tikz/emit.ts` |
| `src/lib/tikz/paper/preview.ts` | SVG preview drawn from the same layout |

## Layout rules

- Targets: single column 85 mm, double column 178 mm, A4 portrait 160 × 247 mm, A4 landscape
  247 × 160 mm, slide 160 × 90 mm (16:9), custom.
- Base size b ∈ {8, 9, 10, 11} pt: title b + 1, axis labels b, ticks and legend b − 1; never below
  6 pt, and title ≥ label ≥ ticks.
- Orientation (figure shape) follows content: many columns, facets or a long time axis →
  landscape; many rows → portrait. Overridable.
- All text is placed by the layout, so overlaps can be computed before TeX runs. Tick labels:
  fewer numeric ticks; categorical labels rotate, then abbreviate (full names in the caption note),
  then thin to every k-th (stated).
- One shared legend (our own TikZ matrix) above, below, right of or inside the axes. Facets and
  multi-plot panels become one `groupplot` with equal cells and aligned axes.
- Colour maps: viridis, cividis, greys, and a diverging map whose lightness rises steadily (blue →
  grey → yellow), so it survives greyscale printing and colour-vision deficiency. Series also get
  distinct dash patterns and mark shapes.
- pdfLaTeX's fixed memory: above 5,000 points a figure's largest layers become 600 dpi images
  (stated in the file), so paper exports always compile with pdfLaTeX and LuaLaTeX.

The live preview is drawn by the browser from the computed layout. It is not a TeX rendering:
fonts and mark shapes differ slightly. A TeX engine in the browser would be a large new dependency.

## Checks

Unit tests cover the layout rules. `tests/tikz/check_paper.mjs` (CI) exports every panel of the
synthetic bundles at every target, checks the layout boxes for overlaps, compiles with pdflatex and
lualatex, and reads the PDF for the smallest font size and for data points at their coordinates.

## Sources studied

No code or figure source was copied from any of these, so `THIRD_PARTY.md` gains no entry.

| Source | Licence seen | What we take (ideas only) |
|---|---|---|
| walmes/Tikz, leg.ufpr.br/~walmes/Tikz | none stated | gallery of pgfplots statistics figures; nothing reusable without a licence |
| MartinThoma/LaTeX-examples (`tikz/`) | MIT | one standalone file per figure |
| PetarV-/TikZ | MIT | one folder per figure; mostly diagrams, little on data plots |
| alemelis/tikz_drawings | none found | nothing |
| tikz.net | not read (the site refused automated access) | nothing |
| opentikz/opentikz | MIT (code), CC0 (content) | self-contained, parameterised snippets with metadata |
| nschloe/tikzplotlib | MIT | plot-spec → pgfplots key mapping, `groupplot` for subplots, separate data tables |
| xinychen/awesome-latex-drawing | MIT | pgfplots styling of heatmaps and multi-panel data figures |
| xyz2tex/svg2tikz | GPL-2.0-or-later | comparison only: converts drawings, not axes or data (decision 0003) |
