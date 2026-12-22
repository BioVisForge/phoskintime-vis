<script lang="ts">
  import { tick, untrack } from 'svelte'
  import type { LoadedBundle } from '../model/bundle'
  import { app, SECTIONS } from './state.svelte'
  import { PANELS } from '../panels/registry'
  import PanelCard from '../panels/PanelCard.svelte'
  import { openExport } from '../export/actions'
  import { NETWORK_BY_REFERENCE, networkByReference, removedLines } from '../model/study'

  let { bundle }: { bundle: LoadedBundle } = $props()
  // remounted (App.svelte) when the condition changes: panels read the tables of this one condition
  untrack(() => bundle.setCondition(app.ctx.condition))
  const section = $derived(SECTIONS.find((s) => s.id === app.route.section)!)
  const panels = $derived(
    PANELS.filter((p) => p.topic === app.route.section && (p.workflow === 'any' || bundle.meta.workflows.includes(p.workflow)) && (!app.workflowFilter.length || p.workflow === 'any' || app.workflowFilter.includes(p.workflow)) && (!app.route.params.only || p.id === app.route.params.only)),
  )
  // schema 1.7, per section: a network stored by reference; parameter groups removed for having no effect; latent TFs
  const notes = $derived.by(() => {
    const m = bundle.meta, s = app.route.section, out: { id: string; text: string }[] = []
    if (s === 'network' && networkByReference(m)) out.push({ id: 'network-reference', text: NETWORK_BY_REFERENCE })
    if (s === 'parameters') for (const line of removedLines(m)) out.push({ id: 'removed-parameter', text: `${line}. Not estimated, and not counted as fitted.` })
    if ((s === 'network' || s === 'dynamics') && m.latentTfs?.tfs.length)
      out.push({ id: 'latent-tfs', text: `${m.latentTfs.tfs.map((t) => t.tf).join(', ')}: ${m.latentTfs.label}. No data; the activity is a fitted curve, informed by ${m.latentTfs.tfs.length === 1 ? 'its' : 'their'} targets.` })
    return out
  })
  // deep link: scroll the requested panel into view
  $effect(() => {
    const id = app.route.panel
    if (!id) return
    tick().then(() => document.getElementById(`panel-${id}`)?.scrollIntoView({ block: 'start' }))
  })
</script>

<header class="sh">
  <h1>{section.label}</h1>
  <p>{section.hint}</p>
  <button onclick={() => openExport(panels.map((p) => p.id))} disabled={!panels.length}>Export section…</button>
</header>
{#each notes as n}<p class="note" data-testid={`section-note-${n.id}`}>{n.text}</p>{/each}
{#if !panels.length}
  <p class="empty">No panels in this section for a {bundle.meta.workflows.join('/')} bundle{app.workflowFilter.length ? ' with the current workflow filter' : ''}.</p>
{/if}
{#each panels as def (def.id + bundle.meta.bundleId)}<PanelCard {def} {bundle} />{/each}

<style>
  .sh { display: flex; align-items: baseline; gap: var(--pkv-space-3); flex-wrap: wrap; margin-bottom: var(--pkv-space-3); }
  h1 { font-size: 1.35rem; margin: 0; letter-spacing: -0.01em; }
  .sh p { margin: 0; color: var(--pkv-ink-2); font-size: var(--pkv-text-sm); flex: 1; }
  .empty { color: var(--pkv-ink-2); }
  .note { background: var(--pkv-warn-bg); border: 1px solid var(--pkv-warn-border); color: var(--pkv-warn-ink); border-radius: 8px; padding: 6px 10px; margin: 0 0 var(--pkv-space-3); font-size: var(--pkv-text-sm); }
</style>
