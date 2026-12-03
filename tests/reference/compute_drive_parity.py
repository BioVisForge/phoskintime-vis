#!/usr/bin/env python3
"""Reference for the kinase-contribution panel: the site drive S of a run's SBML model (evaluated by
libroadrunner) beside the matrix_W_site_kinase and kinase_activity of the same run's bundle.

Run in PhosKinTime's environment, on bundles of runs of its synthetic example (`phoskintime example`,
then `phoskintime run` once per model family):

    python compute_drive_parity.py OUT.json family=BUNDLE.pkt.zip [...]

The output holds synthetic numbers and names only: no paths, logs or metadata.
"""
import io, json, re, sys, zipfile

import numpy as np
import pandas as pd
import roadrunner


def one(path):
    z = zipfile.ZipFile(path)
    root = min((n for n in z.namelist() if n.endswith("manifest.json")), key=len)[: -len("manifest.json")]
    rd = lambda p: z.read(root + p)
    manifest = json.loads(rd("manifest.json"))
    ka = pd.read_parquet(io.BytesIO(rd("tables/kinase_activity.parquet")))
    labels = pd.read_parquet(io.BytesIO(rd("tables/matrix_labels.parquet")))
    labels = labels[labels.matrix == "matrix_W_site_kinase"]
    sites, kinases = (labels[labels.axis == a].sort_values("position").label.tolist() for a in (0, 1))
    w = np.load(io.BytesIO(rd("arrays/matrix_W_site_kinase.npy")))
    every = np.array(sorted(ka.time.unique()))
    times = every[np.unique(np.linspace(0, every.size - 1, 25).astype(int))]
    drive = ka.pivot(index="time", columns="kinase", values="value").loc[times, kinases].to_numpy()
    rr = roadrunner.RoadRunner(rd("provenance/model/model.xml").decode())
    ids = ["S_" + re.sub(r"[^A-Za-z0-9_]", "_", s) for s in sites]
    s = np.asarray(rr.simulate(times=list(times), selections=["time", *ids]))[:, 1:]
    return {"commit": manifest["producer"]["git_commit"], "sites": sites, "kinases": kinases, "W": w.tolist(),
            "times": times.tolist(), "drive": drive.tolist(), "S_roadrunner": s.tolist()}


if __name__ == "__main__":
    out, *pairs = sys.argv[1:]
    data = {name: one(path) for name, path in (p.split("=", 1) for p in pairs)}
    with open(out, "w") as f:
        json.dump(data, f)
    for name, d in data.items():
        diff = np.abs(np.array(d["drive"]) @ np.array(d["W"]).T - np.array(d["S_roadrunner"])).max()
        print(name, "max |W drive - S| =", diff)
