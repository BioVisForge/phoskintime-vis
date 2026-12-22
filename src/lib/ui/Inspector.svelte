<script lang="ts">
  import { commitLabel } from '../model/commit'
  import { provenanceRows } from '../model/provenance'
  import { app } from './state.svelte'
  import { PANELS } from '../panels/registry'
  import { networkByReference, networkReferencePath, parseNetworkReference, removedLines, type NetworkReference } from '../model/study'

  const b = $derived(app.active)
  const m = $derived(b?.meta)
  const vstate = $derived(b?.verifyState ?? '')
  const panel = $derived(PANELS.find((p) => p.id === app.focusPanel) ?? null)
  let openIssue = $state<string | null>(null)
  const source = $derived(provenanceRows(m?.provenance ?? null))
  /** 1.3 provenance labels in PhosKinTime's order; others after them */
  const VP_ORDER = ['fitted', 'from_tool', 'from_run', 'literature', 'estimate', 'placeholder', 'prior_draw', 'derived']
  const valueProv = $derived(
    m?.valueProvenance ? Object.entries(m.valueProvenance).sort(([a], [b]) => (VP_ORDER.indexOf(a) + 1 || 99) - (VP_ORDER.indexOf(b) + 1 || 99)) : [],
  )
  const petab = $derived(m ? m.files.filter((f) => f.kind === 'petab').map((f) => f.path) : [])
  // 1.7: a network stored by reference; its build command is in network_reference.json (provenance/study/...)
  let reference = $state<{ path: string; ref: NetworkReference | null; error: string | null } | null>(null)
  $effect(() => {
    const bb = b
    reference = null
    if (!bb || !networkByReference(bb.meta)) return
    const path = networkReferencePath(bb.meta)
    if (!path) { reference = { path: '', ref: null, error: 'network_reference.json is not listed in this bundle' }; return }
    bb.text(path).then(
      (t) => { if (app.active === bb) reference = { path, ref: parseNetworkReference(t), error: null } },
      (e) => { if (app.active === bb) reference = { path, ref: null, error: String(e?.message ?? e) } },
    )
  })
  const issueUrl = (commit: string) => `https://github.com/bibymaths/phoskintime/blob/${commit}/KNOWN_ISSUES.md`
</script>

<aside id="inspector" class="insp" class:closed={!app.inspectorOpen} aria-label="Inspector">
  {#if b && m}
    <section data-testid="bundle-header">
      <h2>Run</h2>
      <p class="badge" class:ok={vstate === 'verified'} class:bad={vstate !== 'verified'} data-testid="verify-badge" data-state={vstate} role="status">
        {vstate === 'verified' ? '✔ verified' : `✖ unverified: ${b.problems.length} problem(s)`}
      </p>
      <dl>
        <dt>bundle_id</dt><dd><code data-testid="bundle-id">{m.bundleId}</code></dd>
        <dt>PhosKinTime</dt><dd>{m.phoskintimeVersion}</dd>
        <dt>commit</dt><dd><code title={commitLabel(m)}>{m.gitCommit ? m.gitCommit.slice(0, 10) : commitLabel(m, true)}</code>{m.gitBranch ? ` (${m.gitBranch})` : ''}</dd>
        <dt>workflow</dt><dd>{m.workflows.join(', ')}</dd>
        <dt>model</dt><dd>{m.modelId}{m.modelVariant ? ` / ${m.modelVariant}` : ''}</dd>
        <dt>config</dt><dd><code title={m.configSha256}>{m.configSha256.slice(0, 12)}</code></dd>
        <dt>schema</dt><dd>{m.schemaVersion}{b.draft ? ' (DRAFT contract)' : b.contract !== m.schemaVersion ? ` (checked as ${b.contract})` : ''}</dd>
        {#if m.doi}<dt>DOI</dt><dd><a href={`https://doi.org/${m.doi}`} target="_blank" rel="noreferrer">{m.doi}</a></dd>{/if}
        {#if m.files.some((f) => f.path === 'provenance/model/model.xml')}<dt>fitted model</dt><dd><code>provenance/model/model.xml</code> (SBML)</dd>{/if}
        {#if m.inputStrictness}<dt>input checks</dt><dd data-testid="input-strictness">{m.inputStrictness}</dd>{/if}
        {#if m.fitted === false}<dt>fit</dt><dd data-testid="unfitted">model without data: values given, not fitted</dd>{/if}
        {#if m.observations !== null}<dt>observations</dt><dd data-testid="observations">{m.observations}</dd>{/if}
        {#if m.initialState}<dt>initial state</dt><dd>{m.initialState.policy === 'per_layer' ? 'per layer' : (m.initialState.policy ?? 'n/a')}{m.initialState.maxPhoFrac !== null ? `, max phospho fraction ${m.initialState.maxPhoFrac}` : ''}</dd>{/if}
        {#if m.conditions.length}<dt>conditions</dt><dd data-testid="conditions">{m.conditions.map((c) => c.id).join(', ')}</dd>{/if}
        {#if m.portablePaths}<dt>paths</dt><dd>portable (relative to the project folder)</dd>{/if}
      </dl>
      {#if b.problems.length}<ul class="mismatch" data-testid="mismatch-list">{#each b.problems.slice(0, 20) as p}<li>{p.message}</li>{/each}</ul>{/if}
    </section>
    {#if valueProv.length || m.removedParameters.length}
      <section data-testid="parameter-values">
        <h2>Parameter values</h2>
        {#if valueProv.length}<dl>{#each valueProv as [label, count]}<dt>{label}</dt><dd>{count}</dd>{/each}</dl>{/if}
        {#if (m.valueProvenance?.placeholder ?? 0) > 0}<p class="warn" data-testid="placeholder-warning">{m.valueProvenance?.placeholder} parameter value{m.valueProvenance?.placeholder === 1 ? ' is a placeholder' : 's are placeholders'}: not estimated and not taken from a source.</p>{/if}
        {#each removedLines(m) as line}<p class="dim" data-testid="removed-parameter">{line}</p>{/each}
        {#if m.removedParameters.length}<p class="dim">Removed groups are not estimated and not counted as fitted.</p>{/if}
      </section>
    {/if}
    {#if m.modelInputs.length || m.conservationLaws || m.steadyStateMethod || m.forms || m.statePatterns !== null || petab.length}
      <section data-testid="model-facts">
        <h2>Model</h2>
        <dl>
          {#if m.steadyStateMethod}<dt>steady state</dt><dd>{m.steadyStateMethod}</dd>{/if}
          {#if m.conservationLaws}<dt>conservation laws</dt><dd data-testid="conservation-laws">{m.conservationLaws.length}</dd>{/if}
          {#if m.forms}<dt>forms</dt><dd data-testid="forms">{m.forms.sets ?? 'n/a'}{m.forms.count !== null ? `, ${m.forms.count}` : ''}{m.forms.idScheme ? ` (${m.forms.idScheme})` : ''}</dd>{/if}
          {#if m.statePatterns !== null}<dt>State series</dt><dd data-testid="state-patterns">{m.statePatterns}</dd>{/if}
          {#each m.modelInputs as mi}<dt>prescribed input</dt><dd data-testid="model-input"><code>{mi.id}</code>{mi.per ? ` per ${mi.per}` : ''}{mi.kind ? `, ${mi.kind}` : ''}{mi.value ? `: ${mi.value}` : ''}{mi.source ? ` (${mi.source})` : ''}</dd>{/each}
        </dl>
        {#if m.conservationLaws?.length}<ul class="laws">{#each m.conservationLaws as law}<li><code>{Object.entries(law).map(([k, v]) => `${v === 1 ? '' : `${v}·`}${k}`).join(' + ')}</code></li>{/each}</ul>{/if}
        {#if m.modelInputs.length}<p class="dim">Prescribed inputs are model inputs, never observations.</p>{/if}
        {#if petab.length}<p class="dim" data-testid="petab-files">Files: PEtab problem ({petab.length} files, not decoded): {[...new Set(petab.map((p) => p.split('/').slice(0, 2).join('/')))].join(', ')}</p>{/if}
      </section>
    {/if}
    {#if m.study}
      <section data-testid="study">
        <h2>Study</h2>
        <dl>
          <dt>name</dt><dd>{m.study.name ?? 'n/a'}{m.study.label ? ` (${m.study.label})` : ''}</dd>
          {#if m.study.mechanism}<dt>mechanism</dt><dd><code>{m.study.mechanism}</code></dd>{/if}
          {#if m.study.data}<dt>data</dt><dd><code>{m.study.data}</code></dd>{/if}
          {#if m.study.network}<dt>network</dt><dd><code>{m.study.network}</code>{m.study.networkStorage === 'reference' ? ', stored by reference' : ''}</dd>{/if}
        </dl>
        {#if networkByReference(m)}
          <p class="warn" data-testid="network-reference-notice">Network stored by reference: not in this bundle. Its tables and the engine’s copies of the edges are left out; their sha256 are kept.</p>
          {#if reference?.ref}
            <dl data-testid="network-reference-record">
              {#if reference.ref.build}<dt>build</dt><dd><code data-testid="network-build">{reference.ref.build}</code></dd>{/if}
              {#if reference.ref.ptmweaveVersion}<dt>ptmweave</dt><dd>{reference.ref.ptmweaveVersion}</dd>{/if}
              {#each Object.entries(reference.ref.licences) as [k, v]}<dt>licence</dt><dd>{k}: {v}</dd>{/each}
              <dt>record</dt><dd><code>{reference.path}</code></dd>
            </dl>
            <p class="dim">The command is shown, never run.</p>
          {:else if reference?.error}<p class="dim">{reference.error}</p>{/if}
        {/if}
        {#if Object.keys(m.study.filesSha256).length}
          <details><summary>Study folder: {Object.keys(m.study.filesSha256).length} files (sha256)</summary>
            <dl class="sha">{#each Object.entries(m.study.filesSha256) as [f, h]}<dt><code>{f}</code></dt><dd><code title={h}>{h.slice(0, 12)}</code></dd>{/each}</dl>
          </details>
        {/if}
      </section>
    {/if}
    {#if m.latentTfs?.tfs.length}
      <section data-testid="latent-tfs">
        <h2>Latent TFs</h2>
        {#each m.latentTfs.tfs as t}<p><b>{t.tf}</b>, {m.latentTfs.label}{t.knots !== null ? `, ${t.knots} knots` : ''}{t.targets.length ? `; informed by its targets ${t.targets.join(', ')}` : ''}</p>{/each}
        <p class="dim">No data: the TF's activity is a fitted curve. Its curves and bands are in the run folder (latent_tfs/), not in the bundle.</p>
      </section>
    {/if}
    {#if source.length}
      <section data-testid="source-provenance">
        <h2>Source data</h2>
        <p class="dim">As the run's config recorded it ([provenance]); shown as text, nothing is fetched.</p>
        <dl>{#each source as r}<dt title={r.key}>{r.label}</dt><dd data-key={r.key}>{r.value}</dd>{/each}</dl>
      </section>
    {/if}
    <section>
      <h2>Known issues</h2>
      {#if m.knownIssuesOpen && m.knownIssuesOpen.length}
        <p class="chip" data-testid="issues-chip">⚠ produced with open issues:
          {#each m.knownIssuesOpen as k, i}<button class="link" aria-expanded={openIssue === k.id} onclick={() => (openIssue = openIssue === k.id ? null : k.id)}>{k.id}</button>{i < m.knownIssuesOpen.length - 1 ? ', ' : ''}{/each}
        </p>
        {#if openIssue}
          {@const k = m.knownIssuesOpen.find((x) => x.id === openIssue)}
          <p class="issue" data-testid="issue-text"><b>{k?.id}</b> {k?.severity ? `[${k.severity}]` : ''} {k?.status ?? ''}: {k?.text ?? k?.title ?? 'No text bundled; see the link.'}</p>
        {/if}
        {#if m.knownIssuesSource?.commit}<a href={issueUrl(m.knownIssuesSource.commit)} target="_blank" rel="noreferrer">KNOWN_ISSUES.md @ {m.knownIssuesSource.commit.slice(0, 7)}</a>{/if}
      {:else if m.knownIssuesOpen === null}
        <p class="dim">Not recorded in this bundle.</p>
      {:else}<p class="dim">None open.</p>{/if}
    </section>
    {#if m.warnings.length || b.notices.length || b.warnings.length}
      <section>
        <h2>Warnings</h2>
        {#each m.warnings as w}<p class="warn">{w.code ? `[${w.code}] ` : ''}{w.message}{w.issue ? ` (${w.issue})` : ''}</p>{/each}
        {#each [...b.warnings, ...b.notices] as n}<p class="dim">{n}</p>{/each}
      </section>
    {/if}
    {#if panel}
      <section aria-live="polite">
        <h2>Panel: {panel.title}</h2>
        <p>{panel.description}</p>
        <dl>
          <dt>tables</dt><dd>{panel.requires.map((r) => r.table).join(', ') || '—'}{panel.arrays?.length ? `; arrays ${panel.arrays.join(', ')}` : ''}</dd>
          <dt>parity</dt><dd>{#if panel.parity}<code>{panel.parity.fn}</code> <code>{panel.parity.file}:{panel.parity.line}</code> @ <code>{panel.parity.commit.slice(0, 7)}</code>{:else}viewer extra{/if}</dd>
          <dt>coverage</dt><dd>{panel.coverage}</dd>
          <dt>patterns</dt><dd>{panel.patterns.join(', ') || 'none'}</dd>
        </dl>
      </section>
    {/if}
  {:else}
    <p class="dim">Open a bundle to see its provenance.</p>
  {/if}
</aside>

<style>
  .insp { grid-area: insp; background: var(--pkv-surface); border-left: 1px solid var(--pkv-border); padding: var(--pkv-space-3) var(--pkv-space-4); overflow-y: auto; width: 300px; font-size: var(--pkv-text-sm); }
  .insp.closed { display: none; }
  h2 { font-size: var(--pkv-text-sm); font-weight: 650; color: var(--pkv-ink); margin: var(--pkv-space-4) 0 6px; }
  section:first-child h2 { margin-top: 0; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 3px 10px; margin: 0; }
  dt { color: var(--pkv-ink-2); }
  dd { margin: 0; overflow-wrap: anywhere; }
  .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; background: var(--pkv-surface-2); font-weight: 600; margin: 0 0 8px; }
  .ok { background: var(--pkv-ok-bg); color: var(--pkv-ok-ink); } .bad { background: var(--pkv-bad-bg); color: var(--pkv-bad-ink); }
  .chip { background: var(--pkv-warn-bg); color: var(--pkv-warn-ink); border: 1px solid var(--pkv-warn-border); border-radius: 8px; padding: 4px 8px; margin: 0 0 6px; }
  .link { border: none; background: none; color: inherit; text-decoration: underline; padding: 0; font-weight: 600; }
  .issue { background: var(--pkv-surface-2); border-left: 3px solid var(--pkv-warn-border); padding: 4px 8px; }
  .warn { background: var(--pkv-warn-bg); color: var(--pkv-warn-ink); padding: 4px 8px; border-radius: 4px; }
  .mismatch { background: var(--pkv-bad-bg); color: var(--pkv-bad-ink); padding: 4px 8px 4px 22px; border-radius: 4px; overflow-wrap: anywhere; }
  .dim { color: var(--pkv-ink-2); }
  .laws { margin: 4px 0; padding-left: 18px; }
  .sha { margin-top: 4px; }
  details summary { cursor: pointer; color: var(--pkv-ink-2); }
</style>
