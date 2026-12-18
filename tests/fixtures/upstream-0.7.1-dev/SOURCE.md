# Upstream fixtures: bundles written by PhosKinTime 0.7.1 before its tag

Written by PhosKinTime itself on branch `develop` at commit `56c5604` (bundle schema 1.2, before 1.2 was
frozen). `example.pkt.zip` was written on a clean tree; `strict.pkt.zip` and `prov.pkt.zip` record
`git_dirty: true`, because develop was being edited while they ran. Replace all three with bundles of the
v0.7.1 tag before the release that supports schema 1.2.

All data are synthetic: the example project of `phoskintime example` (invented curves, no
measurements), fitted with 2 starts. Commands, run from the PhosKinTime checkout with the project
outside it:

```bash
pixi run phoskintime example <dir>/example --n-starts 2 --cores 2
pixi run phoskintime run --conf <dir>/example/config.toml --output-dir <out>/example --portable-paths true
pixi run phoskintime run --conf <dir>/example/config.toml --output-dir <out>/strict --portable-paths true --input-strictness strict
# prov: the same project with a synthetic [provenance] table appended to config.toml
#   study_key, doi (10.0000/synthetic.example), licence (CC0-1.0), attribution, url (example.org)
pixi run phoskintime run --conf <dir>/example-prov/config.toml --output-dir <out>/prov --portable-paths true
```

A multi-condition bundle is not here: on develop, `phoskintime run` refuses an input set with a
conditions table ("This run cannot be fitted: the input set declares 2 conditions ...").

Do not edit these files by hand.
