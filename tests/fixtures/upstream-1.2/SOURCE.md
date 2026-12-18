# Upstream fixtures: bundles of schema 1.2 written by PhosKinTime

Written by PhosKinTime itself, before the v0.7.1 tag (schema 1.2 frozen at `ae0f4d8` on `develop`). Replace
them with bundles of the v0.7.1 tag commit for the release that supports schema 1.2. Do not edit them by hand.

All data are synthetic; nothing here is a measurement or a study.

## `network.pkt.zip`, `network_multicondition.pkt/` (commit `ae0f4d8`)

A small synthetic run (no data, no fit), from the PhosKinTime checkout:

```bash
pixi run phoskintime bundle create --synthetic-fixtures --out <dir>
```

`network_multicondition.pkt` has three conditions (ctrl, egf, egf_inh; `inhibit:K1@0.8`) with the same rows each.
It is synthetic because `phoskintime run` refuses a multi-condition input set (KNOWN_ISSUES V49).

## `example.pkt.zip`, `strict.pkt.zip`, `prov.pkt.zip` (commit `af06b4c`, clean tree)

The example project of `phoskintime example` (invented curves), fitted with 2 starts. `af06b4c` differs from
`ae0f4d8` only in tests and release notes. Run from the PhosKinTime checkout with the project outside it:

```bash
pixi run phoskintime example <dir>/example --n-starts 2 --cores 2
pixi run phoskintime run --conf <dir>/example/config.toml --output-dir <out>/example --portable-paths true --dense-trajectory-points 60
pixi run phoskintime run --conf <dir>/example/config.toml --output-dir <out>/strict --portable-paths true --dense-trajectory-points 60 --input-strictness strict
# prov: the same project with a synthetic [provenance] table appended to config.toml:
#   study_key = "synthetic-example", doi = "10.0000/synthetic.example", licence = "CC0-1.0",
#   attribution = "Synthetic example data written by phoskintime example; not a study.", url = "https://example.org/synthetic"
pixi run phoskintime run --conf <dir>/example-prov/config.toml --output-dir <out>/prov --portable-paths true --dense-trajectory-points 60
```

They carry every trajectory role: T1_R is prescribed (T1 follows its mRNA), T1_P, T2_P, T2_R and T3_R are
unobserved, the rest observed; and `trajectories_dense` (60 points plus the observation times).
