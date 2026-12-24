<script lang="ts">
  import { onDestroy } from 'svelte';
  import Scheda from '../components/Scheda.svelte';
  import Sezione from '../components/Sezione.svelte';
  import Misure from '../components/Misure.svelte';
  import Contatore from '../components/Contatore.svelte';
  import Scelte from '../components/Scelte.svelte';
  import Anteprima3D from '../components/Anteprima3D.svelte';
  import Icona from '../components/Icona.svelte';
  import Foto from '../components/Foto.svelte';
  import FotoInput from '../components/FotoInput.svelte';
  import { ogg, scat, uid, salvaOggetto, eliminaOggetto, eliminaFoto, soloElenco, magazzinoDi, vano, mob, doveBreve } from '../lib/store.svelte';
  import { chiudiETorna, chiudiTutto, avvisa, chiedi, nav, tagliaPer } from '../lib/nav.svelte';
  import { FORME_OGGETTO, formaOggetto, capovolto, nomeVerso } from '../lib/geometria';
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
  const fm = $derived(formaOggetto({ modello, forma: forma ?? 'cubo', misure: mL && mP && mH ? { l: mL, p: mP, h: mH } : undefined }));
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
    apTipo = false; apMisure = true;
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
  let fotoIniziale = es?.fotoId;
  let salvato = false;

  const sc0 = scat(es ? es.scatolaId : scatolaId);
  // a terra (o appeso al muro): si può dire a che altezza sta (caldaia, quadro elettrico…)
  const aTerra = !(es ? es.scatolaId : scatolaId) && mob(vano(es ? es.vanoId : vanoId)?.mobileId)?.tipo === 'pavimento';
  let quota = $state<number | undefined>(es?.quota);

  const idNuovo = es?.id ?? uid();
  async function registra() {
    const idOgg = idNuovo;
    await salvaOggetto({
      id: idOgg, nome: nome.trim(), quantita: quantita && quantita > 0 ? Math.round(quantita) : undefined, forma: (modello ? undefined : forma || undefined) as Oggetto['forma'],
      modello,
      misure: modello ? { l: Math.max(1, Math.round(mL || mod!.l)), p: Math.max(1, Math.round(mP || mod!.p)), h: Math.max(1, Math.round(mH || mod!.h)) }
        : forma && mL && mL > 0 ? (unaMisura ? { l: Math.round(mL), p: Math.round(mL), h: Math.round(mL) } : { l: Math.round(mL), p: Math.round(tondo ? mL : mP || mL), h: Math.round(mH || mL) }) : undefined,
      quota: aTerra && quota && quota > 0 ? Math.round(quota) : undefined,
      cercabile: cercabile === cercabilePredefinito(modello) ? undefined : cercabile,
      rotazione: rot || undefined, rotX: rotX || undefined, rotZ: rotZ || undefined,
      sacco: !modello && sacco ? true : undefined, colore: colore || undefined, paroleChiave: paroleChiave.trim() || undefined,
      note: note.trim() || undefined, fotoId,
      scatolaId: es ? es.scatolaId : scatolaId, vanoId: es ? es.vanoId : scatolaId ? undefined : vanoId,
      posizione: es?.posizione ?? (scatolaId ? undefined : posizione), aggiornato: Date.now(),
    });
    if (fotoIniziale && fotoIniziale !== fotoId) await eliminaFoto(fotoIniziale);
    return idOgg;
  }

  // ---- posizione: gira e capovolgi, come nella mappa ----
  let rot = $state<0 | 90 | 180 | 270>(es?.rotazione ?? 0), rotX = $state<0 | 90 | 180 | 270>(es?.rotX ?? 0), rotZ = $state<0 | 90 | 180 | 270>(es?.rotZ ?? 0);
  const gira = () => { rot = ((rot + 90) % 360) as typeof rot; };
  const capovolgi = () => { const v = capovolto({ rotX, rotZ }); rotX = v.rotX; rotZ = v.rotZ; };

  // com'è adesso, per l'anteprima
  const come = $derived<Oggetto>({ id: idNuovo, nome, forma: (modello ? undefined : forma) as Oggetto['forma'], modello, misure: fm.misure, sacco: !modello && sacco ? true : undefined, colore, rotazione: rot, rotX, rotZ, aggiornato: 0 });
  const stato = $derived(JSON.stringify([nome, quantita, forma, modello, mL, mP, mH, sacco, colore, cercabile, paroleChiave, note, fotoId, quota, rot, rotX, rotZ]));
  let nuovoId = '';
  async function salva() { nuovoId = await registra(); salvato = true; }
  function dopo() { if (!es) { avvisa(`Aggiunto "${nome.trim()}"`); if (daMondo && sciolto) nav.selezione3d = { id: nuovoId }; } }
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare "${es.nome}"?`, 'Elimina'))) return;
    await eliminaOggetto(es.id); salvato = true;
    if (nav.sotto.length) chiudiETorna(); else chiudiTutto();
    avvisa('Oggetto eliminato');
  }
  // sezioni aperte: per una cosa nuova si parte da "Tipo", che riempie anche nome e misure
  let apTipo = $state(!es), apMisure = $state(false), apAspetto = $state(false), apPos = $state(false), apNote = $state(false), apCerca = $state(false);
  const nomeTipo = $derived(mod ? mod.nome : forma ? FORME_OGGETTO[forma].nome : 'da scegliere');
  const unita = $derived(quantita ?? 1);
  onDestroy(() => { if (!salvato && fotoId && fotoId !== fotoIniziale) eliminaFoto(fotoId); });
</script>

<Scheda etichetta="Oggetto" bind:nome segnaposto="Nome dell'oggetto" {stato} nuovo={!es} pronta={!!nome.trim()} bind:errore onsalva={salva} {dopo} onelimina={elimina} nomeElimina="oggetto"
  sotto={es ? doveBreve(es.id) : sc0 ? `Nella scatola ${sc0.numero}${sc0.scritta ? ` · ${sc0.scritta}` : ''}` : aTerra ? 'A terra' : daMondo ? 'Dove hai toccato' : ''}>
  {#snippet tessera()}
    <button type="button" class="tessera" onclick={() => (apNote = true)} aria-label="Foto">{#if fotoId}<Foto id={fotoId} alt="Foto" />{:else}<Icona n="oggetto" s={26} />{/if}</button>
  {/snippet}

  {#if sciolto && (mod || forma || es)}<Anteprima3D oggetto={come} didascalia="{fm.misure.l} × {fm.misure.p} × {fm.misure.h} cm" />{/if}

  <div class="qta"><b>Quantità</b><Contatore nome="Quantità" min={1} valore={unita} onset={(v) => (quantita = v > 1 ? v : undefined)} /></div>

  {#if sciolto}
    <Sezione icona="cubo" titolo="Tipo" riass={nomeTipo} bind:aperta={apTipo}>
      {#if mod}<div class="scelto"><b>{mod.nome}</b><button type="button" class="btn piccolo" onclick={togliModello}>Cambia</button></div>
      {:else}
        <input class="cerca-cat" type="search" bind:value={cercaCat} placeholder="Cerca: zappa, tubo, damigiana, gomma…" aria-label="Cerca nel catalogo" onkeydown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
        {#if !cercaCat.trim()}
          <Scelte scorri voci={[...CATEGORIE.map((c) => [c.k, c.nome] as const), ['forme', 'Forme base'] as const]} valore={categoria} onscegli={(k) => { categoria = categoria === k ? undefined : k; tutti = false; }} />
        {/if}
        {#if categoria === 'forme' && !cercaCat.trim()}
          <Scelte voci={Object.entries(FORME_OGGETTO).map(([k, x]) => [k, x.nome] as const)} valore={forma} onscegli={scegliForma} />
          {#if forma}<label class="interr"><span>È un sacco (morbido)</span><input type="checkbox" class="interruttore" bind:checked={sacco} /></label>{/if}
        {:else if categoria || cercaCat.trim()}
          <div class="modelli">
            {#each mostrati as x (x.k)}<button type="button" onclick={() => scegliModello(x.k)}>{x.nome}</button>{/each}
            {#if !mostrati.length}<p class="nota">Non c'è: usa una forma base e dagli il nome che vuoi.</p>{/if}
            {#if mostrati.length < trovati.length}<button type="button" class="altri" onclick={() => (tutti = true)}>Altri {trovati.length - mostrati.length}…</button>{/if}
          </div>
        {/if}
      {/if}
    </Sezione>

    <Sezione icona="righello" titolo="Misure" riass="{fm.misure.l} × {fm.misure.p} × {fm.misure.h} cm" bind:aperta={apMisure}>
      <Misure l={mL} p={!modello && (unaMisura || tondo) ? null : mP} h={!modello && unaMisura ? null : mH} tipiche={mod ?? FORME_OGGETTO[forma ?? 'cubo'].misure}
        nomi={!modello && (unaMisura || tondo) ? { l: forma === 'cubo' ? 'Lato' : 'Diametro' } : {}}
        onset={(k, v) => { if (!modello && !forma) scegliForma('parallelepipedo'); if (k === 'l') mL = v; else if (k === 'p') mP = v; else mH = v; }} />
      {#if mod}<p class="nota">Misure tipiche: {mod.l} × {mod.p} × {mod.h} cm. Cambiale come vuoi, anche una sola.</p>{/if}
    </Sezione>

    <Sezione icona="pennello" titolo="Aspetto" bind:aperta={apAspetto} riass={colore ? 'colore scelto' : 'colore automatico'}>
      <SceltaColore bind:valore={colore} />
    </Sezione>
  {/if}

  {#if es || sciolto}
    <Sezione icona="punto" titolo="Posizione" riass={es ? '' : quota ? `a ${quota} cm da terra` : ''} bind:aperta={apPos}>
      <div class="azioni">
        {#if es}<button type="button" class="btn" onclick={() => tagliaPer('oggetto', es.id, magazzinoDi(es.id))}><Icona n="croce" s={18} /> Sposta</button>{/if}
        {#if sciolto}
          <button type="button" class="btn" onclick={gira}><Icona n="gira" s={18} /> Gira{rot ? ` · ${rot}°` : ''}</button>
          <button type="button" class="btn" onclick={capovolgi}><Icona n="corica" s={18} /> Capovolgi{rotX || rotZ ? ' · ' + nomeVerso({ rotX, rotZ }) : ''}</button>
        {/if}
      </div>
      {#if aTerra}
        <div class="riga-c"><span>Appeso al muro, cm da terra<small>0 = appoggiato a terra</small></span><Contatore nome="Altezza da terra" valore={quota ?? 0} onset={(v) => (quota = v || undefined)} /></div>
      {/if}
    </Sezione>
  {/if}

  <Sezione icona="nota" titolo="Foto e note" riass={note.trim().split('\n')[0]} bind:aperta={apNote}>
    <FotoInput bind:fotoId />
    <label class="campo"><span>Note</span><textarea bind:value={note} placeholder="es. olio cambiato a marzo"></textarea></label>
  </Sezione>

  <Sezione icona="cerca" titolo="Ricerca" riass={cercabile ? paroleChiave.trim() || 'compare' : 'non compare'} bind:aperta={apCerca}>
    <label class="interr"><span>Compare nella ricerca<small>{cercabile ? '' : 'Si vede nel 3D ma non esce cercando (es. caldaia, pilastri)'}</small></span><input type="checkbox" class="interruttore" bind:checked={cercabile} onchange={() => (cercaToccato = true)} /></label>
    <label class="campo"><span>Altre parole per trovarlo</span><input bind:value={paroleChiave} placeholder="es. avvitatore, utensile, batteria" /></label>
  </Sezione>
</Scheda>

<style>
  .tessera { flex: none; width: 52px; height: 52px; border: 0; padding: 0; border-radius: 15px; overflow: hidden; background: var(--accent-soft); color: var(--accent-text); display: grid; place-items: center; }
  .tessera :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .qta { display: flex; align-items: center; justify-content: space-between; background: var(--card); border-radius: 16px; box-shadow: var(--shadow); padding: 6px 8px 6px 16px; }
  .qta b { font-size: 16.5px; font-weight: 650; }
  .scelto { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 8px 8px 14px; border-radius: 12px; background: var(--accent-soft); color: var(--accent-text); }
  .cerca-cat { width: 100%; margin-bottom: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); border-radius: 12px; padding: 12px 14px; font-size: 17px; outline: 0; }
  .cerca-cat:focus { border-color: var(--accent); }
  .modelli { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px; }
  .modelli button { padding: 11px 9px; border-radius: 12px; border: 0; background: var(--fill); color: var(--ink); font-size: 14.5px; text-align: left; line-height: 1.2; }
  .modelli button:active { background: var(--accent-soft); }
  .modelli .altri { color: var(--accent-text); font-weight: 600; }
  .modelli .nota { grid-column: 1 / -1; }
</style>
