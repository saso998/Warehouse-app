<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import FotoInput from '../components/FotoInput.svelte';
  import Percorso from '../components/Percorso.svelte';
  import Fronte from '../components/Fronte.svelte';
  import { ogg, scat, mob, vano, uid, salvaOggetto, eliminaOggetto, percorsoOggetto, percorsoScatola, percorsoVano, eliminaFoto } from '../lib/store.svelte';
  import { chiudi, chiudiETorna, avvisa, chiedi } from '../lib/nav.svelte';
  let { id, vanoId, scatolaId, posizione, daMondo = false }: { id?: string; vanoId?: string; scatolaId?: string; posizione?: { x: number; profondita: number }; daMondo?: boolean } = $props();
  const es = ogg(id);

  let nome = $state(es?.nome ?? '');
  let quantita = $state<number | undefined>(es?.quantita);
  let paroleChiave = $state(es?.paroleChiave ?? '');
  let note = $state(es?.note ?? '');
  let fotoId = $state<string | undefined>(es?.fotoId);
  let errore = $state('');
  let aggiunti = $state(0);
  let fotoIniziale = es?.fotoId;
  let salvato = false;
  let campoNome: HTMLInputElement;

  const s = scat(scatolaId);
  // per il disegno: scatola più esterna e vano in cui si trova
  const sc0 = scat(es ? es.scatolaId : scatolaId);
  const esterna = (() => { let x = sc0, g = 0; while (x?.dentroScatolaId && g++ < 20) x = scat(x.dentroScatolaId); return x; })();
  const vanoDest = esterna ? esterna.vanoId : es ? es.vanoId : vanoId;
  const mobileDest = mob(vano(vanoDest)?.mobileId);
  const dove = es ? percorsoOggetto(es) : s ? [...percorsoScatola(s), `Scatola ${s.numero}`] : percorsoVano(vanoId);

  async function registra() {
    await salvaOggetto({
      id: es?.id ?? uid(), nome: nome.trim(), quantita: quantita && quantita > 0 ? Math.round(quantita) : undefined, paroleChiave: paroleChiave.trim() || undefined,
      note: note.trim() || undefined, fotoId,
      scatolaId: es ? es.scatolaId : scatolaId, vanoId: es ? es.vanoId : scatolaId ? undefined : vanoId,
      prestito: es?.prestito, posizione: es?.posizione ?? (scatolaId ? undefined : posizione), aggiornato: Date.now(),
    });
    if (fotoIniziale && fotoIniziale !== fotoId) await eliminaFoto(fotoIniziale);
  }

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    try { await registra(); salvato = true; chiudi(); if (!es) avvisa(`Aggiunto "${nome.trim()}"`); }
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
    try { await eliminaOggetto(es.id); salvato = true; chiudiETorna(); avvisa('Oggetto eliminato'); }
    catch (err) { errore = (err as Error).message; }
  }
  onDestroy(() => { if (!salvato && fotoId && fotoId !== fotoIniziale) eliminaFoto(fotoId); });
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{es ? 'Modifica oggetto' : 'Nuovo oggetto'}</h2>
  {#if errore}<div class="errore">{errore}</div>{/if}
  <div style="margin:-4px 0 10px"><Percorso parti={dove} /></div>
  {#if mobileDest}
    <div class="card" style="padding:10px;margin-bottom:14px">
      <Fronte mobile={mobileDest} evidVano={vanoDest} evidScatola={esterna?.id} altezzaMax="26vh" />
    </div>
  {/if}
  {#if aggiunti}<p style="margin:-6px 0 12px;color:var(--ok);font-weight:600">{aggiunti} {aggiunti === 1 ? 'oggetto aggiunto' : 'oggetti aggiunti'} qui</p>{/if}

  <label class="campo"><span>Nome</span><input bind:this={campoNome} bind:value={nome} placeholder="es. Trapano Bosch" autocapitalize="sentences" /></label>
  <label class="campo"><span>Quantità (facoltativa)</span><input type="number" inputmode="numeric" min="1" bind:value={quantita} placeholder="—" style="max-width:140px" /></label>
  <FotoInput bind:fotoId />
  <label class="campo"><span>Parole chiave (aiutano la ricerca)</span><input bind:value={paroleChiave} placeholder="es. avvitatore, utensile, batteria" /></label>
  <label class="campo"><span>Note</span><textarea bind:value={note}></textarea></label>

  <div class="azioni">
    <button type="submit" class="btn primario" disabled={!nome.trim()}>Salva</button>
    {#if !es}<button type="button" class="btn scuro" disabled={!nome.trim()} onclick={salvaEAltro}>Salva e aggiungi altro</button>{/if}
  </div>
  <button type="button" class="btn largo" style="margin-top:10px" onclick={chiudi}>{aggiunti ? 'Fatto' : 'Annulla'}</button>
  {#if es}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina oggetto</button>{/if}
</form>
