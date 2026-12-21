<script lang="ts">
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { salvaFotoDaFile } from '../lib/store.svelte';
  // fotoId: la foto attuale; le foto nuove vengono salvate subito,
  // quelle sostituite vengono eliminate dal chiamante al salvataggio.
  let { fotoId = $bindable(), compatta = false }: { fotoId?: string; compatta?: boolean } = $props();
  let input: HTMLInputElement;
  let caricando = $state(false);
  let errore = $state('');

  async function scelto(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    caricando = true; errore = '';
    try { fotoId = await salvaFotoDaFile(f); }
    catch (err) { errore = (err as Error).message; }
    finally { caricando = false; input.value = ''; }
  }
</script>

{#if compatta}
  <!-- riquadro accanto al nome: tocca per scattare o cambiare -->
  <div class="quadro">
    <button type="button" class="tile" onclick={() => input.click()} disabled={caricando} aria-label={fotoId ? 'Cambia foto' : 'Scatta o scegli foto'}>
      {#if fotoId}<Foto id={fotoId} alt="Foto" />{:else}<Icona n="foto" s={26} /><small>{caricando ? 'Salvo…' : 'Foto'}</small>{/if}
    </button>
    {#if fotoId}<button type="button" class="togli" onclick={() => (fotoId = undefined)}>Togli</button>{/if}
    {#if errore}<div class="errore">{errore}</div>{/if}
  </div>
{:else}
<div class="campo">
  <span>Foto</span>
  {#if fotoId}
    <div class="card"><Foto id={fotoId} grande alt="Foto" /></div>
  {/if}
  <div class="azioni">
    <button type="button" class="btn" onclick={() => input.click()} disabled={caricando}>
      <Icona n="foto" /> {caricando ? 'Salvo…' : fotoId ? 'Cambia foto' : 'Scatta o scegli foto'}
    </button>
    {#if fotoId}
      <button type="button" class="btn pericolo" onclick={() => (fotoId = undefined)}>Togli foto</button>
    {/if}
  </div>
  {#if errore}<div class="errore">{errore}</div>{/if}
</div>
{/if}
<input bind:this={input} type="file" accept="image/*" capture="environment" hidden onchange={scelto} />

<style>
  .quadro { flex: none; display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .tile { width: 92px; height: 92px; border-radius: 18px; border: 0; background: var(--fill); color: var(--ink2); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; overflow: hidden; padding: 0; }
  .tile small { font-size: 12px; font-weight: 600; }
  .tile :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .togli { border: 0; background: none; color: var(--ink2); font-size: 13px; padding: 2px 6px; }
</style>
