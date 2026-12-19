<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import FotoInput from '../components/FotoInput.svelte';
  import { ogg, scat, uid, salvaOggetto, eliminaOggetto, eliminaFoto, soloElenco, magazzinoDi } from '../lib/store.svelte';
  import { chiudi, avvisa, chiedi, apriSopra, nav, tagliaPer } from '../lib/nav.svelte';
  import { FORME_OGGETTO, formaOggetto, COLORI_OGGETTO } from '../lib/geometria';
  import type { Oggetto } from '../lib/types';
  let { id, vanoId, scatolaId, posizione, daMondo = false }: { id?: string; vanoId?: string; scatolaId?: string; posizione?: { x: number; profondita: number }; daMondo?: boolean } = $props();
  const es = ogg(id);

  let nome = $state(es?.nome ?? '');
  let quantita = $state<number | undefined>(es?.quantita);
  // forma e misure contano solo per gli oggetti sciolti su un ripiano (non in scatola né in un cassetto)
  let forma = $state<string | undefined>(es?.forma && FORME_OGGETTO[es.forma] ? es.forma : undefined);
  const mis0 = es?.misure ?? (forma ? FORME_OGGETTO[forma].misure : undefined);
  let mL = $state<number | undefined>(mis0?.l), mP = $state<number | undefined>(mis0?.p), mH = $state<number | undefined>(mis0?.h);
  let sacco = $state(!!es?.sacco);
  let colore = $state<string | undefined>(es?.colore);
  // nei cassetti, sui pannelli e nelle scatole le cose non si disegnano: forma e misure non servono
  const sciolto = !(es ? es.scatolaId : scatolaId) && !soloElenco(es ? es.vanoId : vanoId);
  const fm = $derived(formaOggetto({ forma: forma ?? 'cubo', misure: mL && mP && mH ? { l: mL, p: mP, h: mH } : undefined }));
  function scegliForma(k: string) {
    forma = k;
    // misure tipiche se non sono ancora state date
    if (!mL || !mP || !mH) { const b = FORME_OGGETTO[k].misure; mL = b.l; mP = b.p; mH = b.h; }
  }
  const unaMisura = $derived(forma === 'sfera' || forma === 'cubo');
  const tondo = $derived(forma === 'cilindro' || forma === 'cono');
  let paroleChiave = $state(es?.paroleChiave ?? '');
  let note = $state(es?.note ?? '');
  let fotoId = $state<string | undefined>(es?.fotoId);
  let errore = $state('');
  let aggiunti = $state(0);
  let fotoIniziale = es?.fotoId;
  let salvato = false;
  let campoNome: HTMLInputElement;

  const sc0 = scat(es ? es.scatolaId : scatolaId);

  const idNuovo = es?.id ?? uid();
  async function registra() {
    const idOgg = aggiunti ? uid() : idNuovo;
    await salvaOggetto({
      id: idOgg, nome: nome.trim(), quantita: quantita && quantita > 0 ? Math.round(quantita) : undefined, forma: (forma || undefined) as Oggetto['forma'],
      misure: forma && mL && mL > 0 ? (unaMisura ? { l: Math.round(mL), p: Math.round(mL), h: Math.round(mL) } : { l: Math.round(mL), p: Math.round(tondo ? mL : mP || mL), h: Math.round(mH || mL) }) : undefined,
      sacco: sacco || undefined, colore: colore || undefined, paroleChiave: paroleChiave.trim() || undefined,
      note: note.trim() || undefined, fotoId,
      scatolaId: es ? es.scatolaId : scatolaId, vanoId: es ? es.vanoId : scatolaId ? undefined : vanoId,
      prestito: es?.prestito, posizione: es?.posizione ?? (scatolaId ? undefined : posizione), aggiornato: Date.now(),
    });
    if (fotoIniziale && fotoIniziale !== fotoId) await eliminaFoto(fotoIniziale);
    return idOgg;
  }

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    try {
      const nuovoId = await registra(); salvato = true; chiudi();
      if (!es) { avvisa(`Aggiunto "${nome.trim()}"`); if (daMondo && sciolto) nav.selezione3d = { id: nuovoId }; }
    }
    catch (err) { errore = (err as Error).message; }
  }
  // Per catalogare in fretta una scatola: salva e ricomincia con un modulo vuoto
  async function salvaEAltro() {
    try {
      await registra();
      aggiunti++;
      avvisa(`Aggiunto "${nome.trim()}"`);
      nome = ''; quantita = undefined; paroleChiave = ''; note = ''; fotoId = undefined; fotoIniziale = undefined; errore = '';
      await tick(); campoNome?.focus();
    } catch (err) { errore = (err as Error).message; }
  }
  async function restituito() {
    if (!es) return;
    await salvaOggetto({ ...es, prestito: undefined }); salvato = true; chiudi(); avvisa('Segnato come restituito');
  }
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare "${es.nome}"?`, 'Elimina'))) return;
    try { await eliminaOggetto(es.id); salvato = true; chiudi(); avvisa('Oggetto eliminato'); }
    catch (err) { errore = (err as Error).message; }
  }
  onDestroy(() => { if (!salvato && fotoId && fotoId !== fotoIniziale) eliminaFoto(fotoId); });
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{es ? 'Modifica oggetto' : 'Nuovo oggetto'}</h2>
  {#if errore}<div class="errore">{errore}</div>{/if}
  {#if sc0}<p style="margin:-6px 0 12px;color:var(--ink2);font-size:15px">Nella scatola <b>{sc0.numero}</b>{sc0.scritta ? ` · ${sc0.scritta}` : ''}</p>{/if}
  {#if es?.prestito}
    <div class="banner" style="margin-bottom:12px"><div class="testo">Prestato a <b>{es.prestito.a}</b></div>
      <button type="button" class="btn piccolo scuro" onclick={restituito}>Restituito</button></div>
  {/if}
  {#if aggiunti}<p style="margin:-6px 0 12px;color:var(--ok);font-weight:600">{aggiunti} {aggiunti === 1 ? 'oggetto aggiunto' : 'oggetti aggiunti'} qui</p>{/if}

  <label class="campo"><span>Nome</span><input bind:this={campoNome} bind:value={nome} placeholder="es. Trapano Bosch" autocapitalize="sentences" /></label>
  <label class="campo"><span>Quantità (facoltativa)</span><input type="number" inputmode="numeric" min="1" bind:value={quantita} placeholder="—" style="max-width:140px" /></label>
  <FotoInput bind:fotoId />
  {#if sciolto}
    <div class="campo"><span>Forma e misure (nel 3D)</span>
      {#if !forma}<p class="suggerisci">Per ora è un cubetto di 10 cm. Scegli una forma e scrivi le misure: nel 3D lo riconosci al volo.</p>{/if}
      <div class="scelte">
        {#each Object.entries(FORME_OGGETTO) as [k, f]}<button type="button" class:on={forma === k} onclick={() => scegliForma(k)}>{f.nome}</button>{/each}
      </div>
      {#if forma}
        <div class="misure">
          {#if unaMisura}
            <label><small>{forma === 'sfera' ? 'Diametro' : 'Lato'}</small><input type="number" inputmode="numeric" min="1" bind:value={mL} /><small>cm</small></label>
          {:else}
            <label><small>{tondo ? 'Diametro' : 'Largo'}</small><input type="number" inputmode="numeric" min="1" bind:value={mL} /></label>
            {#if !tondo}<label><small>Profondo</small><input type="number" inputmode="numeric" min="1" bind:value={mP} /></label>{/if}
            <label><small>Alto</small><input type="number" inputmode="numeric" min="1" bind:value={mH} /><small>cm</small></label>
          {/if}
        </div>
        <small class="nota">{fm.misure.l} × {fm.misure.p} × {fm.misure.h} cm</small>
      {/if}
      <label class="interruttore-riga"><input type="checkbox" bind:checked={sacco} /> È un sacco (morbido)</label>
      <span class="sottotitolo">Colore</span>
      <div class="colori">
        <button type="button" class="auto" class:on={!colore} onclick={() => (colore = undefined)}>Auto</button>
        {#each COLORI_OGGETTO as c}<button type="button" class="col" class:on={colore === c} style="background:{c}" onclick={() => (colore = c)} aria-label="Colore {c}"></button>{/each}
      </div>
    </div>
  {/if}
  <!-- cose che servono di rado: chiuse, a meno che non ci sia già scritto qualcosa -->
  <details class="extra" open={!!(es?.paroleChiave || es?.note)}>
    <summary>Parole chiave e note</summary>
    <label class="campo"><span>Parole chiave (aiutano la ricerca)</span><input bind:value={paroleChiave} placeholder="es. avvitatore, utensile, batteria" /></label>
    <label class="campo"><span>Note</span><textarea bind:value={note}></textarea></label>
  </details>

  <div class="azioni">
    <button type="submit" class="btn primario" disabled={!nome.trim()}>Salva</button>
    {#if !es}<button type="button" class="btn scuro" disabled={!nome.trim()} onclick={salvaEAltro}>Salva e aggiungi altro</button>{/if}
  </div>
  <button type="button" class="btn largo" style="margin-top:10px" onclick={chiudi}>{aggiunti ? 'Fatto' : 'Annulla'}</button>
  {#if es}
    <div class="azioni" style="margin-top:8px">
      <button type="button" class="btn" onclick={() => tagliaPer('oggetto', es.id, magazzinoDi(es.id))}>Sposta</button>
      {#if !es.prestito}<button type="button" class="btn" onclick={() => apriSopra({ k: 'prestito', id: es.id })}>Presta</button>{/if}
    </div>
    <button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina oggetto</button>
  {/if}
</form>

<style>
  .suggerisci { margin: 0 0 8px; padding: 10px 12px; border-radius: 12px; background: var(--accent-soft); color: var(--accent-text); font-size: 14px; }
  .misure { display: flex; gap: 8px; margin-top: 10px; }
  .misure label { flex: 1; display: flex; align-items: center; gap: 6px; background: var(--fill); border-radius: 12px; padding: 6px 10px; }
  .misure input { width: 100%; min-width: 0; border: 0; background: transparent; font: inherit; color: var(--ink); padding: 6px 0; }
  .misure small, .nota { color: var(--ink2); font-size: 12px; }
  .sottotitolo { display: block; margin-top: 14px; font-size: 14px; font-weight: 650; color: var(--ink2); }
  .colori { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .colori button { width: 36px; height: 36px; border-radius: 50%; border: 2px solid var(--line); padding: 0; }
  .colori button.on { outline: 3px solid var(--accent); outline-offset: 2px; }
  .colori .auto { width: auto; border-radius: 18px; padding: 0 12px; background: var(--fill); color: var(--ink); font-weight: 650; font-size: 13px; }
  .interruttore-riga { display: flex; align-items: center; gap: 10px; margin-top: 12px; font-weight: 600; }
  .interruttore-riga input { width: 22px; height: 22px; accent-color: var(--accent); }
</style>
