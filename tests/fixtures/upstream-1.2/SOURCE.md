# Upstream fixtures: bundles of schema 1.2 written by PhosKinTime

Written by PhosKinTime itself at its v0.7.1 tag, commit `d2d8ba4ae5fe04a9bcb977d56f8cd6ec841cef6c` (clean tree;
`producer.git_commit` names it). Do not edit them by hand. Against the earlier `f8afa34` bundles only ids, times,
run times (`multistart.runtime_seconds`) and provenance files differ; every fitted table is byte-identical.

All data are synthetic; nothing here is a measurement or a study.

## `network.pkt.zip`, `network_multicondition.pkt/` (v0.7.1, `d2d8ba4`)

A small synthetic run (no data, no fit), from a checkout of the tag:

```bash
pixi run phoskintime bundle create --synthetic-fixtures --out <dir>
```

`network_multicondition.pkt` has three conditions (ctrl, egf, egf_inh; `inhibit:K1@0.8`) with the same rows each.
It is synthetic because `phoskintime run` refuses a multi-condition input set (KNOWN_ISSUES V49).

## `example.pkt.zip`, `strict.pkt.zip`, `prov.pkt.zip` (v0.7.1, `d2d8ba4`, clean tree)

The example project of `phoskintime example` (invented curves), fitted with 2 starts. Run from a checkout of the tag, each project written by `phoskintime example` outside it:

```bash
pixi run phoskintime example <dir>/example --n-starts 2 --cores 2
pixi run phoskintime run --conf <dir>/example/config.toml --output-dir <out>/example --portable-paths true --dense-trajectory-points 60
pixi run phoskintime run --conf <dir>/example/config.toml --output-dir <out>/strict --portable-paths true --dense-trajectory-points 60 --input-strictness strict
# prov: a second `phoskintime example` project (not a copy: its config holds absolute paths) with a synthetic [provenance] table appended to config.toml:
#   study_key = "synthetic-example", doi = "10.0000/synthetic.example", licence = "CC0-1.0",
#   attribution = "Synthetic example data written by phoskintime example; not a study.", url = "https://example.org/synthetic"
pixi run phoskintime run --conf <dir>/example-prov/config.toml --output-dir <out>/prov --portable-paths true --dense-trajectory-points 60
```

They carry every trajectory role: T1_R is prescribed (T1 follows its mRNA; value_obs is that data), T1_P, T2_P, T2_R and T3_R are
unobserved, the rest observed; and `trajectories_dense` (60 points plus the observation times).
