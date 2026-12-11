<script lang="ts">
  // Carica il motore 3D solo quando serve.
  import type { ComponentProps } from 'svelte';
  import type M from './Mondo.svelte';
  let props: ComponentProps<typeof M> = $props();
  const caricamento = import('./Mondo.svelte');
</script>

{#await caricamento}
  <div style="height:{props.altezza ?? '70dvh'};display:grid;place-items:center;color:var(--ink2);background:var(--fill);border-radius:24px">Carico il 3D…</div>
{:then C}
  <C.default {...props} />
{:catch}
  <div style="padding:20px;color:var(--danger)">Impossibile caricare il 3D.</div>
{/await}
