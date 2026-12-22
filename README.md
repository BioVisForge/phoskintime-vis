<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/wordmark-dark.svg">
    <img alt="PhosKinTime-Vis by BioVisForge" src="assets/brand/wordmark-light.svg" width="520">
  </picture>
</p>

# PhosKinTime-Vis

**Documentation:** <https://biovisforge.github.io/phoskintime-vis/> (published by the `pages` workflow on release tags) · [Release notes](release-notes/) · [Changelog](CHANGELOG.md) ·
[Cite](CITATION.cff) · [Security](SECURITY.md)

Offline viewer and run-comparison tool for **PhosKinTime run bundles**, built with Svelte 5 and
[SveltePlot](https://svelteplot.dev). It opens a bundle (`<run>.pkt/` folder or `<run>.pkt.zip`),
checks it, redraws PhosKinTime's plots from the stored data, and **compares runs**: for example a
run before and after a scientific fix, with an exportable before/after report. A What-if view
for a future simulation engine sits behind a feature flag.

Companion to [bibymaths/phoskintime](https://github.com/bibymaths/phoskintime).

## Exports

Every panel's ⋯ menu exports **PNG** (true 600 dpi by default, 300 and 1200 selectable, with
pHYs and provenance text chunks), **PDF** (vector, real text, embedded font, provenance
metadata), **SVG** (size in mm), **CSV** (the plotted data, with a provenance and units header)
and **TikZ/PGFPlots** (a zip with a `tikzpicture`, a standalone document, full-precision data
files and a README). "Export options…" sets the journal size (85 / 114 / 174 mm or custom), the
base font size in pt, the dpi, and title, caption and footer. "Export all panels" (command
palette) writes one zip. Exports always use the light print theme and the bundled font. Text is
never scaled below the chosen size without confirmation: when labels do not fit, the dialog offers
shorter labels, fewer ticks, the next width preset or "scale anyway". See
`docs/decisions/0002-pdf-export.md` and `docs/decisions/0003-tikz-export.md`. TikZ can also lay a figure
out for a paper target (journal column, A4, slide): see the
[TikZ export guide](https://biovisforge.github.io/phoskintime-vis/guide/tikz/) and
`docs/design/TIKZ_EXPORT.md`.

## Navigation

Sections follow scientific questions: Overview, Fit quality, Dynamics, Parameters,
Uncertainty, Sensitivity, Steady state & network, and Compare when two bundles are open. The
protein / psite / layer bar drives every dependent panel and the URL, so a link such as
`index.html#/dynamics/nm-timeseries?protein=G007` reproduces the view. Ctrl/⌘ + K opens the
command palette. The light and dark themes and two densities are in the top bar.

## Integrity

A bundle is checked before it opens: every file's sha256 and size, every table's columns, dtypes
and nulls against the contract, every contract table present or declared missing, and the parameter
and state order hashes. A bundle that fails is refused; **Open unverified** keeps a red banner and
marks every export UNVERIFIED.

## Beyond PhosKinTime's own figures

Residual diagnostics, fit per state, data coverage, multistart agreement, the kinase → site
network, kinase contributions to each site's drive, and the run's provenance files. Several are
adapted from [kinopt-vis](https://github.com/BioVisForge/kinopt-vis) and
[tfopt-vis](https://github.com/BioVisForge/tfopt-vis): `docs/design/PORTING_FROM_SIBLINGS.md`.

## Pan and zoom

Every plot with dot marks pans and zooms: Ctrl/⌘ + wheel, the toolbar, pan mode, double-click
to reset, and the keyboard (+/−, arrow keys, 0) when the plot has focus. Facets zoom together by
default ("link facets"). Exports show the full data range unless "Export current view" is
chosen, and then the caption states the shown ranges. List and details: `docs/pan-zoom.md`.

## Performance

Measured on the `network` fixture (single file from `file://`; `docs/performance.md`). Large dot
layers are drawn by a fast canvas layer on screen; exports are unchanged. No WebAssembly: the
profile showed the time in SveltePlot's per-point mark pipeline, not in numeric kernels, and a
CPU rasteriser in WASM was slower than the browsers' Canvas2D (decision 0006).

| Target | Chromium | Firefox |
|---|---|---|
| Open → first panel ≤ 1.0 s / 1.5 s | 1,000 ms (met) | 1,230 ms (met) |
| GOF panel ≤ 0.5 s | **713 ms: not met** | **782 ms: not met** |
| Pan/zoom/brush frames on 100k+ marks ≤ 20 ms (p95) | GOF, raw lines ≤ 16.8 ms (met); residuals zoom **33 ms: not met** | **33–50 ms: not met** |

Not met: GOF's floor is ≈ 550 ms of SveltePlot laying out four plot frames and their axes (plus
≈ 140 ms decode wait in the measured scenario); Firefox frames during a gesture are SveltePlot
recomputing scales and axes (the data layers only redraw a transformed bitmap); plots with many
SVG lines (parameter parallel coordinates) are slower in both browsers. Follow-ups:
`docs/follow-ups.md`.

## Contract-only design

This repository depends **only on versioned contracts**, never on PhosKinTime's internals:

1. the **bundle schema** (manifest JSON Schema plus table definitions) in `contracts/phoskintime/<version>/`
2. the **engine API** (HTTP) in `contracts/pktengine/<version>/`, later

It never imports PhosKinTime code, never reads raw result folders, workbooks or pickles, and never
hard-codes biological meaning for parameter names. Labels, groups and units come from the
bundle manifest. When a label is missing, the raw name is shown (see KNOWN_ISSUES N8 upstream).

Layers: `src/lib/contracts` (schema validation + one **version adapter** per schema major) →
`src/lib/sources` (`DataSource`: folder, zip, engine) → `src/lib/model` (internal typed model) →
`src/lib/panels` (a **panel registry**: each panel declares the tables it needs, its minimum
schema version, its PhosKinTime parity reference and its plot patterns). Parquet decoding runs in
a worker (`src/lib/workers`).

## Supported bundle schema versions

| Schema | Status |
|---|---|
| 1.7 | PhosKinTime's published schema (0.7.2), vendored in `contracts/phoskintime/1.7/`; adds studies, removed parameter groups and latent TFs; a network stored by reference |
| 1.3–1.6 | PhosKinTime's published schemas (0.7.2), `contracts/phoskintime/1.3/` to `1.6/`; add models without data and value provenance (1.3), forms and state patterns (1.4), kinase activity and steady state per condition (1.5), initial state per layer (1.6) |
| 1.2 | PhosKinTime's published contract (0.7.1), vendored in `contracts/phoskintime/1.2/`; adds trajectory roles, conditions, the dense model line and source-data provenance |
| 1.1 | PhosKinTime's published contract (0.7.0), vendored in `contracts/phoskintime/1.1/`; adds identifiability |
| 1.0 | PhosKinTime's published contract, `contracts/phoskintime/1.0/` |
| 1.0 with workflow `protwise` | legacy: the frozen draft written here (`contracts/phoskintime/1.0-draft/`); PhosKinTime never published a protwise contract |
| 1.x (x > 7) | checked as 1.7 and loaded with a notice; unknown fields are ignored |
| ≥ 2.0 | refused with a clear message |

The contracts were vendored from PhosKinTime's v0.7.2 tag, commit `52ee315` (`docs/upstream-status.md`),
and are byte-identical to it; 1.0 to 1.2 are unchanged since v0.7.1. Experiment bundles (`.pke.zip`) and the in-browser
engine are not supported yet: [proposal](docs/design/EXPERIMENTS_AND_BROWSER_ENGINE.md).

**Identifiability (1.1).** Each parameter shows its label as the bundle writes it, the data-only
profile interval, the data-only optimum and the fitted value. Only `estimate (two-sided)` counts as
an estimate, and not when the fitted value is set by the prior.

## Quick start

```bash
nvm use                      # Node 24
npm ci
python -m pip install -r tests/requirements-dev.txt   # dev only: numpy, pyarrow, scipy, pandas (pyarrow needs snappy)
# set PYTHON=/path/to/venv/python if your default python3 lacks these
npm run fixtures             # synthetic spec-fixture bundles in tests/fixtures/out/
npm run build:single         # dist-single/index.html: one file, works offline from file://
xdg-open dist-single/index.html   # then open a .pkt.zip or .pkt folder
```

Other scripts: `dev`, `build` (Pages build), `test` (unit), `test:parity`, `test:e2e`
(Playwright, Chromium + Firefox, `file://`), `test:visual` (screenshot baselines), `lint`,
`check`, `sync-contracts`, `docs:assets` (screenshots, gallery and sample exports into the
ignored `docs/screenshots/` and `docs/samples/exports/`).

Mock engine for the What-if preview: `node scripts/mock-engine.mjs tests/fixtures/out/small-protwise.pkt`,
then open `dist-single/index.html?engine=mock`. The mock does not simulate anything; it is for
interface development only.

## Privacy

Everything happens in your browser tab. Bundles are read from local files and nothing is
uploaded. The page's Content-Security-Policy allows no network access except to an engine on
`127.0.0.1`/`localhost`, which you connect to explicitly. The single-file build works with no
network at all.

## Documentation

- `docs/upstream-status.md`: what PhosKinTime provides today (bundle command, engine, known issues, plotting functions)
- `docs/panel-inventory.md`: every panel with its PhosKinTime parity reference (function, line, commit) and coverage
- `docs/plot-patterns.md`: which SveltePlot patterns are used where, and where they were rejected
- `docs/substitutions.md`: chart types replaced by honest equivalents
- `docs/upstream-proposals.md`: what PhosKinTime adopted, problems found, proposals
- `docs/design/EXPERIMENTS_AND_BROWSER_ENGINE.md`: proposal for experiment bundles and the browser engine
- `docs/decisions/0001-parquet-reader.md`: Parquet reader choice (measured)
- `docs/decisions/0002-pdf-export.md`, `0003-tikz-export.md`, `0004-ui-stack.md`: export pipeline, PGFPlots emitter, UI stack
- `THIRD_PARTY.md`: bundled font licence (OFL) and runtime libraries
- `docs/performance.md`: measured performance
- Documentation site sources are in `website/`; `npm run docs:build` writes `site/` (see
  `website/development/index.md`).
- Generated docs assets (synthetic data, not kept in git): `docs/screenshots/gallery.html` and
  `docs/samples/exports/`, from `npm run docs:assets`, the `docs-assets` artifact of a CI run, or
  the published site under `gallery/`. The TikZ gallery needs TeX Live; see `CONTRIBUTING.md`.

All data in this repository (fixtures, screenshots, demo) is synthetic.

## License

BSD-3-Clause, see `LICENSE`.
