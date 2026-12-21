<script lang="ts">
  // Editor del magazzino: misure, soffitto, pavimento, muri, porte, finestre e saracinesche.
  import Icona from '../components/Icona.svelte';
  import Pianta from '../components/Pianta.svelte';
  import Vista3D from '../components/Vista3DPigra.svelte';
  import VistaMuro from '../components/VistaMuro.svelte';
  import { mag, uid, salvaMagazzino, eliminaMagazzino, contenutoMagazzino, mobiliDi, S } from '../lib/store.svelte';
  import { DIM_MAGAZZINO, TIPI_APERTURA, lunghezzaMuro } from '../lib/geometria';
  import { chiudi, chiudiETorna, avvisa, chiudiEVai, chiedi } from '../lib/nav.svelte';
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

  function nuova(tipo: TipoApertura) {
    const t = TIPI_APERTURA[tipo];
    const lato: Lato = 'sotto';
    const L = lunghezzaMuro(anteprima, lato);
    const a: Apertura = { id: uid(), tipo, lato, pos: Math.max(0, Math.round((L - t.l) / 2)), larghezza: t.l, altezza: t.h, quota: t.quota };
    if (tipo.startsWith('porta')) a.cardini = 'sinistra';
    aperture.push(a);
    selezionata = a.id;
  }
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


  const PASSI = ['Misure', 'Porte e finestre', 'Aspetto'] as const;
  let passo = $state(0);
  // tocco su un muro della pianta: nuova porta lì (poi si cambia tipo e misure)
  function suMuro(lato: Lato, pos: number) {
    const t = TIPI_APERTURA['porta-legno'];
    const L = lunghezzaMuro(anteprima, lato);
    const a: Apertura = { id: uid(), tipo: 'porta-legno', lato, pos: Math.max(0, Math.min(L - t.l, Math.round(pos - t.l / 2))), larghezza: t.l, altezza: t.h, quota: 0, cardini: 'sinistra' };
    aperture.push(a);
    selezionata = a.id;
  }

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    if (!nome.trim()) { errore = 'Serve un nome.'; return; }
    try {
      await salvaMagazzino({ ...anteprima, nome: nome.trim(), note: note.trim() || undefined, creato: esistente?.creato ?? Date.now() });
      if (esistente) chiudi(); else chiudiEVai({ k: 'magazzino', id: idMag });
    } catch (err) { errore = (err as Error).message; }
  }
  async function elimina() {
    if (!esistente) return;
    const c = contenutoMagazzino(esistente.id);
    const n = (k: number, uno: string, tanti: string) => `${k} ${k === 1 ? uno : tanti}`;
    const cosa = [n(mobiliDi(esistente.id).length, 'mobile', 'mobili'), n(c.scatole.length, 'scatola', 'scatole'), n(c.oggetti.length, 'oggetto', 'oggetti')];
    const vuoto = !mobiliDi(esistente.id).length && !c.scatole.length && !c.oggetti.length;
    const msg = vuoto ? `Eliminare ${esistente.nome}?`
      : `Eliminare ${esistente.nome} con tutto quello che contiene?\n\n${cosa.join(', ')}.\n\nNon si può annullare: se servisse, fai prima un backup.`;
    if (!(await chiedi(msg, 'Elimina tutto'))) return;
    try { await eliminaMagazzino(esistente.id); chiudiETorna(); avvisa('Magazzino eliminato'); }
    catch (err) { errore = (err as Error).message; }
  }
  const muroDi = (l: Lato) => ({ sopra: 'in alto', sotto: 'in basso', sinistra: 'a sinistra', destra: 'a destra' })[l];
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{esistente ? 'Modifica magazzino' : 'Nuovo magazzino'}</h2>
  <div class="passi">
    {#each PASSI as p, i}<button type="button" class:on={passo === i} class:fatto={passo > i} onclick={() => (passo = i)}><b>{i + 1}</b> {p}</button>{/each}
  </div>
  {#if errore}<div class="errore">{errore}</div>{/if}

  {#if passo === 0}
    <label class="campo"><span>Nome</span><input bind:value={nome} placeholder="es. Garage, Capannone, Cantina" /></label>
    <p class="guida">Misure interne, da muro a muro. Basta una misura indicativa.</p>
    <div class="riga-campi">
      <label class="campo"><span>Larghezza (m)</span><input type="number" inputmode="decimal" step="0.1" min="1" bind:value={larghezzaM} /></label>
      <label class="campo"><span>Profondità (m)</span><input type="number" inputmode="decimal" step="0.1" min="1" bind:value={profonditaM} /></label>
      <label class="campo"><span>Soffitto (m)</span><input type="number" inputmode="decimal" step="0.1" min="1.5" bind:value={altezzaM} /></label>
    </div>
    <div class="card" style="padding:6px;margin-bottom:14px"><Pianta magazzinoId={idMag} magazzino={anteprima} altezzaMax="34vh" /></div>
  {:else if passo === 1}
    <p class="guida"><b>Tocca un muro</b> dove c'è una porta o una finestra. Trascinala per spostarla, toccala per cambiarla.</p>
    <div class="scelte" style="margin-bottom:8px">
      <button type="button" class:on={vista === 'pianta'} onclick={() => (vista = 'pianta')}>Pianta</button>
      <button type="button" class:on={vista === '3d'} onclick={() => (vista = '3d')}>Controlla in 3D</button>
    </div>
    <div class="card" style="padding:6px;margin-bottom:14px">
      {#if vista === '3d'}<Vista3D magazzinoId={idMag} magazzino={anteprima} altezza="40vh" />
      {:else}
        <Pianta magazzinoId={idMag} magazzino={anteprima} evidApertura={selezionata ?? undefined} altezzaMax="40vh"
          onmuro={suMuro} onapertura={(x) => (selezionata = x)} onspostaApertura={(x, pos) => { const a = aperture.find((q) => q.id === x); if (a) { a.pos = pos; selezionata = x; } }} />
      {/if}
    </div>

    {#if sel}
      <div class="card" style="padding:14px 14px 4px;margin-bottom:14px;border:2px solid var(--accent)">
        <div class="campo"><span>Che cos'è</span>
          <div class="scelte scorri">{#each TIPI as t}<button type="button" class:on={sel.tipo === t} onclick={() => cambiaTipo(sel, t)}>{TIPI_APERTURA[t].nome}</button>{/each}</div>
        </div>
        <div class="riga-campi">
          <label class="campo"><span>Larghezza cm</span><input type="number" inputmode="numeric" bind:value={sel.larghezza} /></label>
          <label class="campo"><span>Altezza cm</span><input type="number" inputmode="numeric" bind:value={sel.altezza} /></label>
          <label class="campo"><span>Da terra cm</span><input type="number" inputmode="numeric" bind:value={sel.quota} /></label>
        </div>
        {#if problema(sel)}<div class="errore">{problema(sel)}</div>{/if}
        <VistaMuro magazzino={anteprima} lato={sel.lato} evid={sel.id} onapertura={(x) => (selezionata = x)} />
        <details class="extra" style="margin-top:8px">
          <summary>Posizione precisa e cardini</summary>
          <div class="campo"><span>Su quale muro</span>
            <div class="scelte">{#each LATI as l}<button type="button" class:on={sel.lato === l.k} onclick={() => { sel.lato = l.k; centra(sel); }}>{l.t}</button>{/each}</div>
          </div>
          <div class="riga-campi">
            <label class="campo"><span>Distanza dall'angolo {sel.lato === 'sinistra' || sel.lato === 'destra' ? "(dall'alto)" : '(da sinistra)'} cm</span><input type="number" inputmode="numeric" bind:value={sel.pos} /></label>
            <button type="button" class="btn piccolo" style="align-self:flex-end;margin-bottom:14px" onclick={() => centra(sel)}>Al centro</button>
          </div>
          {#if sel.tipo === 'porta-legno' || sel.tipo === 'porta-metallo' || sel.tipo === 'porta-vetro'}
            <div class="scelte">
              <button type="button" class:on={(sel.cardini ?? 'sinistra') === 'sinistra'} onclick={() => (sel.cardini = 'sinistra')}>Cardini a sinistra</button>
              <button type="button" class:on={sel.cardini === 'destra'} onclick={() => (sel.cardini = 'destra')}>Cardini a destra</button>
            </div>
          {/if}
        </details>
        <div class="azioni" style="margin-bottom:12px">
          <button type="button" class="btn piccolo" onclick={() => (selezionata = null)}>Fatto</button>
          <button type="button" class="btn piccolo pericolo" onclick={() => togli(sel.id)}>Togli</button>
        </div>
      </div>
    {/if}

    <div class="card">
      {#each aperture as a (a.id)}
        <button type="button" class="riga" onclick={() => (selezionata = selezionata === a.id ? null : a.id)} style={selezionata === a.id ? 'background:var(--accent-soft)' : ''}>
          <span class="ico-tondo"><Icona n={TIPI_APERTURA[a.tipo].porta ? (a.tipo === 'saracinesca' || a.tipo === 'basculante' ? 'saracinesca' : 'porta') : 'finestra'} /></span>
          <span class="testo">
            <div class="t1">{TIPI_APERTURA[a.tipo].nome}</div>
            <div class="t2">Muro {muroDi(a.lato)} · {a.larghezza}×{a.altezza} cm{a.quota ? ` · da terra ${a.quota}` : ''}</div>
            {#if problema(a)}<div class="t2" style="color:var(--danger);white-space:normal">{problema(a)}</div>{/if}
          </span>
        </button>
      {:else}
        <div class="vuoto">Nessuna porta o finestra. Tocca un muro nella pianta per aggiungerla.</div>
      {/each}
    </div>
  {:else}
    <div class="campo"><span>Pavimento</span><div class="scelte">{#each PAVIMENTI as p}<button type="button" class:on={pavimento === p} onclick={() => (pavimento = p)}>{p}</button>{/each}</div></div>
    <div class="campo"><span>Muri</span><div class="scelte">{#each MURI as m}<button type="button" class:on={materialeMuri === m} onclick={() => (materialeMuri = m)}>{m}</button>{/each}</div></div>
    <div class="card" style="padding:6px;margin-bottom:14px"><Vista3D magazzinoId={idMag} magazzino={anteprima} altezza="34vh" /></div>
    <label class="campo"><span>Note (facoltative)</span><textarea bind:value={note} placeholder="es. indirizzo, dove sono le chiavi"></textarea></label>
  {/if}

  <div class="azioni fondo">
    {#if passo > 0}<button type="button" class="btn" onclick={() => (passo -= 1)}>Indietro</button>{/if}
    {#if passo < 2}<button type="button" class="btn {esistente ? '' : 'primario'}" onclick={() => (passo += 1)}>Avanti</button>{/if}
    {#if esistente || passo === 2}<button type="submit" class="btn primario">Salva</button>{/if}
  </div>
  {#if !esistente && passo < 2}<button type="submit" class="btn largo" style="margin-top:8px">Salva così</button>{/if}
  {#if esistente}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina magazzino</button>{/if}
</form>

