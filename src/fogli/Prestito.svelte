<script lang="ts">
  import { S, ogg, salvaOggetto } from '../lib/store.svelte';
  import { chiudi, avvisa } from '../lib/nav.svelte';
  let { id }: { id: string } = $props();
  const o = ogg(id);
  let a = $state('');
  let data = $state(new Date().toISOString().slice(0, 10));
  let errore = $state('');
  // Nomi già usati in passato, per scriverli più in fretta
  const nomi = [...new Set(S.oggetti.map((x) => x.prestito?.a).filter(Boolean))] as string[];

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    if (!o || !a.trim()) { errore = 'Scrivi a chi lo hai prestato.'; return; }
    try { await salvaOggetto({ ...o, prestito: { a: a.trim(), data } }); chiudi(); avvisa(`Prestato a ${a.trim()}`); }
    catch (err) { errore = (err as Error).message; }
  }
</script>

<form onsubmit={salva}>
  <h2 class="titolo">Presta "{o?.nome}"</h2>
  {#if errore}<div class="errore">{errore}</div>{/if}
  <label class="campo"><span>A chi</span><input bind:value={a} list="nomi-prestito" placeholder="es. Marco" /></label>
  <datalist id="nomi-prestito">{#each nomi as n}<option value={n}></option>{/each}</datalist>
  <label class="campo"><span>Quando</span><input type="date" bind:value={data} /></label>
  <div class="azioni">
    <button type="submit" class="btn primario">Segna come prestato</button>
    <button type="button" class="btn" onclick={chiudi}>Annulla</button>
  </div>
</form>
