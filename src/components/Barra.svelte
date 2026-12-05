<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icona from './Icona.svelte';
  import { nav, indietro } from '../lib/nav.svelte';
  let { titolo, sotto = '', azioni }: { titolo: string; sotto?: string; azioni?: Snippet } = $props();
</script>

<header class="barra">
  {#if nav.pila.length > 1}
    <button class="icona-btn" onclick={indietro} aria-label="Indietro"><Icona n="indietro" s={28} /></button>
  {/if}
  <div class="titoli">
    <h1>{titolo}</h1>
    {#if sotto}<div class="sotto">{sotto}</div>{/if}
  </div>
  {@render azioni?.()}
</header>
