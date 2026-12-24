<script lang="ts">
  // Editor del magazzino: misure, soffitto, pavimento, muri, porte, finestre e saracinesche.
  import Scheda from '../components/Scheda.svelte';
  import Sezione from '../components/Sezione.svelte';
  import Misure from '../components/Misure.svelte';
  import Contatore from '../components/Contatore.svelte';
  import Scelte from '../components/Scelte.svelte';
  import Icona from '../components/Icona.svelte';
  import Pianta from '../components/Pianta.svelte';
  import Vista3D from '../components/Vista3DPigra.svelte';
  import VistaMuro from '../components/VistaMuro.svelte';
  import { mag, uid, salvaMagazzino, eliminaMagazzino, contenutoMagazzino, mobiliDi, S } from '../lib/store.svelte';
  import { DIM_MAGAZZINO, TIPI_APERTURA, lunghezzaMuro } from '../lib/geometria';
  import { chiudiETorna, avvisa, vai, chiedi, alTermine } from '../lib/nav.svelte';
  import type { Apertura, Lato, Magazzino, TipoApertura } from '../lib/types';
  let { id }: { id?: string } = $props();
  const esistente = mag(id);
  const clona = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

  let nome = $state(esistente?.nome ?? `Magazzino ${S.magazzini.length + 1}`);
  let note = $state(esistente?.note ?? '');
  let errore = $state('');
  const idMag = esistente?.id ?? uid();
  // misure in metri nel modulo, in cm nei dati
  let larghezzaM = $state((esistente?.larghezza ?? DIM_MAGAZZINO.larghezza) / 100);
  let profonditaM = $state((esistente?.profondita ?? DIM_MAGAZZINO.profondita) / 100);
  let altezzaM = $state((esistente?.altezza ?? DIM_MAGAZZINO.altezza) / 100);
  let pavimento = $state<NonNullable<Magazzino['pavimento']>>(esistente?.pavimento ?? 'cemento');
  let materialeMuri = $state<NonNullable<Magazzino['materialeMuri']>>(esistente?.materialeMuri ?? 'intonaco');
  let aperture = $state<Apertura[]>(clona(esistente?.aperture ?? []));
  let selezionata = $state<string | null>(null);
  let vista = $state<'pianta' | '3d'>('pianta');

  const cm = (m: number) => Math.round(Math.min(10000, Math.max(100, (Number(m) || 1) * 100)));
  const anteprima = $derived<Magazzino>({
    id: idMag, nome, creato: 0, larghezza: cm(larghezzaM), profondita: cm(profonditaM), altezza: cm(altezzaM),
    pavimento, materialeMuri, aperture,
  });

  const LATI: { k: Lato; t: string }[] = [{ k: 'sopra', t: 'In alto' }, { k: 'sotto', t: 'In basso' }, { k: 'sinistra', t: 'A sinistra' }, { k: 'destra', t: 'A destra' }];
  const PAVIMENTI: NonNullable<Magazzino['pavimento']>[] = ['cemento', 'piastrelle', 'legno', 'resina', 'terra battuta'];
  const MURI: NonNullable<Magazzino['materialeMuri']>[] = ['intonaco', 'mattoni', 'cemento', 'pietra', 'lamiera'];
  const TIPI = Object.keys(TIPI_APERTURA) as TipoApertura[];
  const sel = $derived(aperture.find((a) => a.id === selezionata));

  function cambiaTipo(a: Apertura, tipo: TipoApertura) {
    const t = TIPI_APERTURA[tipo], prima = TIPI_APERTURA[a.tipo];
    a.tipo = tipo;
    // se le misure erano quelle tipiche del vecchio tipo, prendi quelle del nuovo
    if (a.larghezza === prima.l) a.larghezza = t.l;
    if (a.altezza === prima.h) a.altezza = t.h;
    if (a.quota === prima.quota) a.quota = t.quota;
  }
  function togli(idA: string) { aperture = aperture.filter((a) => a.id !== idA); selezionata = null; }
  function centra(a: Apertura) { a.pos = Math.max(0, Math.round((lunghezzaMuro(anteprima, a.lato) - a.larghezza) / 2)); }
  const problema = (a: Apertura) => {
    const L = lunghezzaMuro(anteprima, a.lato), H = cm(altezzaM);
    if (a.pos < 0 || a.pos + a.larghezza > L) return 'Esce dal muro: controlla distanza e larghezza.';
    if (a.quota + a.altezza > H) return 'È più alta del soffitto.';
    if (aperture.some((b) => b.id !== a.id && b.lato === a.lato && b.pos < a.pos + a.larghezza && a.pos < b.pos + b.larghezza && b.quota < a.quota + a.altezza && a.quota < b.quota + b.altezza)) return 'Si sovrappone a un\'altra apertura.';
    return '';
  };


  // tocco su un muro della pianta: nuova porta lì (poi si cambia tipo e misure)
  function suMuro(lato: Lato, pos: number) {
    const t = TIPI_APERTURA['porta-legno'];
    const L = lunghezzaMuro(anteprima, lato);
    const a: Apertura = { id: uid(), tipo: 'porta-legno', lato, pos: Math.max(0, Math.min(L - t.l, Math.round(pos - t.l / 2))), larghezza: t.l, altezza: t.h, quota: 0, cardini: 'sinistra' };
    aperture.push(a);
    selezionata = a.id;
  }

  const stato = $derived(JSON.stringify([nome, note, larghezzaM, profonditaM, altezzaM, pavimento, materialeMuri, aperture]));
  async function salva() {
    if (!nome.trim()) throw new Error('Serve un nome.');
    await salvaMagazzino({ ...anteprima, nome: nome.trim(), note: note.trim() || undefined, creato: esistente?.creato ?? Date.now() });
  }
  function dopo() { if (!esistente) alTermine(() => vai({ k: 'magazzino', id: idMag })); }
  let apMisure = $state(!esistente), apPorte = $state(false), apAspetto = $state(false), apNote = $state(false);
  async function elimina() {
    if (!esistente) return;
    const c = contenutoMagazzino(esistente.id);
    const n = (k: number, uno: string, tanti: string) => `${k} ${k === 1 ? uno : tanti}`;
    const cosa = [n(mobiliDi(esistente.id).length, 'mobile', 'mobili'), n(c.scatole.length, 'scatola', 'scatole'), n(c.oggetti.length, 'oggetto', 'oggetti')];
    const vuoto = !mobiliDi(esistente.id).length && !c.scatole.length && !c.oggetti.length;
    const msg = vuoto ? `Eliminare ${esistente.nome}?`
      : `Eliminare ${esistente.nome} con tutto quello che contiene?\n\n${cosa.join(', ')}.\n\nNon si può annullare: se servisse, fai prima un backup.`;
    if (!(await chiedi(msg, 'Elimina tutto'))) return;
    await eliminaMagazzino(esistente.id); chiudiETorna(); avvisa('Magazzino eliminato');
  }
  const muroDi = (l: Lato) => ({ sopra: 'in alto', sotto: 'in basso', sinistra: 'a sinistra', destra: 'a destra' })[l];
</script>

<Scheda etichetta="Magazzino" icona="magazzino" bind:nome segnaposto="Nome: es. Garage" {stato} nuovo={!esistente} pronta={!!nome.trim()} bind:errore onsalva={salva} {dopo} onelimina={elimina} nomeElimina="magazzino"
  sotto={esistente ? `${mobiliDi(esistente.id).length} mobili` : 'Poi, nella mappa, aggiungi mobili, scatole e oggetti'}>

  <Sezione icona="righello" titolo="Misure" riass="{larghezzaM} × {profonditaM} × {altezzaM} m" bind:aperta={apMisure}>
    <Misure l={larghezzaM} p={profonditaM} h={altezzaM} unita="m" passo={0.1} onset={(k, v) => { const n = v ?? 1; if (k === 'l') larghezzaM = n; else if (k === 'p') profonditaM = n; else altezzaM = n; }} />
    <p class="nota">Misure interne, da muro a muro.</p>
    <div class="dis"><Pianta magazzinoId={idMag} magazzino={anteprima} altezzaMax="30vh" /></div>
  </Sezione>

  <Sezione icona="porta" titolo="Porte e finestre" riass={aperture.length ? String(aperture.length) : 'nessuna'} bind:aperta={apPorte}>
    <p class="nota" style="margin:0 0 10px"><b>Tocca un muro</b> dove c'è una porta o una finestra. Trascinala per spostarla, toccala per cambiarla.</p>
    <Scelte voci={[['pianta', 'Pianta'], ['3d', '3D']]} valore={vista} onscegli={(k) => (vista = k)} />
    <div class="dis">
      {#if vista === '3d'}<Vista3D magazzinoId={idMag} magazzino={anteprima} altezza="38vh" />
      {:else}
        <Pianta magazzinoId={idMag} magazzino={anteprima} evidApertura={selezionata ?? undefined} altezzaMax="38vh"
          onmuro={suMuro} onapertura={(x) => (selezionata = x)} onspostaApertura={(x, pos) => { const a = aperture.find((q) => q.id === x); if (a) { a.pos = pos; selezionata = x; } }} />
      {/if}
    </div>
    <div class="aperture">
      {#each aperture as a (a.id)}
        <div class="ap" class:sel={selezionata === a.id}>
          <button type="button" class="riga-ap" onclick={() => (selezionata = selezionata === a.id ? null : a.id)}>
            <Icona n={TIPI_APERTURA[a.tipo].porta ? (a.tipo === 'saracinesca' || a.tipo === 'basculante' ? 'saracinesca' : 'porta') : 'finestra'} s={20} />
            <span><b>{TIPI_APERTURA[a.tipo].nome}</b><small>Muro {muroDi(a.lato)} · {a.larghezza} × {a.altezza} cm{a.quota ? ` · da terra ${a.quota}` : ''}</small></span>
            <Icona n={selezionata === a.id ? 'su' : 'giu'} s={18} />
          </button>
          {#if problema(a)}<div class="errore">{problema(a)}</div>{/if}
          {#if sel && sel.id === a.id}
            <div class="dett">
              <Scelte titolo="Tipo" scorri voci={TIPI.map((t) => [t, TIPI_APERTURA[t].nome] as const)} valore={sel.tipo} onscegli={(t) => cambiaTipo(sel, t)} />
              <Misure l={sel.larghezza} p={sel.quota} h={sel.altezza} nomi={{ p: 'Da terra' }} onset={(k, v) => { if (k === 'l') sel.larghezza = v ?? 80; else if (k === 'p') sel.quota = v ?? 0; else sel.altezza = v ?? 100; }} />
              <div style="margin:10px 0"><VistaMuro magazzino={anteprima} lato={sel.lato} evid={sel.id} onapertura={(x) => (selezionata = x)} /></div>
              <Scelte titolo="Su quale muro" voci={LATI.map((l) => [l.k, l.t] as const)} valore={sel.lato} onscegli={(l) => { sel.lato = l; centra(sel); }} />
              <div class="riga-c"><span>Distanza dall'angolo<small>{sel.lato === 'sinistra' || sel.lato === 'destra' ? "dall'alto" : 'da sinistra'}, cm</small></span><Contatore nome="Distanza dall'angolo" valore={Math.round(sel.pos)} onset={(v) => (sel.pos = v)} /></div>
              {#if sel.tipo === 'porta-legno' || sel.tipo === 'porta-metallo' || sel.tipo === 'porta-vetro'}
                <Scelte titolo="Cardini" voci={[['sinistra', 'A sinistra'], ['destra', 'A destra']]} valore={sel.cardini ?? 'sinistra'} onscegli={(k) => (sel.cardini = k)} />
              {/if}
              <div class="azioni"><button type="button" class="btn piccolo" onclick={() => centra(sel)}>Al centro</button><button type="button" class="btn piccolo pericolo" onclick={() => togli(sel.id)}>Togli</button></div>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  </Sezione>

  <Sezione icona="pennello" titolo="Aspetto" riass="{pavimento}, {materialeMuri}" bind:aperta={apAspetto}>
    <Scelte titolo="Pavimento" voci={PAVIMENTI.map((k) => [k, k[0].toUpperCase() + k.slice(1)] as const)} valore={pavimento} onscegli={(k) => (pavimento = k)} />
    <Scelte titolo="Muri" voci={MURI.map((k) => [k, k[0].toUpperCase() + k.slice(1)] as const)} valore={materialeMuri} onscegli={(k) => (materialeMuri = k)} />
    <div class="dis"><Vista3D magazzinoId={idMag} magazzino={anteprima} altezza="32vh" /></div>
  </Sezione>

  <Sezione icona="nota" titolo="Note" riass={note.trim().split('\n')[0]} bind:aperta={apNote}>
    <label class="campo"><textarea bind:value={note} aria-label="Note" placeholder="es. indirizzo, dove sono le chiavi"></textarea></label>
  </Sezione>
</Scheda>

<style>
  .dis { border: 1px solid var(--line); border-radius: 14px; padding: 4px; overflow: hidden; margin-top: 10px; }
  .aperture { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
  .ap { background: var(--bg); border-radius: 12px; border: 2px solid transparent; }
  .ap.sel { border-color: var(--accent); }
  .ap .errore { margin: 0 10px 10px; }
  .riga-ap { width: 100%; display: flex; align-items: center; gap: 10px; border: 0; background: none; color: var(--ink); text-align: left; padding: 10px 12px; }
  .riga-ap span { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .riga-ap b { font-weight: 650; font-size: 16px; }
  .riga-ap small { color: var(--ink2); font-size: 13px; }
  .dett { padding: 4px 14px 14px; }
</style>
