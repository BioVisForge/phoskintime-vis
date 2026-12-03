# Upstream fixture: a bundle written by PhosKinTime

`network.pkt.zip` was written by PhosKinTime itself (contract 1.1) at commit
`581021baf16a515c773ec752e2c79d9a5815641d` (branch `final/v0.7.0-arch`, PhosKinTime 0.7.0), run from the
upstream checkout with its output outside it:

```bash
pixi run phoskintime bundle create --synthetic-fixtures --out <dir>
pixi run phoskintime bundle verify <dir>/network.pkt.zip      # ok
```

Every number in it is invented (a synthetic run folder; manifest warning `synthetic`). It holds no
data and no model fit. Do not edit it by hand; regenerate it with the commands above.
