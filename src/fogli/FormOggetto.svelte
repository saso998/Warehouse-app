<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import FotoInput from '../components/FotoInput.svelte';
  import { ogg, scat, uid, salvaOggetto, eliminaOggetto, eliminaFoto, soloElenco, magazzinoDi, vano, mob, doveBreve } from '../lib/store.svelte';
  import { chiudi, avvisa, chiedi, apriSopra, nav, tagliaPer } from '../lib/nav.svelte';
  import { FORME_OGGETTO, formaOggetto } from '../lib/geometria';
  import SceltaColore from '../components/SceltaColore.svelte';
  import { CATALOGO, CATEGORIE, cercaModelli, cercabilePredefinito, type Categoria } from '../lib/catalogo';
  import type { Oggetto } from '../lib/types';
  let { id, vanoId, scatolaId, posizione, daMondo = false }: { id?: string; vanoId?: string; scatolaId?: string; posizione?: { x: number; profondita: number }; daMondo?: boolean } = $props();
  const es = ogg(id);

  let nome = $state(es?.nome ?? '');
  let quantita = $state<number | undefined>(es?.quantita);
  // forma e misure contano solo per gli oggetti sciolti su un ripiano (non in scatola né in un cassetto)
  let forma = $state<string | undefined>(es?.forma && FORME_OGGETTO[es.forma] ? es.forma : undefined);
  // oppure un oggetto del catalogo (tosaerba, bici, gomma…), con le sue misure (anche cambiate)
  let modello = $state<string | undefined>(es?.modello && CATALOGO[es.modello] ? es.modello : undefined);
  const mod = $derived(modello ? CATALOGO[modello] : undefined);
  const mis0 = es?.misure ?? (modello ? CATALOGO[modello] : forma ? FORME_OGGETTO[forma].misure : undefined);
  let mL = $state<number | undefined>(mis0?.l), mP = $state<number | undefined>(mis0?.p), mH = $state<number | undefined>(mis0?.h);
  let sacco = $state(!!es?.sacco);
  let colore = $state<string | undefined>(es?.colore);
  // nei cassetti, sui pannelli e nelle scatole le cose non si disegnano: forma e misure non servono
  const sciolto = !(es ? es.scatolaId : scatolaId) && !soloElenco(es ? es.vanoId : vanoId);
  const fm = $derived(formaOggetto({ forma: forma ?? 'cubo', misure: mL && mP && mH ? { l: mL, p: mP, h: mH } : undefined }));
  function scegliForma(k: string) {
    // da un oggetto del catalogo a una forma base: si ripartono dalle misure tipiche
    if (modello) { modello = undefined; mL = mP = mH = undefined; }
    forma = k;
    // misure tipiche se non sono ancora state date
    if (!mL || !mP || !mH) { const b = FORME_OGGETTO[k].misure; mL = b.l; mP = b.p; mH = b.h; }
  }
  // ---- catalogo ----
  let cercaCat = $state('');
  let categoria = $state<Categoria | 'forme' | undefined>(es?.forma && !es.modello ? 'forme' : undefined);
  let tutti = $state(false);
  const trovati = $derived(cercaModelli(cercaCat, cercaCat.trim() ? undefined : categoria === 'forme' ? undefined : categoria));
  const mostrati = $derived(tutti || cercaCat.trim() ? trovati.slice(0, 120) : trovati.slice(0, 18));
  function scegliModello(k: string) {
    const m = CATALOGO[k], prima = mod;
    // il nome: quello del catalogo, se non ne è già stato scritto un altro
    if (!nome.trim() || nome.trim() === prima?.nome) nome = m.nome;
    modello = k; forma = undefined; sacco = false;
    mL = m.l; mP = m.p; mH = m.h;
    if (aTerra) quota = m.quota;
    if (!cercaToccato) cercabile = m.cerca;
    cercaCat = ''; tutti = false;
  }
  function togliModello() { modello = undefined; mL = mP = mH = undefined; quota = undefined; if (!cercaToccato) cercabile = true; categoria = undefined; }
  // ---- nella ricerca? ----
  let cercabile = $state(es?.cercabile ?? cercabilePredefinito(es?.modello));
  let cercaToccato = es?.cercabile != null;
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
  // "Aspetto nel 3D" aperto solo per un oggetto nuovo: dopo resta come l'utente lo lascia
  const aspettoAperto = !es;
  // a terra (o appeso al muro): si può dire a che altezza sta (caldaia, quadro elettrico…)
  const aTerra = !(es ? es.scatolaId : scatolaId) && mob(vano(es ? es.vanoId : vanoId)?.mobileId)?.tipo === 'pavimento';
  let quota = $state<number | undefined>(es?.quota);

  const idNuovo = es?.id ?? uid();
  async function registra() {
    const idOgg = aggiunti ? uid() : idNuovo;
    await salvaOggetto({
      id: idOgg, nome: nome.trim(), quantita: quantita && quantita > 0 ? Math.round(quantita) : undefined, forma: (modello ? undefined : forma || undefined) as Oggetto['forma'],
      modello,
      misure: modello ? { l: Math.max(1, Math.round(mL || mod!.l)), p: Math.max(1, Math.round(mP || mod!.p)), h: Math.max(1, Math.round(mH || mod!.h)) }
        : forma && mL && mL > 0 ? (unaMisura ? { l: Math.round(mL), p: Math.round(mL), h: Math.round(mL) } : { l: Math.round(mL), p: Math.round(tondo ? mL : mP || mL), h: Math.round(mH || mL) }) : undefined,
      quota: aTerra && quota && quota > 0 ? Math.round(quota) : undefined,
      cercabile: cercabile === cercabilePredefinito(modello) ? undefined : cercabile,
      rotazione: es?.rotazione, rotX: es?.rotX, rotZ: es?.rotZ,
      sacco: !modello && sacco ? true : undefined, colore: colore || undefined, paroleChiave: paroleChiave.trim() || undefined,
      note: note.trim() || undefined, fotoId,
      scatolaId: es ? es.scatolaId : scatolaId, vanoId: es ? es.vanoId : scatolaId ? undefined : vanoId,
      posizione: es?.posizione ?? (scatolaId ? undefined : posizione), aggiornato: Date.now(),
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
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare "${es.nome}"?`, 'Elimina'))) return;
    try { await eliminaOggetto(es.id); salvato = true; chiudi(); avvisa('Oggetto eliminato'); }
    catch (err) { errore = (err as Error).message; }
  }
  onDestroy(() => { if (!salvato && fotoId && fotoId !== fotoIniziale) eliminaFoto(fotoId); });
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{es ? 'Oggetto' : 'Nuovo oggetto'}</h2>
  {#if errore}<div class="errore">{errore}</div>{/if}
  {#if aggiunti}<p style="margin:-6px 0 12px;color:var(--ok);font-weight:600">{aggiunti} {aggiunti === 1 ? 'oggetto aggiunto' : 'oggetti aggiunti'} qui</p>{/if}

  <!-- quello che conta: foto, nome, quantità -->
  <div class="testa-ogg">
    <FotoInput bind:fotoId compatta />
    <div class="nome-qta">
      <input class="nome" bind:this={campoNome} bind:value={nome} placeholder="es. Trapano Bosch" autocapitalize="sentences" aria-label="Nome" />
      <div class="qta"><span>Quantità</span>
        <button type="button" aria-label="Meno" onclick={() => (quantita = quantita && quantita > 2 ? quantita - 1 : undefined)}>−</button>
        <b>{quantita ?? 1}</b>
        <button type="button" aria-label="Più" onclick={() => (quantita = (quantita ?? 1) + 1)}>+</button>
      </div>
    </div>
  </div>

  <!-- dove sta: si legge, non si compila -->
  {#if es || sc0}
    <div class="riga-dove">
      <div class="dove-t"><small>DOVE</small><span>{es ? doveBreve(es.id) : `Nella scatola ${sc0!.numero}${sc0!.scritta ? ` · ${sc0!.scritta}` : ''}`}</span></div>
      {#if es}<button type="button" class="btn piccolo" onclick={() => tagliaPer('oggetto', es.id, magazzinoDi(es.id))}>Sposta</button>{/if}
    </div>
  {/if}

  <label class="campo"><span>Note</span><textarea bind:value={note} placeholder="es. olio cambiato a marzo"></textarea></label>

  <!-- aspetto nel 3D: si sceglie una volta, poi resta chiuso -->
  {#if sciolto}
    <details class="extra" open={aspettoAperto}>
      <summary>Aspetto nel 3D <span class="riass">{mod ? mod.nome : forma ? FORME_OGGETTO[forma].nome : 'cubetto di 10 cm'}</span></summary>
    <div class="campo"><span>Cos'è</span>
      {#if mod}
        <div class="scelto"><b>{mod.nome}</b><button type="button" class="btn piccolo" onclick={togliModello}>Cambia</button></div>
        <div class="misure">
          <label><small>Largo</small><input type="number" inputmode="numeric" min="1" bind:value={mL} /></label>
          <label><small>Profondo</small><input type="number" inputmode="numeric" min="1" bind:value={mP} /></label>
          <label><small>Alto</small><input type="number" inputmode="numeric" min="1" bind:value={mH} /><small>cm</small></label>
        </div>
        <small class="nota">Misure tipiche {mod.l} × {mod.p} × {mod.h} cm: cambiale come vuoi, anche una sola (es. solo la lunghezza).</small>
      {:else}
        {#if !forma}<p class="suggerisci">Cerca cos'è (tosaerba, gomma, scopa…) o scegli una forma: nel 3D lo riconosci al volo.</p>{/if}
        <input class="cerca-cat" type="search" bind:value={cercaCat} placeholder="Cerca: zappa, tubo, damigiana, gomma…" aria-label="Cerca nel catalogo" />
        {#if !cercaCat.trim()}
          <div class="scelte scorri cat">
            {#each CATEGORIE as c}<button type="button" class:on={categoria === c.k} onclick={() => { categoria = categoria === c.k ? undefined : c.k; tutti = false; }}>{c.nome}</button>{/each}
            <button type="button" class:on={categoria === 'forme'} onclick={() => (categoria = categoria === 'forme' ? undefined : 'forme')}>Forme base</button>
          </div>
        {/if}
        {#if categoria === 'forme' && !cercaCat.trim()}
          <div class="scelte">
            {#each Object.entries(FORME_OGGETTO) as [k, f]}<button type="button" class:on={forma === k} onclick={() => scegliForma(k)}>{f.nome}</button>{/each}
          </div>
        {:else if categoria || cercaCat.trim()}
          <div class="modelli">
            {#each mostrati as x (x.k)}<button type="button" onclick={() => scegliModello(x.k)}>{x.nome}</button>{/each}
            {#if !mostrati.length}<p class="nota">Non c'è: usa una forma base (sotto "Forme base") e dagli il nome che vuoi.</p>{/if}
            {#if mostrati.length < trovati.length}<button type="button" class="altri" onclick={() => (tutti = true)}>Altri {trovati.length - mostrati.length}…</button>{/if}
          </div>
        {/if}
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
          <small class="nota">{FORME_OGGETTO[forma].nome}: {fm.misure.l} × {fm.misure.p} × {fm.misure.h} cm</small>
          <label class="interruttore-riga"><input type="checkbox" bind:checked={sacco} /> È un sacco (morbido)</label>
        {/if}
      {/if}
      {#if aTerra && (mod?.quota || quota)}
        <label class="campo" style="margin-top:12px"><span>Appeso al muro a (cm da terra)</span><input type="number" inputmode="numeric" min="0" bind:value={quota} style="max-width:140px" /></label>
      {/if}
      <SceltaColore bind:valore={colore} />
    </div>
    </details>
  {/if}

  <!-- ricerca: di rado -->
  <details class="extra" open={!!es?.paroleChiave}>
    <summary>Ricerca <span class="riass">{cercabile ? (paroleChiave.trim() ? paroleChiave.trim() : 'compare') : 'non compare'}</span></summary>
    <label class="interruttore-riga cerca"><input type="checkbox" bind:checked={cercabile} onchange={() => (cercaToccato = true)} />
      <span>Compare nella ricerca<small>{cercabile ? '' : 'Si vede nel 3D ma non esce cercando (es. caldaia, pilastri)'}</small></span></label>
    <label class="campo"><span>Altre parole per trovarlo</span><input bind:value={paroleChiave} placeholder="es. avvitatore, utensile, batteria" /></label>
  </details>

  <div class="azioni">
    <button type="submit" class="btn primario" disabled={!nome.trim()}>Salva</button>
    {#if !es}<button type="button" class="btn scuro" disabled={!nome.trim()} onclick={salvaEAltro}>Salva e aggiungi altro</button>{/if}
  </div>
  <button type="button" class="btn largo" style="margin-top:10px" onclick={chiudi}>{aggiunti ? 'Fatto' : 'Annulla'}</button>
  {#if es}<button type="button" class="link-pericolo" onclick={elimina}>Elimina oggetto</button>{/if}
</form>

<style>
  .testa-ogg { display: flex; gap: 14px; align-items: flex-start; margin-bottom: 14px; }
  .nome-qta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
  .nome { font-size: 19px; font-weight: 650; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--ink); width: 100%; box-sizing: border-box; }
  .qta { display: flex; align-items: center; gap: 10px; color: var(--ink2); font-size: 15px; }
  .qta span { margin-right: auto; }
  .qta button { width: 36px; height: 36px; border-radius: 50%; border: 0; background: var(--fill); color: var(--ink); font-size: 20px; }
  .qta b { min-width: 24px; text-align: center; color: var(--ink); font-size: 17px; }
  .riga-dove { display: flex; align-items: center; gap: 10px; background: var(--card); border-radius: 14px; padding: 10px 12px; margin-bottom: 14px; box-shadow: var(--shadow); }
  .dove-t { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .dove-t small { font-size: 11px; color: var(--ink2); letter-spacing: .05em; font-weight: 600; }
  .riass { font-weight: 500; color: var(--ink2); margin-left: 6px; }
  .link-pericolo { display: block; margin: 16px auto 0; border: 0; background: none; color: var(--danger, #b3261e); font-size: 15px; font-weight: 600; padding: 8px; }
  .suggerisci { margin: 0 0 8px; padding: 10px 12px; border-radius: 12px; background: var(--accent-soft); color: var(--accent-text); font-size: 14px; }
  .misure { display: flex; gap: 8px; margin-top: 10px; }
  .misure label { flex: 1; display: flex; align-items: center; gap: 6px; background: var(--fill); border-radius: 12px; padding: 6px 10px; }
  .misure input { width: 100%; min-width: 0; border: 0; background: transparent; font: inherit; color: var(--ink); padding: 6px 0; }
  .misure small, .nota { color: var(--ink2); font-size: 12px; }
  .interruttore-riga { display: flex; align-items: center; gap: 10px; margin-top: 12px; font-weight: 600; }
  .interruttore-riga input { width: 22px; height: 22px; accent-color: var(--accent); flex: none; }
  .interruttore-riga.cerca { margin: 4px 0 16px; }
  .interruttore-riga span { display: flex; flex-direction: column; }
  .interruttore-riga small { font-weight: 400; color: var(--ink2); font-size: 13px; }
  .scelto { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 12px; background: var(--accent-soft); color: var(--accent-text); }
  .cerca-cat { width: 100%; margin-bottom: 8px; }
  .scelte.cat { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .scelte.cat button { flex: none; }
  .modelli { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px; margin-top: 8px; max-height: 260px; overflow-y: auto; }
  .modelli button { padding: 10px 8px; border-radius: 12px; border: 0; background: var(--fill); color: var(--ink); font: inherit; font-size: 14px; text-align: left; line-height: 1.2; }
  .modelli button:active { background: var(--accent-soft); }
  .modelli .altri { color: var(--accent-text); font-weight: 600; }
  .modelli .nota { grid-column: 1 / -1; }
</style>
