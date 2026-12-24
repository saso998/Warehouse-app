<script lang="ts">
  // Una sezione della scheda: riga con titolo e riassunto, si apre e si chiude toccandola.
  import type { Snippet } from 'svelte';
  import Icona from './Icona.svelte';
  let { icona, titolo, riass = '', aperta = $bindable(false), children }: { icona: string; titolo: string; riass?: string; aperta?: boolean; children: Snippet } = $props();
</script>

<section class:aperta>
  <button type="button" class="riga-sez" aria-expanded={aperta} onclick={() => (aperta = !aperta)}>
    <span class="ic"><Icona n={icona} s={20} /></span><b>{titolo}</b><span class="riass">{aperta ? '' : riass}</span>
    <span class="fr"><Icona n="giu" s={18} /></span>
  </button>
  {#if aperta}<div class="corpo">{@render children()}</div>{/if}
</section>

<style>
  section { background: var(--card); border-radius: 16px; box-shadow: var(--shadow); }
  .riga-sez { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 8px 14px; border: 0; background: none; color: var(--ink); text-align: left; }
  .ic { flex: none; color: var(--accent-text); display: grid; }
  b { flex: none; font-size: 16.5px; font-weight: 650; }
  .riass { flex: 1; min-width: 0; text-align: right; color: var(--ink2); font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fr { flex: none; color: var(--ink3); display: grid; transition: transform .15s; }
  .aperta .fr { transform: rotate(180deg); }
  .corpo { padding: 4px 14px 14px; }
  .corpo > :global(.campo:last-child) { margin-bottom: 0; }
</style>
