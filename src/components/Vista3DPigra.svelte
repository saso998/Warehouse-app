<script lang="ts">
  // Carica il motore 3D solo quando serve, così l'app si apre subito.
  import type { ComponentProps } from 'svelte';
  import type V from './Vista3D.svelte';
  let props: ComponentProps<typeof V> = $props();
  const caricamento = import('./Vista3D.svelte');
</script>

{#await caricamento}
  <div style="height:{props.altezza ?? '56vh'};display:grid;place-items:center;color:var(--ink2);background:var(--fill);border-radius:12px">Carico il 3D…</div>
{:then M}
  <M.default {...props} />
{:catch}
  <div style="padding:20px;color:var(--danger)">Impossibile caricare il 3D.</div>
{/await}
