<script lang="ts">
  // Le misure, sempre nello stesso ordine: largo, profondo, alto.
  let { l, p, h, onset, unita = 'cm', passo = 1, tipiche, nomi = {} }: {
    l?: number; p?: number | null; h?: number | null; onset: (k: 'l' | 'p' | 'h', v: number | undefined) => void; unita?: string; passo?: number;
    /** misure usate quando non se ne danno altre */ tipiche?: { l: number; p: number; h: number }; nomi?: { l?: string; p?: string; h?: string };
  } = $props();
  const campi = $derived([['l', nomi.l ?? 'Largo', l], ['p', nomi.p ?? 'Profondo', p], ['h', nomi.h ?? 'Alto', h]].filter((c) => c[2] !== null) as ['l' | 'p' | 'h', string, number | undefined][]);
</script>

<div class="misure">
  {#each campi as [k, t, v] (k)}
    <label><small>{t}</small><span><input type="number" inputmode="decimal" step={passo === 1 ? 1 : 'any'} min="0" value={v ?? ''} placeholder={tipiche ? String(tipiche[k]) : ''} onchange={(e) => { const n = Number((e.target as HTMLInputElement).value.replace(',', '.')); onset(k, n > 0 ? n : undefined); }} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} /><i>{unita}</i></span></label>
  {/each}
</div>

<style>
  .misure { display: flex; gap: 8px; }
  label { flex: 1; min-width: 0; background: var(--fill); border-radius: 12px; padding: 7px 10px 6px; }
  small { display: block; font-size: 12.5px; color: var(--ink2); font-weight: 600; }
  span { display: flex; align-items: baseline; gap: 3px; }
  input { flex: 1; width: 100%; min-width: 0; border: 0; background: none; color: var(--ink); font-size: 19px; font-weight: 700; padding: 2px 0; outline: 0; appearance: textfield; -moz-appearance: textfield; }
  input::-webkit-inner-spin-button, input::-webkit-outer-spin-button { appearance: none; margin: 0; }
  i { font-style: normal; color: var(--ink2); font-size: 13px; }
  label:focus-within { box-shadow: 0 0 0 2px var(--accent); }
</style>
