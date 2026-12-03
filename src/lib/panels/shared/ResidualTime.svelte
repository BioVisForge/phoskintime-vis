<script lang="ts">
  import { usePanelState } from '../../ui/panelState'
  import { untrack } from 'svelte'
  import { Plot, Dot, Line, RuleY } from '../../plot'
  import type { PanelProps } from '../types'
  import { gofPoints, type GofPoint } from '../../derive/trajectories'
  import { timeFit } from '../../derive/sites'
  import { layerLabel, symlogTicks } from '../common'
  import Loading from '../Loading.svelte'

  let { bundle, report }: PanelProps = $props()
  const ps = usePanelState(untrack(() => bundle))
  let points = $state.raw<GofPoint[] | null>(null)
  let metric = $state<'bias' | 'variance' | 'mae' | 'rmse'>(ps.get('metric', 'bias'))
  $effect(() => ps.set('metric', metric))
  $effect(() => {
    bundle.table('trajectories').then((t) => (points = gofPoints(t)))
  })
  const NAMES = { bias: 'bias (mean pred − obs)', variance: 'variance of residuals', mae: 'mean absolute residual', rmse: 'RMSE' }
  const rows = $derived.by(() => {
    if (!points) return []
    return [...new Set(points.map((p) => p.layer))].flatMap((l) => timeFit(points!.filter((p) => p.layer === l)).map((r) => ({ layer: layerLabel(bundle, l), ...r })))
  })
  $effect(() => {
    report.rows = rows
    report.notes = ['Residuals (pred − obs) of the best fit summarised per time point and layer; n differs between times where observations are missing (CSV).']
  })
</script>

{#if !points}<Loading />{:else}
  <label>Measure <select bind:value={metric} data-testid="resid-metric">{#each Object.entries(NAMES) as [k, v]}<option value={k}>{v}</option>{/each}</select></label>
  <Plot zoom="main" height={240} marginLeft={56} marginRight={14} inset={6} grid x={{ type: 'symlog', ticks: symlogTicks(Math.max(1, ...rows.map((r) => r.time))), label: 'Time (min), symlog' }} y={{ label: NAMES[metric] }} color={{ legend: true }}>
    {#if metric === 'bias'}<RuleY y={0} stroke="var(--pkv-ink)" strokeDasharray="4 3" />{/if}
    <Line data={rows} x="time" y={metric} z="layer" stroke="layer" />
    <Dot data={rows} x="time" y={metric} fill="layer" r={3.5} />
  </Plot>
{/if}
