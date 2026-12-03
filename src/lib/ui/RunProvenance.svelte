<script lang="ts">
  import type { LoadedBundle } from '../model/bundle'
  import { download } from '../export/figure'

  let { bundle }: { bundle: LoadedBundle } = $props()
  const FILES = [
    ['provenance/config_resolved.yaml', 'Configuration the run used'],
    ['provenance/command.txt', 'Command'],
    ['provenance/console.log', 'Console log'],
    ['provenance/metadata.json', 'Run metadata (settings, seeds, code)'],
  ] as const
  const LIMIT = 100_000
  const m = $derived(bundle.meta)
  const present = $derived(FILES.filter(([p]) => m.files.some((f) => f.path === p)))
  const others = $derived(m.files.filter((f) => f.kind === 'provenance' && !FILES.some(([p]) => p === f.path)))
  let texts = $state<Record<string, string>>({})
  async function show(path: string) {
    if (texts[path] === undefined) texts[path] = await bundle.text(path)
  }
  const name = (p: string) => p.split('/').pop()!
  async function save(path: string) {
    const prefix = bundle.verifyState === 'verified' ? '' : 'UNVERIFIED_'
    download(`${prefix}${m.bundleId.slice(4, 12)}_${name(path)}`, new Blob([await bundle.source.read(path)]), 'application/octet-stream')
  }
</script>

<section class="prov" aria-label="Run provenance" data-testid="provenance">
  <h2>Run provenance</h2>
  <table aria-label="Inputs of the run">
    <thead><tr><th scope="col">Input</th><th scope="col">Bytes</th><th scope="col">sha256</th><th scope="col">In the bundle</th></tr></thead>
    <tbody>
      {#each m.inputs as i}
        {@const copy = i.path}
        <tr><th scope="row">{i.name}</th><td>{i.bytes ?? 'n/a'}</td><td><code title={i.sha256}>{i.sha256.slice(0, 16)}</code></td><td>{#if copy}<button onclick={() => save(copy)}>Save copy</button>{:else}referenced only{/if}</td></tr>
      {/each}
    </tbody>
  </table>
  {#each present as [path, label] (path)}
    <details ontoggle={(e) => e.currentTarget.open && show(path)} data-file={name(path)}>
      <summary>{label} <code>{name(path)}</code></summary>
      <button onclick={() => save(path)}>Save file</button>
      <!-- text of the bundle, shown as text only -->
      <pre>{texts[path] === undefined ? 'Reading…' : texts[path].length > LIMIT ? `${texts[path].slice(0, LIMIT)}\n… (cut after ${LIMIT} characters; save the file for the rest)` : texts[path]}</pre>
    </details>
  {/each}
  {#if others.length}<p>Other provenance files: {#each others as f}<button class="link" onclick={() => save(f.path)}>{f.path.replace('provenance/', '')}</button> {/each}</p>{/if}
</section>

<style>
  h2 { font-size: var(--pkv-text-md); margin: var(--pkv-space-4) 0 var(--pkv-space-2); }
  table { border-collapse: collapse; font-size: var(--pkv-text-sm); margin-bottom: 8px; }
  th, td { padding: 3px 14px 3px 0; border-bottom: 1px solid var(--pkv-border); text-align: left; }
  details { font-size: var(--pkv-text-sm); margin: 4px 0; }
  summary { cursor: pointer; }
  pre { max-height: 320px; overflow: auto; background: var(--pkv-surface-2); padding: 8px; border-radius: 6px; font-size: var(--pkv-text-xs); white-space: pre-wrap; overflow-wrap: anywhere; }
  p { font-size: var(--pkv-text-sm); }
  .link { border: none; background: none; color: var(--pkv-accent); text-decoration: underline; padding: 0; }
</style>
