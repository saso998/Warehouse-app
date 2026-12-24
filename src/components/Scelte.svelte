<script lang="ts" generics="T extends string">
  // Una scelta tra poche voci, uguale ovunque.
  let { titolo = '', voci, valore, onscegli, scorri = false }: { titolo?: string; voci: readonly (readonly [T, string])[]; valore?: T; onscegli: (v: T) => void; scorri?: boolean } = $props();
</script>

<div class="campo">{#if titolo}<span>{titolo}</span>{/if}
  <div class="scelte" class:riga={scorri} role="radiogroup" aria-label={titolo || undefined}>
    {#each voci as [k, t] (k)}<button type="button" role="radio" aria-checked={valore === k} class:on={valore === k} onclick={() => onscegli(k)}>{t}</button>{/each}
  </div>
</div>

<style>
  .riga { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 -14px; padding: 2px 14px; }
  .riga::-webkit-scrollbar { display: none; }
  .riga > button { flex: none; }
</style>
