# Upstream proposals for bibymaths/phoskintime

Checked against PhosKinTime `581021b` (branch `final/v0.7.0-arch`, version 0.7.0, not yet on `global`,
not tagged), read on 2026-12-03. Nothing there was modified. **None of the open items below has been
filed.**

## What we proposed, and what upstream did

| # | We proposed (2026-11) | Upstream in 0.7.0 |
|---|---|---|
| 1 | `phoskintime bundle create\|verify\|inspect` and a versioned schema | **Adopted**: contracts 1.0 and 1.1 in `contracts/phoskintime/<X.Y>/`, bundle written by every run |
| 1 | `provenance/`, `tables/*.parquet`, `arrays/*.npy`, order hashes, nulls, `missing`/`skipped` | **Adopted** |
| 1 | schema **1.1 adds `resim/`** (initial conditions, kinase grid, W, fixed inputs) | **Not adopted.** 1.1 adds identifiability columns, `provenance/model/model.xml` and `provenance/profiles/profile_walk.json`. Re-simulation uses the SBML model |
| 1 | every other output converted 1:1 to `tables/passthrough/` | **Not adopted**: the producer writes no passthrough table (the viewer still reads them in older bundles) |
| 1 | `knockouts`, `perturbations`, `perturbation_samples` tables | **Not adopted**: declared missing; perturbations are separate experiment bundles |
| 1 | `embeddings`, `convergence`, `pareto`, `parameter_profiles` | **Not produced** (protwise removed; no per-iteration history; no front) |
| 2 | `known_issues_open`, `known_issues_source` | **Adopted** |
| 2 | `layers[].fold_change_baseline {time, method, note}` | **Adopted** without `note` |
| 3 | parameter `label`, `group`, `unit`, `description` from one table in the code | **Partly**: `group` only; labels and units are null (N8) |
| 4 | observed mRNA and protein aligned with predictions | **Adopted** (`trajectories`) |
| 4 | kinase activity as the right-hand side uses it | **Adopted** as `rhs_pchip` (N17 fixed) |
| 4 | steady-state dynamics with the right-hand side named | **Partly**: one row per protein state at the end of the long simulation; `dydt_abs` null |
| 4 | perturbation clouds, parameter pairs, Pareto parameter vectors, S(t) report, per-kinase drive contributions | **Not adopted** |
| 5 | `pktengine` HTTP API | **Not adopted**. The JAX server runtime was closed (#93); the runtimes are the sbmlsim-core WebAssembly engine and local sbmlsim (#95–#97). Our draft `contracts/pktengine/0.1-draft/` and the mock-backed What-if view have no upstream counterpart: retire them with the browser engine (`docs/design/EXPERIMENTS_AND_BROWSER_ENGINE.md`) |

## Open: problems found in 0.7.0

### A. `identifiability_label` carries more than the contract describes

`tables.json` 1.1 calls `parameters.identifiability_label` "the label of the data-only profile
(estimate (two-sided), upper limit only, ..., not assessed)". `common/bundle/build.py` writes
`parameter_status.csv`'s `label` column, which also holds `below resolvable rate (half-life > …)`,
`above resolvable rate (…)`, `at optimizer bound (…)`, `not identifiable: no data influence[; …]`, and
the suffix `; fitted value set by the prior`. For the first four, the profile result itself
(`identifiability` column) is lost, and with it the meaning of `profile_lower`/`profile_upper`.

Ask: add nullable columns `identifiability` (the pure profile label), `is_estimate` (bool) and
`fit_inside_interval` (bool), or state the full label vocabulary in `tables.json`. The viewer today
shows the label as written, treats only `estimate (two-sided)` without the prior suffix as an
estimate, and for other labels calls an end on the box bound "no limit" and a null end "not assessed".

### B. The synthetic fixture does not look like a real run

`common/bundle/synthetic.py`, used by `bundle create --synthetic-fixtures`:

- writes `profile_likelihood.side` as `lower`/`upper`; the contract says `below|above|reference`, and
  `profiles_sbmlsim.py` writes those. `bundle verify` accepts the wrong values (no enum check);
- writes `status = "fitted"`, which `parameter_status()` never produces;
- leaves the end of a flat side null, where the real producer writes the box bound;
- has no `provenance/model/model.xml`, no `profile_walk.json`, no `posterior_draws`, and no
  `lower limit only`, `not assessed`, qualified or prior-set label.

Ask: build the fixture through `identifiability_report` and `parameter_status`, add the missing files
and cases, and check `side` in `bundle verify`. phoskintime-vis covers the cases with its own
fixture (`network-v11`) until then.

### C. The 1.1 manifest schema still allows `resim/`

`files[].path` matches `^(provenance|tables|arrays|resim)/…` and `kind` includes `resim`, but nothing
writes it and `bundle.md` does not mention it. Ask: drop it in 2.0, or document it as reserved.

## Open: publish a contract for experiment bundles

`phoskintime.experiment_bundle/1` is defined only by `networkmodel/sim/bundle.py` and
`experiments.py`. Ask upstream to publish, as for run bundles, under
`contracts/phoskintime-experiment/1/`:

1. **`manifest.schema.json`**: `format` (const), `created_utc`, `lineage` (`model_sha256`,
   `model_source`, `spec_sha256`; `parent_bundle_id`, `parent_manifest_sha256` together or not at
   all), `engine` (`runtime` as an enum covering local sbmlsim and the browser engine, `sbmlsim`,
   `sbmlsim_core`, solver tolerances: #97), `draws` (`source`, `file`, `n`, `seed`, or empty),
   `scenarios`, `files[]` (`path`, `sha256`, `bytes`).
2. **`spec.schema.json`** for `phoskintime.experiment/1`: the file in a bundle is a *list* of
   experiments; required keys per perturbation `kind` (today in `Perturbation.__post_init__`).
3. **`tables.json`** for `results.parquet` and `bands.parquet`: dtypes, nullability, units (`time` in
   minutes), the quantile column names (`q0.025`, `q0.5`, `q0.975`), and whether the quantiles in the
   manifest are fixed.
4. **The meaning of `variable`**: results use SBML ids (`R_G`, `P_G`, `X_G_S_10`, `Ptotal_G`); run
   bundles use `<protein>_R`, `<protein>_P`, `<protein>_<psite>` with layers. A published mapping
   (or `layer`, `protein`, `psite` columns) is needed to put an experiment beside a run. Parsing ids
   is not safe: non-alphanumeric characters are replaced by `_`.
5. **The fold-change reference**: `fold_change` is relative to the first output time; run bundles use
   a per-layer baseline time (mRNA t = 4). State it in the bundle so that nobody overlays the two.
6. **Checks**: a `phoskintime simulate verify <bundle>` command (`read_bundle` checks the sha256 of
   listed files only: not `bytes`, not unlisted files, not `lineage.spec_sha256` or
   `model_sha256` against the files), an experiment `bundle_id`, and a synthetic fixture command
   (with bands, a timed change, `remove_edge`, `pulse` and a scan).

## Open: for the browser engine (#95–#97)

- `simulate web` writes `engine.wasm`, `mathlib.wasm`, the host script and a compiled model, but not
  `compiler.wasm`, although `sbmlsim_core.runtime_wasm()` has it and the host's `createCompiler` can
  compile a run bundle's `model.xml` in the page. For the golden distributive model, compiled under
  Node, its `model.wasm` is byte-identical to the Python one. A page then never runs compiled code
  that came with a bundle.
- A simulation request (`simulation/1`) is built in Python (`sbmlsim … request_of`, with per-state
  absolute tolerances). A page needs that in JavaScript, or documented rules for it.
- `remove_edge` and `pulse` rewrite the SBML with libSBML and libroadrunner; a page cannot do that.
  Ask: express them as parameters or events of the exported model, or publish the rewritten forms.
- Publish the golden conformance files (`networkmodel/sim/golden/`) as part of the contract, so
  that other runtimes vendor them instead of copying.

## Still open from before

- Display `label`, `unit` and `description` for parameters (item 3; N8).
- Data for figures that cannot be rebuilt (item 4, rows marked "not adopted").
