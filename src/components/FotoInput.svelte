<script lang="ts">
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { salvaFotoDaFile } from '../lib/store.svelte';
  // fotoId: la foto attuale; le foto nuove vengono salvate subito,
  // quelle sostituite vengono eliminate dal chiamante al salvataggio.
  let { fotoId = $bindable() }: { fotoId?: string } = $props();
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
  <input bind:this={input} type="file" accept="image/*" capture="environment" hidden onchange={scelto} />
</div>
