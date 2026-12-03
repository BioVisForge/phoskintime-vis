# What to port from KinOpt, TFOpt and their viewers

Status: **items 1–7 and the kinase contributions are ported** (2026-12-03); TF → gene contributions
and what-if are not. Read on 2026-12-03, read only: `KinOpt` `e8d3606`,
`TFOpt` `b805e8e`, `kinopt-vis` `883f7c7` (0.2.0), `tfopt-vis` `1619c5b` (0.1.0). Both viewers were
built from phoskintime-vis, so their TypeScript fits this repository with little change. It is
BSD-3-Clause by the same author; keep a note of the source commit for anything copied, as their
`NOTICE` files do. No item below needs a new dependency.

KinOpt and TFOpt themselves are Python optimisers of a linear α/β model. Their analysis functions do
not apply to PhosKinTime's ODE; what is worth taking is in their **viewers**.

## Port directly (same inputs already in a 1.0/1.1 bundle)

| # | What | From (kinopt-vis) | Uses here | Why | Effort |
|---|---|---|---|---|---|
| 1 | **Full contract check on open**: every table's columns, Parquet dtypes, non-nullable nulls, file sizes, core tables, unexplained missing tables; refuse a failing bundle, with an explicit "Open unverified" that marks the banner and every export | `contracts/tables.ts`, `inspectBundle` in `model/bundle.ts` | the vendored `tables.json` | today only the manifest schema and sha256 are checked, so a table that breaks the contract opens silently. `phoskintime bundle verify` checks all of this | medium |
| 2 | **Residual diagnostics**: autocorrelation with Bartlett band, normal Q-Q, histogram with KDE; bias, variance and MAE per time; signed sum and RMSE per site | `transforms/residuals.ts` (103 lines) and its panels | `trajectories` | autocorrelation is the point: PhosKinTime's own profile threshold depends on it (N36) | small |
| 3 | **Per-site fit table and heat map**: RMSE and R² per state, worst first; residual heat map by site and time (tfopt-vis: per-target R²) | `fit-site-metrics`, `fit-heatmap` | `trajectories`, `metrics` | finds the sites that drive the misfit; today only per layer and gene | small |
| 4 | **Multistart diagnostics**: rank plot by status (accepted, near-converged, KKT), KKT residual per start, spread of each parameter across starts, parameter-order check | `derive/starts.ts`, the "Starts" section | `multistart` (`convergence_status`, `accepted`, `kkt_residual`) and the multistart rows of `parameters` | upstream writes these columns and the viewer ignores them. Belongs next to Identifiability | small–medium |
| 5 | **Data coverage**: which sites have which time points, observed range per site | "Inputs & coverage" | `trajectories.value_obs` | shows what the fit saw before one reads the fit | small |
| 6 | **Run provenance view**: inputs with sha256, resolved config, command, console log, seeds | Overview of kinopt-vis | `provenance/*`, `manifest.inputs` | the files are in every bundle and cannot be read in the viewer | small |
| 7 | **Kinase → site network**, signed and weighted, for a selected protein; kinase load and breadth | `derive/graph.ts`, `net-alpha`, `ctl-load`, `ctl-breadth-load` | `matrix_W_site_kinase`, `matrix_labels` | more readable than the non-zero matrix. Load computed from W alone is a description of the network, not a knockout effect: label it so | medium |

The contribution check was made: on real runs of PhosKinTime's synthetic example, one per model
family, `W × kinase_activity` equals `S_<site>` from libroadrunner to 3·10⁻¹⁴
(`tests/reference/compute_drive_parity.py`, `tests/unit/contributions.test.ts`).

## Port after one check

| What | Condition |
|---|---|
| **Per-site kinase contributions** over time, W(site, kinase) × kinase drive, stacked (kinopt-vis "Contributions") | In the golden distributive model `S_<site>` is exactly that weighted sum (`S_EGFR_T_693 = 0.5·Kt_EGFR + 0.15·Kt_MAPK1`). Before building, confirm that `kinase_activity` equals `Kt` and that `matrix_W_site_kinase` holds those coefficients, for all four model families, with a parity test against `model.xml`. It is also item 4 of our upstream proposals |
| **TF → gene contributions** (tfopt-vis) | the bundle has `matrix_tf_target_tf` but no TF activity series; upstream would have to export the TF input the model uses |
| **What-if in the page, with the scenario in the URL, differences shaded** | the layout of kinopt-vis `WhatIf` fits the browser-engine proposal (`EXPERIMENTS_AND_BROWSER_ENGINE.md`); the maths does not |

## Do not port

| What | Why |
|---|---|
| `resim/` (α/β recomputation, knockouts, control DAG, dominance, fragility) | KinOpt's and TFOpt's linear model, not PhosKinTime's ODE. PhosKinTime re-simulates its SBML |
| α/β weight panels, constraint and bound checks | parameters PhosKinTime does not fit |
| their TikZ emitter (`tikz/`) | this repository has its own paper export (0.3.0); two emitters would drift |
| KinOpt/TFOpt bundle loading | three viewers, three contracts; a link from the inspector to the sibling viewer is enough |

## Suggested order

1, 4, 2 + 3, 6, 5, 7, then contributions after the parity check. Item 1 is the one with a
correctness consequence.
