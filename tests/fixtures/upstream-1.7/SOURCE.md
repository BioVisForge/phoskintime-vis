# Upstream fixtures: bundles of schema 1.3–1.7 written by PhosKinTime

Written by PhosKinTime itself at `b36e72a` on `develop` (0.7.2 development, not tagged, not pushed), from a clean clone
outside the PhosKinTime checkout, run through a symlinked interpreter so that no home path is recorded. Replace them with
bundles of the v0.7.2 tag commit for the release that supports these schemas. Do not edit them by hand.

All data are synthetic (invented curves); nothing here is a measurement or a study. The study fixtures use the
synthetic study of PhosKinTime's tests (`tests/study_synthetic.py`).

Each one is the output of one of PhosKinTime's own tests (the `--basetemp` folder kept), with `PHOSKINTIME_E2E=1` for the
runs that fit:

| fixture | schema | test (PhosKinTime `tests/`) | shows |
|---|---|---|---|
| `unfitted.pkt/` | 1.3 | `test_bundle_1_3.py::test_a_model_without_data_makes_a_bundle` | `fitted = false`, `model_inputs`, `value_provenance`, PEtab files |
| `forms.pkt/` | 1.4 | `test_bundle_1_4.py::test_a_model_with_generated_forms_is_written_as_1_4` | `forms`, table `forms`, `state_patterns = 0` |
| `conditions15.pkt.zip` | 1.5 | `test_multicondition_run.py::test_each_condition_starts_from_its_own_steady_state` | `condition` in `kinase_activity` and `steady_state` |
| `conditions16.pkt.zip` | 1.6 | `test_multicondition_run.py` (fixture `mc_run`) | two conditions, `initial_state.policy = per_layer` |
| `study_reference.pkt.zip` | 1.7 | `test_study.py::test_a_bundle_of_a_network_by_reference_holds_no_edges` | `study`, `network_storage = reference`, `network_reference.json` |
| `study_removed.pkt.zip` | 1.7 | `test_study.py::test_no_effect_parameters_are_removed_and_recorded` | `study` (no network), `removed_parameters` |

None has a State series (`state_pattern` not null) yet: the unit test gives two rows a pattern in memory.

`latent_tfs.json` is the manifest record `latent_tfs` written by PhosKinTime's
`test_latent_tf.py::test_a_run_with_latent_tfs_is_bundled_as_1_7_and_its_record_matches_the_schema` at `b36e72a`
(a small fit on invented curves). The unit test puts it into a 1.7 manifest. A full run of the example with
`--data-drive-fallback latent` did not finish within 50 minutes (2 starts), so there is no latent-TF bundle yet.

## Study bundles (`study_reference`, `study_copy`, `study_conditions`, `study_latent`): released v0.7.2, `52ee315`

Written by PhosKinTime v0.7.2 (tag `v0.7.2`, commit `52ee315197f73121a67df38d63e50d3d33889af3`, clean tree; its
Python files are identical to the PyPI wheel `phoskintime==0.7.2`) with its study runner on its tests' synthetic
study (`tests/study_synthetic.py` `write_study`: invented curves). The phoskintime-vis script that makes them is kept
outside both repositories; it calls `write_study` and `phoskintime.study.run`:
- `study_reference`: `[study] network_storage = "reference"`. The network's edge files are referenced by sha256, never
  copied (CONFLICT 4, resolved at `27885e1`).
- `study_copy`: the network copied (the default).
- `study_conditions`: conditions `ctrl` and `inh`.
- `study_latent`: the TF T10001's own mrna and protein rows removed, `data_drive_fallback = "latent"`,
  `fit_evaluations_per_parameter = 3000`. 1 start and no profiles: identifiability "not assessed", no bands.
