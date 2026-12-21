<script lang="ts">
  import { onDestroy } from 'svelte';
  import FotoInput from '../components/FotoInput.svelte';
  import Icona from '../components/Icona.svelte';
  import {
    S, scat, vano, uid, salvaScatolaEFigli, eliminaScatola, primoNumeroLibero, eliminaFoto, salvaOggetto,
  } from '../lib/store.svelte';
  import { chiudi, chiudiTutto, avvisa, chiedi, nav } from '../lib/nav.svelte';
  import { leggiQuantita } from '../lib/testo';
  import SceltaColore from '../components/SceltaColore.svelte';
  import { MATERIALI_PER_FORMA, NOME_MATERIALE } from '../lib/geometria';
  import type { FormaScatola, MaterialeScatola, PosizioneScatola } from '../lib/types';
  let { id, vanoId, dentroScatolaId, posizione, daMondo = false, scritta: scritta0 }: { id?: string; vanoId?: string; dentroScatolaId?: string; posizione?: PosizioneScatola; daMondo?: boolean; scritta?: string } = $props();
  const es = scat(id);
  const genitore = scat(es?.dentroScatolaId ?? dentroScatolaId);

  let numero = $state<number>(es?.numero ?? primoNumeroLibero());
  let scritta = $state(es?.scritta ?? scritta0 ?? '');
  let forma = $state<FormaScatola>(es?.forma === 'sacco' ? 'scatola' : es?.forma ?? 'scatola');
  let sacco = $state(!!es?.sacco || es?.forma === 'sacco');
  let materiale = $state<MaterialeScatola>(es?.materiale ?? 'cartone');
  let colore = $state<string | undefined>(es?.colore && es.colore !== '#c09564' ? es.colore : undefined); // undefined = colore tipico del materiale
  let larghezza = $state<number | undefined>(es?.larghezza);
  let profondita = $state<number | undefined>(es?.profondita);
  let altezza = $state<number | undefined>(es?.altezza);
  let categoria = $state(es?.categoria ?? '');
  let note = $state(es?.note ?? '');
  let fotoId = $state<string | undefined>(es?.fotoId);
  let errore = $state('');
  const fotoIniziale = es?.fotoId;
  let salvato = false;

  const idScatola = es?.id ?? uid();
  const vanoDest = es ? es.vanoId : genitore ? genitore.vanoId : vanoId;
  const sotto = scat(posizione?.sopraId);
  // dove va, in una riga (il posto vero si vede nel 3D)
  const dove = es ? '' : genitore ? `Dentro la scatola ${genitore.numero}` : sotto ? `Sopra la scatola ${sotto.numero}` : vano(vanoDest)?.tipo === 'cassetto' ? 'Nel cassetto' : daMondo ? 'Dove hai toccato' : '';
  // cosa contiene (solo per una scatola nuova): diventano oggetti quando si crea
  let cose = $state<string[]>([]);
  let cosa = $state('');
  function aggiungiCosa() { const t = cosa.trim(); if (t) cose = [...cose, t]; cosa = ''; }
  const FORME: [FormaScatola, string][] = [['scatola', 'Squadrata'], ['cilindro', 'Tonda (cilindro)'], ['cassetta', 'Cassetta'], ['valigetta', 'Valigetta']];
  // i materiali dipendono dalla forma: un sacco è di carta, tela o rafia; una botte è di legno…
  const chiaveMat = $derived(sacco ? 'sacco' : forma);
  const MATERIALI = $derived(MATERIALI_PER_FORMA[chiaveMat] ?? MATERIALI_PER_FORMA.scatola);
  $effect(() => { if (!MATERIALI.includes(materiale)) materiale = MATERIALI[0]; });
  const categorie = $derived([...new Set(S.scatole.map((s) => s.categoria).filter(Boolean))] as string[]);

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    try {
      const nuovoId = idScatola;
      await salvaScatolaEFigli({
        id: nuovoId, numero: Number(numero), scritta: scritta.trim() || undefined,
        vanoId: es ? es.vanoId : genitore ? genitore.vanoId : vanoId,
        dentroScatolaId: es ? es.dentroScatolaId : genitore?.id,
        forma, sacco: sacco || undefined, materiale, colore, larghezza, profondita, altezza,
        categoria: categoria.trim() || undefined, note: note.trim() || undefined, fotoId,
        posizione: es?.posizione ?? posizione, aggiornato: Date.now(),
      });
      // le cose scritte diventano oggetti della scatola ("3 lampadine", "viti x 20" → quantità)
      for (const testo of [...cose, ...(cosa.trim() ? [cosa.trim()] : [])]) {
        const { nome, quantita } = leggiQuantita(testo);
        await salvaOggetto({ id: uid(), nome, quantita, scatolaId: nuovoId, aggiornato: Date.now() });
      }
      salvato = true;
      if (fotoIniziale && fotoIniziale !== fotoId) await eliminaFoto(fotoIniziale);
      chiudi();
      if (!es) { avvisa(`Creata la scatola ${numero}`); if (daMondo) nav.selezione3d = { id: nuovoId }; }
    } catch (err) { errore = (err as Error).message; }
  }
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare la scatola ${es.numero}?`, 'Elimina'))) return;
    try { await eliminaScatola(es.id); salvato = true; chiudiTutto(); avvisa('Scatola eliminata'); }
    catch (err) { errore = (err as Error).message; }
  }
  // Foto scattata ma non salvata: la eliminiamo
  onDestroy(() => { if (!salvato && fotoId && fotoId !== fotoIniziale) eliminaFoto(fotoId); });
</script>

<form onsubmit={salva}>
  <div class="testa">
    <div class="num">{numero || '?'}</div>
    <div class="tt"><h2 class="titolo" style="margin:0">{es ? 'Modifica scatola' : 'Nuova scatola'}</h2>{#if dove}<div class="dove">{dove}</div>{/if}</div>
  </div>
  {#if errore}<div class="errore">{errore}</div>{/if}

  <label class="campo"><span>Scritta sopra la scatola</span><input bind:value={scritta} placeholder="es. Natale, Cavi" /></label>

  {#if !es}
    <div class="campo">
      <span>Cosa contiene</span>
      {#if cose.length}
        <div class="scelte">
          {#each cose as c, i}<button type="button" class="on" onclick={() => (cose = cose.filter((_, k) => k !== i))} aria-label="Togli {c}">{c} <Icona n="x" s={14} /></button>{/each}
        </div>
      {/if}
      <div class="nuova-cosa">
        <input bind:value={cosa} placeholder="Aggiungi: es. 3 lampadine" aria-label="Cosa contiene" enterkeyhint="enter"
          onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); aggiungiCosa(); } }} />
        <button type="button" onclick={aggiungiCosa} disabled={!cosa.trim()} aria-label="Aggiungi"><Icona n="piu" s={20} /></button>
      </div>
    </div>
  {/if}

  <details class="extra">
    <summary>Foto, misure, forma e altro</summary>
    <label class="campo" style="max-width:140px"><span>Numero</span><input type="number" inputmode="numeric" min="1" bind:value={numero} /></label>
    <FotoInput bind:fotoId />
    <div class="riga-campi">
      <label class="campo"><span>Largh. cm</span><input type="number" inputmode="numeric" bind:value={larghezza} /></label>
      <label class="campo"><span>Prof. cm</span><input type="number" inputmode="numeric" bind:value={profondita} /></label>
      <label class="campo"><span>Alt. cm</span><input type="number" inputmode="numeric" bind:value={altezza} /></label>
    </div>
    <div class="campo"><span>Forma</span>
      <div class="scelte">{#each FORME as [f, n]}<button type="button" class:on={forma === f} onclick={() => (forma = f)}>{n}</button>{/each}</div>
        <label style="display:flex;align-items:center;gap:10px;margin-top:10px;font-weight:600"><input type="checkbox" bind:checked={sacco} style="width:22px;height:22px;accent-color:var(--accent)" /> È un sacco (morbido, di qualunque forma)</label>
    </div>
    <div class="campo"><span>Materiale</span>
      <div class="scelte">{#each MATERIALI as m}<button type="button" class:on={materiale === m} onclick={() => (materiale = m)}>{NOME_MATERIALE[chiaveMat]?.[m] ?? m}</button>{/each}</div>
    </div>
    <div class="riga-campi">
      <label class="campo"><span>Categoria</span><input bind:value={categoria} list="categorie" placeholder="es. Elettrico" /></label>
    </div>
    <SceltaColore bind:valore={colore} />
    <datalist id="categorie">{#each categorie as c}<option value={c}></option>{/each}</datalist>
    <label class="campo"><span>Note</span><textarea bind:value={note}></textarea></label>
  </details>

  <div class="azioni">
    <button type="button" class="btn" onclick={chiudi} style="flex:0 1 auto">Annulla</button>
    <button type="submit" class="btn primario">{es ? 'Salva' : 'Crea scatola'}</button>
  </div>
  {#if es}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina scatola</button>{/if}
</form>

<style>
  .testa { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
  .num { flex: none; min-width: 52px; height: 52px; padding: 0 8px; border-radius: 15px; background: var(--accent); color: var(--accent-ink); display: grid; place-items: center; font-size: 24px; font-weight: 800; }
  .tt { min-width: 0; }
  .dove { font-size: 14px; color: var(--ink2); }
  .nuova-cosa { display: flex; gap: 8px; }
  .nuova-cosa input { flex: 1; min-width: 0; }
  .nuova-cosa button { flex: none; width: 50px; border: 0; border-radius: 14px; background: var(--accent); color: var(--accent-ink); display: grid; place-items: center; }
  .nuova-cosa button:disabled { background: var(--fill); color: var(--ink3); }
</style>
