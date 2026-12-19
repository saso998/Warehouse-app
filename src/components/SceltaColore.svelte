<script lang="ts">
  // Scelta del colore, uguale ovunque (scatole, oggetti, mobili, elementi):
  // "Auto" lascia il colore tipico di quella cosa, altrimenti uno della tavolozza.
  import { COLORI } from '../lib/geometria';
  let { valore = $bindable(), etichetta = 'Colore' }: { valore?: string; etichetta?: string } = $props();
</script>

<div class="campo">
  <span>{etichetta}</span>
  <div class="colori">
    <button type="button" class="auto" class:on={!valore} onclick={() => (valore = undefined)}>Auto</button>
    {#each COLORI as c}<button type="button" class:on={valore === c} style="background:{c}" onclick={() => (valore = c)} aria-label="Colore {c}"></button>{/each}
  </div>
</div>

<style>
  .colori { display: flex; flex-wrap: wrap; gap: 8px; }
  .colori button { width: 36px; height: 36px; border-radius: 50%; border: 2px solid var(--line); padding: 0; }
  .colori button.on { outline: 3px solid var(--accent); outline-offset: 2px; }
  .colori .auto { width: auto; border-radius: 18px; padding: 0 14px; background: var(--fill); color: var(--ink); font-weight: 650; font-size: 14px; }
</style>
