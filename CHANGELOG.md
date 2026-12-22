# Changelog

All notable changes to PhosKinTime-Vis are documented here. The project follows
[Semantic Versioning](https://semver.org/) and [Conventional Commits](https://www.conventionalcommits.org/).

## [0.6.0] - 2026-12-22

For PhosKinTime 0.7.2 (bundle schema 1.7), vendored from the v0.7.2 tag, commit `52ee315`.

### Added

- **contracts:** PhosKinTime's published schemas 1.3–1.7 (byte-identical to the v0.7.2 tag); 1.0–1.2 unchanged. Newer 1.x are checked as 1.7 with a notice naming both versions
- **ui:** A model without data (1.3, `fitted: false`) is marked "values given, not fitted"; the fit panels are not available and say why; the time series and All trajectories draw its simulation
- **ui:** Inspector: value provenance (fitted, given, placeholder, with a warning for placeholders), prescribed model inputs, conservation laws, steady-state method, PEtab files, forms and state patterns (1.3, 1.4)
- **panels:** Kinase activity and steady state per condition (1.5), one condition at a time, never pooled; exported titles name the condition. Initial state "per layer" (1.6)
- **ui:** Studies (1.7): a study header; removed parameter groups ("no effect"), not counted as fitted; latent TFs labelled "unobserved (latent)" with their knots and targets
- **ui:** A network stored by reference: its edge inputs are shown by name and sha256 as referenced, not copied, never as missing, with the rebuild command from `network_reference.json` (shown, never run). The network's licences, from its `manifest.json`, by copy or by reference
- **fixtures:** Study bundles written by the released PhosKinTime 0.7.2 (by reference, by copy, two conditions, a latent TF) and bundles of schemas 1.3–1.6 from PhosKinTime's own tests (`tests/fixtures/upstream-1.7/`; synthetic)

### Changed

- **ci:** Single-file size budget raised from 2.5 MB to 3.0 MB: the five new schema validators add about 0.5 MB (the file is 2.73 MB; `docs/decisions/0004-ui-stack.md`)

### Fixed

- **panels:** All trajectories drew an empty plot with NaN transforms for a model without data, whose rows are all `unobserved`

### Tests

- **e2e:** Every 1.3–1.7 fixture renders every available panel without errors in Chromium and Firefox; by reference, by copy, conditions, removed groups and latent TFs in the UI

## [0.5.0] - 2026-12-19

For PhosKinTime 0.7.1 (bundle contract 1.2), vendored from the v0.7.1 tag, commit `d2d8ba4`.

### Added

- **contracts:** PhosKinTime's published contract 1.2 (byte-identical to the v0.7.1 tag); 1.0 and 1.1 unchanged. Newer 1.x are checked as 1.2 with a notice
- **panels:** Trajectory roles: prescribed rows (model inputs) are dashed, their data drawn as diamonds, and left out of R² and every fit metric; states with no data in their condition are not drawn, or drawn grey on request
- **panels:** The model line comes from `trajectories_dense` when the bundle has it; points come from `trajectories`
- **ui:** Conditions: one series per condition, labelled, never pooled; a condition picker and `condition=` in the URL; exported titles name the condition
- **ui:** Inspector: source-data provenance (study, DOI, licence, attribution) as text with no link fetched; input checks, initial state, conditions and portable paths; `code <fingerprint>` when a bundle has no git commit
- **fixtures:** Bundles written by PhosKinTime at the v0.7.1 tag (`tests/fixtures/upstream-1.2/`; synthetic)

### Fixed

- **panels:** Posterior predictive bands is not available without posterior-predictive samples, and says why, instead of drawing nothing; "export all" lists it in `not-exported.txt`
- **contracts:** `sync-contracts` records the commit of an annotated tag, not the tag object

### Tests

- **contracts:** Unknown manifest keys, unknown tables and extra columns are ignored, never refused; 1.0 and 1.1 bundles open as before

## [0.4.0] - 2026-12-03

For PhosKinTime 0.7.0 (bundle contract 1.1), vendored from `581021b`.

### Added

- **contracts:** PhosKinTime's published contracts 1.0 and 1.1; `bundle_schema` 1.0 and 1.1 are validated against them, newer minors as 1.1 with a notice
- **panels:** Identifiability panel: labels as written, data-only intervals with unbounded and not-assessed sides told apart, data-only optimum against fitted value, prior-set values; only `estimate (two-sided)` counts as an estimate
- **panels:** Profile likelihood shows the threshold, interval limits, near-converged and unconverged refits, six parameters at a time
- **ui:** Estimates tile on the overview; PhosKinTime DOI and fitted SBML model in the inspector; kinase activity `rhs_pchip`
- **compare:** Identifiability labels of both runs in the CSV and a note on the parameter changes
- **core:** Full contract check before a bundle opens (columns, dtypes, nulls, sizes, order hashes, every table present or declared missing); a failing bundle is refused, with "Open unverified", a red banner and UNVERIFIED in every export
- **panels:** Multistart diagnostics, residual diagnostics, residuals per time, fit per state, data coverage, kinase → site network, kinase contributions per site (bundles of schema 1.1; parity with libroadrunner on all four model families); run provenance on the overview
- **tikz:** Caption and data CSV beside every figure; colour-bar position, cell labels and pasting the settings line in the paper layout
- **fixtures:** `network-v11` spec fixture and a bundle written by PhosKinTime (`tests/fixtures/upstream-1.1/`)

### Changed

- **contracts:** The 1.0 draft is frozen and used only for legacy protwise bundles
- **panels:** Steady state shows levels when a bundle stores a single time point

### Fixed

- **contracts:** `sync-contracts` reads the schemas in PhosKinTime's `phoskintime/` package
- **ui:** The second plot of a two-column row no longer spills out of its card; the inspector starts closed on narrow windows
- **panels:** Parameter bounds in the parallel coordinates and What-if come from the best-fit rows; per-start rows, which have none, overwrote them
- **tikz:** Colour-bar ticks of the as-on-screen export compile for ranges like ±0.1
- **ci:** The upstream contract workflow is valid YAML again
- **export:** A panel with nothing to draw says why instead of timing out after 90 s; "export all" skips it and lists it in `not-exported.txt`
- **ci:** The upstream contract check generates, verifies and tests PhosKinTime's own bundles

### Documentation

- What upstream adopted of our proposals (it does not add `resim/`), problems found, and a proposal for experiment bundles and the browser engine

## [0.3.0] - 2026-12-01

### Added

- **tikz:** Paper layout for TikZ/PGFPlots export: single column, double column, A4 portrait and landscape, 16:9 slide and custom targets; base size 8–11 pt; orientation, grid columns, ticks, legend, colour bar and colour map computed per figure, with a preset per panel (#8)
- **tikz:** Dialog controls to override every computed value, a preview of the layout, and settings saved in the `.tex` file that can be loaded again (#8)
- **tikz:** LaTeX-safe labels with parameters and symbols in math mode and `siunitx` units; abbreviations listed in the file (#8)
- **ci:** Every paper export of the synthetic bundles is checked for overlapping labels, compiled with pdfLaTeX and LuaLaTeX and read back for font sizes and data coordinates; 2.5 MB single-file size check (#8)

### Documentation

- "TikZ export" guide with an example per target; design note `docs/design/TIKZ_EXPORT.md` (#8)

## [0.2.0] - 2026-11-27

### Added

- **plot:** Pan and zoom on every plot with dot marks: Ctrl/⌘ + wheel, toolbar, pan mode, double-click reset, keyboard (+/−, arrows, 0); facets linked or per facet (#5)
- **export:** "Export current view" for zoomed plots; the caption states the shown axis ranges (#5)
- **fixtures:** `gof-100k` stress fixture with 102,868 goodness-of-fit points (#5)
- **perf:** Stage profiler (`scripts/profile.mjs`), gesture frame times (`scripts/frames.mjs`), screen vs export gallery (#5)

### Performance

- Fast canvas dot layer on screen (exports unchanged); one canvas draw per frame; sliced redraws of large layers (#5)
- Quantiles sort once, typed KDE loop, ranked raw-lines sort (bitwise identical); lazy asynchronous zip inflate; brushing applied when the pointer pauses (#5)

### Fixed

- **export:** Firefox refused 85 mm exports that fit (SVG text now measured by its glyph box) (#5)
- **plot:** Dot outlines on screen use the mark's stroke width, as the export does (#5)

## [0.1.0] - 2026-11-27


### Added

- **contracts:** Add DRAFT 1.0 bundle manifest schema and table definitions
- **core:** Version adapters, data sources, parquet/npy/sha256 IO and lazy bundle loader
- **transforms:** GOF, KL, KDE, box, envelopes and run-comparison alignment
- **ui:** App shell, bundle opener, header with verification and issues chip, panel frame and registry
- **panels:** Protwise and networkmodel panels with parity references and pattern tags
- **compare:** Run comparison with alignment, deltas, provenance and report export
- **engine:** EngineConnector, EngineHttpSource, draft pktengine API, mock server and flagged What-if view
- **plot:** Mark wrappers that record the figure spec and switch canvas layers to vector in export mode
- **export:** PNG (600 dpi, pHYs, provenance), vector PDF, SVG and CSV through one offscreen export pipeline
- **tikz:** PGFPlots emitter from the figure spec, standalone zip, compile script and manual TeX CI job
- **ui:** App shell with sections by question, global context, command palette, inspector, panel cards, themes
- **export:** Fit to width needs confirmation; TikZ of a comparison section holds only its plots
- **brand:** Logo, wordmarks and favicons combining the BioVisForge forge and the PhosKinTime wave

### Fixed

- **export:** Rasters up to the vector limit export as one rect per cell (vector, never smoothed)
- **export:** Resolve text baselines so the PDF places labels like the PNG; fold text opacity
- **panels:** Explicit symlog ticks on steady state; keep GOF point labels inside the plot
- **ui:** Protein selector is disabled until its list has loaded

### Performance

- Canvas for large marks, render queue, offset-baseline ridgeline and FastLines canvas layer

### Documentation

- Upstream status, panel inventory, patterns, substitutions, proposals, parquet decision
- Screenshots, gallery and measured performance; test(unit): registry availability and engine URL
- Export and UI decisions, performance before/after, galleries, sample exports
- Fit to width, text baselines and opacity, axe in Firefox, refreshed performance numbers
- **site:** Zensical site with user guide, generated reference and release pages; Pages publishes it with the demo

### Tests

- **fixtures:** Spec-fixture bundle generator (synthetic, seeded)
- **unit:** Contracts, sources, IO, null handling, transforms, comparison
- **parity:** Reference formulas in numpy/scipy and rtol 1e-9 parity tests
- **e2e:** Playwright suite on the file:// single-file build; perf and screenshot scripts
- **e2e:** Tampered and future-major also as folders
- Export, UI, axe and visual-regression specs
- **plot:** Arrow direction with unequal x/y scales; pixel-space angle as a pure function
- **e2e:** Comparison exports, PDF/PNG comparison, opacity guard, axe in Firefox; TeX job compiles comparisons
- Allow for a loaded machine when panels render and samples export

### Build and CI

- Scaffold package with pinned Svelte 5, SveltePlot and tooling
- Vite single-file/pages configs, ts, eslint, precompiled schema validators
- **bench:** In-browser parquet reader benchmark
- Ci, upstream-contract and manual pages workflows; templates; sync-contracts
- PYTHON override for fixture and parity scripts
- **docs:** Generated screenshots and gallery out of git; docs-assets CI artifact and Pages copy
- **font:** Bundle PKV Sans (Noto Sans subset + Noto Sans Math operators, OFL)
- **scripts:** Perf, screenshots, galleries, sample exports and PDF bench for the new UI
- Ruff, tox and pre-commit configuration; fix the findings
- **release:** Versioned release workflow, changelog, release notes, citation, Zenodo, security and code owners

