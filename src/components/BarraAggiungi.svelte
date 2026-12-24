<script lang="ts">
  // Il campo per aggiungere cose dentro una scatola, un cassetto o su un pannello: sempre in basso, sempre uguale.
  // "viti x 20" o "3 lampadine" diventano nome e quantità. A sinistra si sceglie: oggetto o scatola.
  import { onMount } from 'svelte';
  import Icona from './Icona.svelte';
  import { salvaOggetto, uid } from '../lib/store.svelte';
  import { apriSopra, avvisa } from '../lib/nav.svelte';
  import { leggiQuantita } from '../lib/testo';
  let { scatolaId, vanoId, subito = false, ontesto }: { scatolaId?: string; vanoId?: string; subito?: boolean;
    /** scatola non ancora creata: le cose si tengono in lista */ ontesto?: (t: string) => void } = $props();
  let nuovo = $state(''), tipo = $state<'oggetto' | 'scatola'>('oggetto'), campo = $state<HTMLInputElement>();
  onMount(() => { if (subito) setTimeout(() => campo?.focus(), 250); });
  export function resto() { const t = nuovo.trim(); nuovo = ''; return tipo === 'oggetto' ? t : ''; }
  async function aggiungi() {
    const t = nuovo.trim();
    if (tipo === 'scatola') { nuovo = ''; tipo = 'oggetto'; apriSopra(scatolaId ? { k: 'scatola', dentroScatolaId: scatolaId, scritta: t || undefined } : { k: 'scatola', vanoId, scritta: t || undefined }); return; }
    if (!t) return;
    nuovo = '';
    if (ontesto) ontesto(t);
    else { const { nome, quantita } = leggiQuantita(t); await salvaOggetto({ id: uid(), nome, quantita, scatolaId, vanoId: scatolaId ? undefined : vanoId, aggiornato: Date.now() }); avvisa(`Aggiunto "${nome}"`); }
    campo?.focus();
  }
</script>

<div class="agg">
  {#if !ontesto}
    <div class="tipo" role="radiogroup" aria-label="Cosa aggiungi">
      <button type="button" role="radio" aria-checked={tipo === 'oggetto'} class:on={tipo === 'oggetto'} onclick={() => { tipo = 'oggetto'; campo?.focus(); }}><Icona n="oggetto" s={16} /> Oggetto</button>
      <button type="button" role="radio" aria-checked={tipo === 'scatola'} class:on={tipo === 'scatola'} onclick={() => { tipo = 'scatola'; campo?.focus(); }}><Icona n="scatola" s={16} /> Scatola</button>
    </div>
  {/if}
  <div class="riga-agg">
    <input bind:this={campo} bind:value={nuovo} placeholder={tipo === 'oggetto' ? 'Aggiungi: es. metro, viti x 20' : 'Cosa c\'è scritto sopra? (facoltativo)'} aria-label={tipo === 'oggetto' ? 'Nuovo oggetto' : 'Scritta della nuova scatola'} enterkeyhint="done"
      onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); aggiungi(); } }} />
    {#if tipo === 'oggetto' && !ontesto}<button type="button" class="foto" onclick={() => apriSopra({ k: 'oggetto', scatolaId, vanoId: scatolaId ? undefined : vanoId })} aria-label="Aggiungi con foto e dettagli" title="Con foto e dettagli"><Icona n="foto" s={18} /></button>{/if}
    <button type="button" class="piu" onclick={aggiungi} disabled={tipo === 'oggetto' && !nuovo.trim()} aria-label="Aggiungi"><Icona n="piu" s={22} /></button>
  </div>
</div>

<style>
  .agg { display: flex; flex-direction: column; gap: 8px; }
  .tipo { display: inline-flex; align-self: flex-start; background: var(--fill); border-radius: 10px; padding: 2px; }
  .tipo button { display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; color: var(--ink2); font-size: 14px; font-weight: 600; padding: 6px 12px; border-radius: 8px; }
  .tipo button.on { background: var(--card); color: var(--ink); box-shadow: 0 1px 3px #0000001f; }
  .riga-agg { display: flex; gap: 8px; }
  input { flex: 1; min-width: 0; font-size: 17px; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--ink); outline: 0; }
  input:focus { border-color: var(--accent); }
  .foto, .piu { flex: none; width: 48px; border-radius: 14px; border: 0; display: grid; place-items: center; }
  .foto { width: 42px; background: var(--fill); color: var(--ink2); }
  .piu { background: var(--accent); color: var(--accent-ink); }
  .piu:disabled { background: var(--fill); color: var(--ink3); }
</style>
