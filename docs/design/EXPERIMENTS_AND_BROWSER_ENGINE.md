# Proposal: experiment bundles and the in-browser engine

Status: **proposal, nothing built**. Upstream: PhosKinTime `581021b`, issues #95, #96, #97 (open).
Our part: embedding, Chromium/Firefox and `file://` checks, the conformance suite in browsers,
runtime selection and provenance.

## What was measured (2026-12-03, Node 26 on the development host, golden distributive model)

| Item | Value |
|---|---|
| `simulate web --check` | go: 7 states, `model.wasm` 13.6 kB, 4.0 ms per simulation, difference to local sbmlsim 0.0 (limits 100 ms, 1e-6) |
| `sbmlsim-core.js` (host) | 271 kB |
| `engine.wasm` / `mathlib.wasm` | 1.39 MB (0.43 MB gzip) / 59 kB |
| `compiler.wasm` | 7.14 MB (2.19 MB gzip) |
| compiling `model.xml` in JavaScript with `createCompiler` | about 100 ms; `model.wasm` byte-identical to the Python compilation |
| today's single-file viewer | 2.07 MB (CI budget 2.5 MB) |

Not measured: browsers (only Node), models of B4–B7 size, many draws, and building a simulation
request in JavaScript.

## Part A: load experiment bundles (no engine needed)

1. **Wait for the published contract** (`docs/upstream-proposals.md`). Writing another draft here
   would repeat the 1.0 draft; the variable mapping and the fold-change reference must come from
   upstream.
2. `sync-contracts` vendors it; a validator and an adapter `experiment/v1` beside the run adapter.
3. Sources: `<name>.pke.zip` or folder (files at the root, not under a top folder). Check every
   sha256 and size, `spec_sha256`, `model_sha256`, and refuse unlisted files.
4. Lineage: attach an experiment to a loaded run when `parent_bundle_id` and
   `parent_manifest_sha256` match, or `model_sha256` equals the sha256 of the run's
   `provenance/model/model.xml`. Otherwise show it alone and say that no run matches.
5. Views, in a new "Experiments" section: the specification in words; per variable, each scenario
   against an unperturbed `timecourse` **from the same bundle** (never against the run's observed
   fold changes); change at each time; dose-response for scans; quantile bands when `bands.parquet`
   exists, labelled with source and number of draws; engine and tolerances in the inspector.
6. Exports and provenance as for run panels (experiment id and parent run id in every file).

Tests: unit (adapter, checks, lineage), e2e from `file://` on bundles written by
`phoskintime simulate run` on a golden model.

## Part B: the browser engine

### Decisions needed from the owner first

| Decision | Options | Recommendation |
|---|---|---|
| New dependency: vendoring sbmlsim-core's host and wasm | yes / no | needs your approval; nothing is added by this proposal |
| Licence: `engine.wasm` links KLU and BTF (LGPL-2.1-or-later) into a BSD-3-Clause viewer | ship with `THIRD_PARTY.md`, licence texts and the source pointer; or let the user supply the engine | ship it as a **separate** file with the notices; check with whoever advises you on licensing |
| Size: +8.9 MB of modules (about +12 MB as base64) against a 2.5 MB budget | (1) second build `phoskintime-vis-engine.html`; (2) the user opens an "engine pack" zip; (3) upstream puts compiled models in run bundles | **(1)**. (2) means running code the user picked up elsewhere; (3) means running code shipped inside a data file |

### Design

- Input is always the run bundle's `provenance/model/model.xml`, sha256-checked, compiled in the
  page. Bundles older than 1.1 have no model: say so.
- The host runs in Web Workers from `blob:` URLs. The engine build's CSP needs
  `script-src … 'wasm-unsafe-eval'`; the plain viewer keeps its present policy. No network.
- A `Runtime` interface (`describe`, `simulate(spec) → results`) with two implementations: the
  browser engine, and "local sbmlsim", which only writes the spec file and shows the
  `phoskintime simulate run --spec …` command. The result comes back as an experiment bundle (Part A).
  This replaces the mock What-if view and the `pktengine` draft.
- Interactive in the page: `inhibit`, `knockout`, `knockdown`, `set`, with `t_on`/`t_off`, and
  scans. Handed to local sbmlsim: `remove_edge`, `pulse` (they rewrite the SBML), many draws, global
  sensitivity, and models over the size or time budget (#97).
- Provenance (#97): every result records runtime `sbmlsim-core (browser)`, its version, the
  compiler, solver settings, model sha256, spec and parent run; export writes an experiment bundle
  with the same fields.
- Honesty: before the first slider, the page simulates the unperturbed experiment and compares it
  with the run's predicted trajectories; it shows the largest difference and refuses to simulate if
  it is over the stated tolerance. Parameter labels stay beside sliders: moving a value that is not
  an estimate is marked as such.

### Phases and gates

| Phase | Work | Gate |
|---|---|---|
| 0 spike | build a request in JavaScript for one golden experiment; run it in Chromium and Firefox from `file://` with network blocked | agreement ≤ 1e-6 relative; if requests cannot be built reliably, stop and ask upstream |
| 1 conformance (#96) | vendor the golden models, specs and references with `sync-contracts`; Playwright runs all four families in both browsers | all scenarios pass; a failure blocks release |
| 2 go/no-go (#95) | B4–B7-sized synthetic models: compile time, size, time per simulation | slider update < ~100 ms |
| 3 interactive | sliders and presets in workers, runtime selection, experiment-bundle export | e2e; a vis export passes upstream's conformance comparison |
| 4 draws | bands over posterior draws in a worker pool, within a budget | above the budget the page hands over to local sbmlsim |

Order: Part B phase 0 can start now; Part A waits for the published contract; phase 3 needs both.

### Risks

- The request format is internal to sbmlsim and may change with its version: pin it, and let the
  conformance suite catch it.
- Only the golden distributive model was compiled in JavaScript; the other families and large models
  are untested.
- Firefox `file://` workers and WebAssembly memory limits are untested.
- Safari is untested, as for the rest of the viewer.
