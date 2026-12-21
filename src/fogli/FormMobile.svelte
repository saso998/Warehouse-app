<script lang="ts">
  import SceltaColore from '../components/SceltaColore.svelte';
  // Editor completo di un mobile: modello di partenza, colonne, ripiani e cassetti con le loro
  // altezze, ante, zoccolo, quota da terra, misure, posizione in pianta e anteprima 3D.
  import Icona from '../components/Icona.svelte';
  import Fronte from '../components/Fronte.svelte';
  import Pianta from '../components/Pianta.svelte';
  import Vista3D from '../components/Vista3DPigra.svelte';
  import { mob, uid, salvaMobile, eliminaMobile, prossimoCodice, posizioneLibera, nomeMobile } from '../lib/store.svelte';
  import { MODELLI, aColonne, dimMobile, fiancoDi, spessoreDi, zoccoloDi, colonneDi, haCappello, type Modello } from '../lib/geometria';
  import { chiudi, avvisa, chiedi, nav } from '../lib/nav.svelte';
  import type { Ante, Colonna, Mobile, TipoElemento, TipoMobile } from '../lib/types';
  let { id, magazzinoId, daMondo = false }: { id?: string; magazzinoId?: string; daMondo?: boolean } = $props();
  const es = mob(id);
  const magId = es?.magazzinoId ?? magazzinoId!;
  const clona = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

  // ---- stato del modulo ------------------------------------------------------
  const base = es ? {} as Partial<Mobile> : MODELLI[0].valori; // valori iniziali per un mobile nuovo
  let modello = $state<string>(es ? '' : MODELLI[0].id);
  let tipo = $state<TipoMobile>(es?.tipo ?? MODELLI[0].tipo);
  const codice = es?.codice ?? ''; // interno: non si mostra più
  let nome = $state(es?.nome ?? '');
  let colonne = $state<Colonna[]>(es ? clona(aColonne(es) ? colonneDi(es) : []) : clona(base.colonne ?? []));
  let profondita = $state<number | undefined>(es?.profondita ?? base.profondita);
  let zoccolo = $state<number | undefined>(es?.zoccolo ?? base.zoccolo);
  let cima = $state<number>(es?.cima ?? base.cima ?? 0); // spazio libero sopra l'ultimo elemento
  let cappello = $state<boolean | undefined>(es?.cappello ?? base.cappello); // piano di chiusura (undefined = come di solito per quel mobile)
  let spessore = $state<number | undefined>(es?.spessore ?? base.spessore);
  let z = $state<number>(es?.z ?? base.z ?? 0);
  let fianchi = $state<'aperti' | 'chiusi'>(es?.fianchi ?? base.fianchi ?? 'aperti');
  let schienale = $state<boolean>(es?.schienale ?? base.schienale ?? false);
  let materiale = $state(es?.materiale ?? base.materiale ?? '');
  let colore = $state<string | undefined>(es?.colore && es.colore !== '#8a8f98' ? es.colore : undefined); // undefined = colore tipico
  // tavolo, pannello, zona
  let nRipiani = $state(es?.nRipiani ?? 1);
  let larghezza = $state<number | undefined>(es?.larghezza);
  let altezza = $state<number | undefined>(es?.altezza);
  let note = $state(es?.note ?? '');
  const idAnteprima = es?.id ?? uid();
  let rotazione = $state<0 | 90 | 180 | 270>(es?.rotazione ?? 0);
  let x = $state<number | undefined>(es?.x);
  let y = $state<number | undefined>(es?.y);
  let errore = $state('');
  let colSel = $state(0); // colonna selezionata
  let elSel = $state<number | null>(null); // elemento selezionato (indice nell'array della colonna)
  let vista = $state<'pianta' | '3d'>('pianta');

  const colonneTipo = $derived(aColonne({ tipo }));

  // mobile "come sarà", per i disegni di anteprima
  const anteprima = $derived.by((): Mobile => {
    const m: Mobile = {
      id: idAnteprima, magazzinoId: magId, tipo, codice: codice || '?',
      nRipiani: tipo === 'tavolo' ? nRipiani : 0, nCassetti: 0,
      colonne: colonneTipo ? colonne : undefined,
      profondita: profondita || undefined, zoccolo, cima: cima > 0 ? Math.round(cima) : undefined, cappello, spessore, z: z || undefined, fianchi, schienale,
      larghezza: colonneTipo ? undefined : larghezza || undefined, altezza: colonneTipo ? undefined : altezza || undefined,
      materiale: materiale || undefined, colore, rotazione, x, y, creato: 0,
    };
    if (m.x == null || m.y == null) Object.assign(m, posizioneLibera(magId, m));
    return m;
  });
  const dim = $derived(dimMobile(anteprima));

  // ---- modelli ------------------------------------------------------------
  function applicaModello(md: Modello) {
    modello = md.id; tipo = md.tipo;
    const v = clona(md.valori);
    colonne = v.colonne ?? [];
    profondita = v.profondita; zoccolo = v.zoccolo; cima = v.cima ?? 0; cappello = v.cappello; spessore = v.spessore; z = v.z ?? 0;
    fianchi = v.fianchi ?? 'aperti'; schienale = v.schienale ?? false;
    materiale = v.materiale ?? ''; colore = v.colore;
    nRipiani = v.nRipiani ?? 1; larghezza = v.larghezza; altezza = v.altezza;
    colSel = 0; elSel = null;
  }

  // ---- colonne ed elementi ----------------------------------------------
  const col = $derived(colonne[colSel]);
  function aggiungiColonna() {
    const ultima = colonne[colonne.length - 1];
    colonne.push(ultima ? clona(ultima) : { larghezza: 80, ante: 'nessuna', elementi: [{ tipo: 'ripiano', altezza: 40 }] });
    colSel = colonne.length - 1; elSel = null;
  }
  function togliColonna() {
    if (colonne.length < 2) return;
    colonne.splice(colSel, 1);
    colSel = Math.max(0, colSel - 1); elSel = null;
  }
  function copiaSuTutte() {
    const c = clona(colonne[colSel]);
    colonne = colonne.map(() => clona(c));
    avvisa('Copiata su tutte le colonne');
  }
  function aggiungi(t: TipoElemento) {
    const simili = col.elementi.filter((e) => e.tipo === t);
    const h = simili.length ? simili[simili.length - 1].altezza : t === 'ripiano' ? 40 : 18;
    // sopra l'elemento selezionato, altrimenti in cima
    const dove = elSel == null ? col.elementi.length : elSel + 1;
    col.elementi.splice(dove, 0, { tipo: t, altezza: h });
    elSel = dove;
  }
  function togli(i: number) { col.elementi.splice(i, 1); elSel = null; }
  function sposta(i: number, d: 1 | -1) {
    const j = i + d;
    if (j < 0 || j >= col.elementi.length) return;
    [col.elementi[i], col.elementi[j]] = [col.elementi[j], col.elementi[i]];
    elSel = j;
  }
  // altezza totale desiderata → ripiani della colonna tutti uguali
  let altezzaVoluta = $state<number | undefined>();
  function distribuisci() {
    const H = Number(altezzaVoluta);
    if (!H || !col) return;
    const sp = spessoreDi({ tipo, spessore }), zo = zoccoloDi({ tipo, zoccolo });
    const cas = col.elementi.filter((e) => e.tipo === 'cassetto').reduce((a, e) => a + e.altezza, 0);
    const nr = col.elementi.filter((e) => e.tipo === 'ripiano').length;
    if (!nr) return;
    const libero = H - zo - sp - cas - nr * sp - cima;
    if (libero < nr * 5) { errore = 'Altezza troppo bassa per questi ripiani e cassetti.'; return; }
    const h = Math.floor(libero / nr);
    col.elementi.forEach((e) => { if (e.tipo === 'ripiano') e.altezza = h; });
    errore = '';
  }
  // larghezza esterna desiderata → colonne tutte uguali
  let larghezzaVoluta = $state<number | undefined>();
  function distribuisciLarghezza() {
    const L = Number(larghezzaVoluta);
    if (!L) return;
    const f = fiancoDi({ tipo });
    const w = Math.floor((L - (colonne.length + 1) * f) / colonne.length);
    if (w < 10) { errore = 'Larghezza troppo piccola.'; return; }
    colonne.forEach((c) => (c.larghezza = w));
    errore = '';
  }
  function tocca(c: number, pos: number) { colSel = c - 1; elSel = pos; }

  const ANTE: { k: Ante; t: string }[] = [{ k: 'nessuna', t: 'Nessuna' }, { k: 'battente', t: 'A battente' }, { k: 'scorrevole', t: 'Scorrevoli' }, { k: 'ribalta', t: 'A ribalta' }];
  const ruota = () => { rotazione = ((rotazione + 90) % 360) as 0 | 90 | 180 | 270; };

  // ---- salvataggio -----------------------------------------------------------

  // altezza totale: cambia lo spazio in cima, ripiani e cassetti restano come sono.
  // Solo se non basta si accorciano i ripiani (mai i cassetti).
  function impostaAltezza(H: number) {
    if (!H) return;
    const resto = H - (dim.h - cima);
    if (resto >= 0) { cima = Math.round(resto); errore = ''; return; }
    cima = 0; altezzaVoluta = H; distribuisciTutte();
  }
  function ripianiUguali() { const H = dim.h; cima = 0; altezzaVoluta = H; distribuisciTutte(); }
  // ante per tutte le colonne insieme
  const anteTutte = $derived(colonne.length && colonne.every((c) => c.ante === colonne[0].ante) ? colonne[0].ante : undefined);
  // dove stanno i cassetti in mezzo ai ripiani (es. armadio con cassetti)
  const misti = $derived(colonne.some((c) => c.elementi.some((e) => e.tipo === 'cassetto') && c.elementi.some((e) => e.tipo === 'ripiano')));
  function posCassetti(dove: 'basso' | 'meta' | 'alto') {
    for (const c of colonne) {
      const cas = c.elementi.filter((e) => e.tipo === 'cassetto'), rip = c.elementi.filter((e) => e.tipo === 'ripiano');
      const k = dove === 'basso' ? 0 : dove === 'alto' ? rip.length : Math.floor(rip.length / 2);
      c.elementi = [...rip.slice(0, k), ...cas, ...rip.slice(k)];
    }
    elSel = null;
  }
  const dovCassetti = $derived.by(() => {
    const c = colonne.find((x) => x.elementi.some((e) => e.tipo === 'cassetto') && x.elementi.some((e) => e.tipo === 'ripiano'));
    if (!c) return undefined;
    const i = c.elementi.findIndex((e) => e.tipo === 'cassetto'), n = c.elementi.length, nc = c.elementi.filter((e) => e.tipo === 'cassetto').length;
    return i === 0 ? 'basso' : i + nc === n ? 'alto' : 'meta';
  });
  const conCappello = $derived(haCappello({ tipo, materiale, fianchi, cappello }));

  // ---- passi: modello → misure → ripiani e cassetti → posizione ---------------
  const PASSI = ['Tipo', 'Misure', 'Interno', 'Posizione'] as const;
  let passo = $state(es ? 1 : 0);

  // ---- regolazione semplice: totali e numeri, il resto si distribuisce da solo ----
  const conta = (t: TipoElemento) => (colonne[0]?.elementi.filter((e) => e.tipo === t).length ?? 0);
  function impostaNumero(t: TipoElemento, n: number) {
    n = Math.max(0, Math.min(30, n));
    const H = dim.h;
    for (const c of colonne) {
      const altri = c.elementi.filter((e) => e.tipo !== t);
      const simili = c.elementi.filter((e) => e.tipo === t);
      const h = simili[0]?.altezza ?? (t === 'ripiano' ? 40 : 18);
      const nuovi = Array.from({ length: n }, (_, i) => simili[i] ?? { tipo: t, altezza: h });
      // i nuovi si aggiungono dove sono già gli altri dello stesso tipo (cassetti in basso, se non c'erano)
      const primo = c.elementi.findIndex((e) => e.tipo === t);
      if (primo >= 0) { const senza = c.elementi.filter((e) => e.tipo !== t); c.elementi = [...senza.slice(0, primo), ...nuovi, ...senza.slice(primo)]; }
      else c.elementi = t === 'cassetto' ? [...nuovi, ...altri] : [...altri, ...nuovi];
      if (!c.elementi.length) c.elementi = [{ tipo: 'ripiano', altezza: 40 }];
    }
    // stessa altezza totale: si adattano i ripiani (mai i cassetti); senza ripiani cresce il mobile
    if (colonne.some((c) => c.elementi.some((e) => e.tipo === 'ripiano'))) { altezzaVoluta = H; distribuisciTutte(); }
  }
  function impostaColonne(n: number) {
    n = Math.max(1, Math.min(12, n));
    const L = dim.l;
    while (colonne.length < n) colonne.push(clona(colonne[colonne.length - 1]));
    while (colonne.length > n) colonne.pop();
    larghezzaVoluta = L; distribuisciLarghezza();
    colSel = Math.min(colSel, colonne.length - 1);
  }
  function distribuisciTutte() {
    const salva = colSel;
    colonne.forEach((_, i) => { colSel = i; distribuisci(); });
    colSel = salva;
  }
  // trascinando i piani e i divisori nel disegno
  function regola(t: 'piano' | 'divisorio', colonna: number, pos: number, d: number) {
    if (t === 'piano') {
      const c = colonne[colonna - 1], sotto = c?.elementi[pos - 1], sopra = c?.elementi[pos];
      if (!sotto || !sopra) return;
      const dd = Math.max(-(sotto.altezza - 5), Math.min(d, sopra.altezza - 5));
      sotto.altezza += dd; sopra.altezza -= dd;
      colSel = colonna - 1; elSel = pos;
    } else {
      const a = colonne[colonna - 1], b = colonne[colonna];
      if (!a || !b) return;
      const dd = Math.max(-(a.larghezza - 10), Math.min(d, b.larghezza - 10));
      a.larghezza += dd; b.larghezza -= dd;
    }
  }

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    if (colonneTipo) {
      if (!colonne.length) { errore = 'Serve almeno una colonna.'; return; }
      if (colonne.some((c) => !c.elementi.length)) { errore = 'Ogni colonna deve avere almeno un ripiano o un cassetto.'; return; }
      if (colonne.some((c) => !(c.larghezza > 0) || c.elementi.some((x) => !(x.altezza > 0)))) { errore = 'Controlla le misure: devono essere maggiori di zero.'; return; }
    }
    try {
      const nuovoId = idAnteprima;
      await salvaMobile({ ...anteprima, codice: codice || prossimoCodice(magId), nome: nome.trim() || undefined, note: note.trim() || undefined, creato: es?.creato ?? Date.now() });
      chiudi();
      nav.selezione3d = { id: nuovoId }; // si vede subito, selezionato, nel 3D
    } catch (err) { errore = (err as Error).message; }
  }
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare "${nomeMobile(es)}"?`, 'Elimina'))) return;
    try { await eliminaMobile(es.id); chiudi(); avvisa('Mobile eliminato'); }
    catch (err) { errore = (err as Error).message; }
  }
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{es ? `Modifica: ${nomeMobile(es)}` : 'Nuovo mobile'}</h2>

  <!-- i passi: si può saltare avanti e indietro in qualsiasi momento -->
  <div class="passi">
    {#each PASSI as p, i}
      {#if i !== 2 || colonneTipo}
        <button type="button" class:on={passo === i} class:fatto={passo > i} onclick={() => (passo = i)}><b>{i + 1}</b> {p}</button>
      {/if}
    {/each}
  </div>
  {#if errore}<div class="errore">{errore}</div>{/if}

  {#if passo !== 0}
    <!-- anteprima sempre visibile: tocca un ripiano per sceglierlo, trascina i pallini per regolare -->
    <div class="card anteprima">
      <Fronte mobile={anteprima} quote selezione={passo === 2 && elSel != null ? { colonna: colSel + 1, pos: elSel } : undefined}
        onelemento={(c, p) => { tocca(c, p); passo = 2; }} onregola={colonneTipo ? regola : undefined} altezzaMax="26vh" />
      <div class="misure">{Math.round(dim.l)} × {Math.round(dim.p)} × {Math.round(dim.h)} cm{z ? ` · a ${z} cm da terra` : ''}{colonneTipo ? ' · trascina i pallini per regolare' : ''}</div>
    </div>
  {/if}

  {#if passo === 0}
    <!-- ===== 1. che mobile è ===== -->
    <p class="guida">Scegli quello che gli somiglia di più. Le misure si sistemano dopo.</p>
    <div class="modelli">
      {#each MODELLI as md (md.id)}
        {@const prova = { id: 'm-' + md.id, magazzinoId: '', tipo: md.tipo, codice: '', nRipiani: md.valori.nRipiani ?? 0, nCassetti: 0, ...md.valori, x: 0, y: 0, z: 0, creato: 0 } as Mobile}
        <button type="button" class="modello" class:on={modello === md.id} onclick={() => { applicaModello(md); passo = 1; }}>
          <div class="mini"><Fronte mobile={prova} altezzaMax="90px" /></div>
          <span>{md.nome}</span>
        </button>
      {/each}
    </div>
  {:else if passo === 1}
    <!-- ===== 2. misure principali ===== -->
    <div class="riga-campi">
      <label class="campo"><span>Nome (facoltativo)</span><input bind:value={nome} placeholder="es. Scaffale degli attrezzi" /></label>
    </div>
    {#if colonneTipo}
      <div class="riga-campi">
        <label class="campo"><span>Larghezza cm</span><input type="number" inputmode="numeric" value={Math.round(dim.l)} onchange={(e) => { larghezzaVoluta = Number((e.target as HTMLInputElement).value); distribuisciLarghezza(); }} /></label>
        <label class="campo"><span>Altezza cm</span><input type="number" inputmode="numeric" value={Math.round(dim.h)} onchange={(e) => impostaAltezza(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="campo"><span>Profondità cm</span><input type="number" inputmode="numeric" bind:value={profondita} /></label>
      </div>
      <div class="contatori">
        <div class="campo"><span>Colonne</span><div class="stepper"><button type="button" onclick={() => impostaColonne(colonne.length - 1)}>−</button><output>{colonne.length}</output><button type="button" onclick={() => impostaColonne(colonne.length + 1)}>+</button></div></div>
        <div class="campo"><span>Ripiani</span><div class="stepper"><button type="button" onclick={() => impostaNumero('ripiano', conta('ripiano') - 1)}>−</button><output>{conta('ripiano')}</output><button type="button" onclick={() => impostaNumero('ripiano', conta('ripiano') + 1)}>+</button></div></div>
        <div class="campo"><span>Cassetti</span><div class="stepper"><button type="button" onclick={() => impostaNumero('cassetto', conta('cassetto') - 1)}>−</button><output>{conta('cassetto')}</output><button type="button" onclick={() => impostaNumero('cassetto', conta('cassetto') + 1)}>+</button></div></div>
      </div>
      {#if misti}
        <div class="campo"><span>Cassetti</span>
          <div class="scelte">
            <button type="button" class:on={dovCassetti === 'basso'} onclick={() => posCassetti('basso')}>In basso</button>
            <button type="button" class:on={dovCassetti === 'meta'} onclick={() => posCassetti('meta')}>A metà</button>
            <button type="button" class:on={dovCassetti === 'alto'} onclick={() => posCassetti('alto')}>In alto</button>
          </div>
        </div>
      {/if}
      {#if tipo !== 'mensola'}
        <div class="campo"><span>Ante</span>
          <div class="scelte">{#each ANTE as a}<button type="button" class:on={anteTutte === a.k} onclick={() => colonne.forEach((c) => (c.ante = a.k))}>{a.t}</button>{/each}</div>
        </div>
      {/if}
      <p class="guida">Cambiando l'altezza cambia solo lo spazio libero in cima: ripiani e cassetti restano come li hai regolati.
        <button type="button" class="link" onclick={ripianiUguali}>Ripiani tutti uguali</button> · piedi, spazio in cima e altezze una per una in <button type="button" class="link" onclick={() => (passo = 2)}>Interno</button>.</p>
    {:else}
      <div class="riga-campi">
        <label class="campo"><span>Largh. cm</span><input type="number" inputmode="numeric" bind:value={larghezza} /></label>
        <label class="campo"><span>Prof. cm</span><input type="number" inputmode="numeric" bind:value={profondita} /></label>
        <label class="campo"><span>Alt. cm</span><input type="number" inputmode="numeric" bind:value={altezza} /></label>
      </div>
      {#if tipo === 'tavolo'}
        <div class="campo"><span>Ripiani</span>
          <div class="scelte">
            <button type="button" class:on={nRipiani < 2} onclick={() => (nRipiani = 1)}>Solo piano</button>
            <button type="button" class:on={nRipiani >= 2} onclick={() => (nRipiani = 2)}>Piano + ripiano sotto</button>
          </div>
        </div>
      {/if}
    {/if}
    <div class="riga-campi">
      <label class="campo"><span>Materiale</span>
        <select bind:value={materiale}><option value="">—</option><option>metallo</option><option>legno</option><option>truciolato</option><option>plastica</option></select>
      </label>
    </div>
    <SceltaColore bind:valore={colore} />
  {:else if passo === 2 && colonneTipo}
    <!-- ===== 3. interno, una colonna alla volta ===== -->
    <p class="guida">Tocca un ripiano nel disegno o nell'elenco per cambiarlo. L'altezza di un ripiano è lo spazio libero sopra il piano.</p>
    {#if colonne.length > 1}
      <div class="scelte" style="margin-bottom:10px">
        {#each colonne as _, i}<button type="button" class:on={colSel === i} onclick={() => { colSel = i; elSel = null; }}>Colonna {i + 1}</button>{/each}
      </div>
    {/if}
    {#if col}
      <div class="card blocco">
        <div class="riga-campi">
          <label class="campo"><span>Larghezza colonna {colSel + 1} (cm)</span><input type="number" inputmode="numeric" min="5" bind:value={col.larghezza} /></label>
          {#if colonne.length > 1}<button type="button" class="btn piccolo" style="align-self:flex-end;margin-bottom:14px" onclick={copiaSuTutte}><Icona n="copia" s={18} /> Uguale per tutte</button>{/if}
        </div>
        <div class="campo"><span>Ante</span>
          <div class="scelte">{#each ANTE as a}<button type="button" class:on={col.ante === a.k} onclick={() => (col.ante = a.k)}>{a.t}</button>{/each}</div>
        </div>
        <p class="guida" style="margin:0 0 8px">Tocca un elemento per spostarlo su o giù (es. un cassetto a metà) o toglierlo.</p>
        <div class="elementi">
          <!-- bordo in cima: spazio libero e piano di chiusura (uguali per tutto il mobile) -->
          <div class="el bordo">
            <span class="nome"><Icona n="su" s={20} /> In cima</span>
            <label class="chiusura"><input type="checkbox" checked={conCappello} onchange={(e) => (cappello = (e.target as HTMLInputElement).checked)} /> piano</label>
            <div class="stepper piccolo">
              <button type="button" onclick={() => (cima = Math.max(0, cima - 1))} aria-label="Meno spazio in cima">−</button>
              <input type="number" inputmode="numeric" min="0" bind:value={cima} aria-label="Spazio libero in cima, cm" />
              <button type="button" onclick={() => (cima += 1)} aria-label="Più spazio in cima">+</button>
            </div>
          </div>
          {#each [...col.elementi.keys()].reverse() as i (i)}
            {@const el = col.elementi[i]}
            <div class="el" class:sel={elSel === i}>
              <button type="button" class="nome" onclick={() => (elSel = elSel === i ? null : i)}>
                <Icona n={el.tipo === 'cassetto' ? 'cassetto' : 'ripiano'} s={20} />
                {el.tipo === 'cassetto' ? 'Cassetto' : 'Ripiano'}
              </button>
              <div class="stepper piccolo">
                <button type="button" onclick={() => (el.altezza = Math.max(3, el.altezza - 1))} aria-label="Meno">−</button>
                <input type="number" inputmode="numeric" min="3" bind:value={el.altezza} aria-label="Altezza in cm" />
                <button type="button" onclick={() => (el.altezza += 1)} aria-label="Più">+</button>
              </div>
              {#if elSel === i}
                <button type="button" class="icona-btn" onclick={() => sposta(i, 1)} aria-label="Su" disabled={i === col.elementi.length - 1}><Icona n="su" s={20} /></button>
                <button type="button" class="icona-btn" onclick={() => sposta(i, -1)} aria-label="Giù" disabled={i === 0}><Icona n="giu" s={20} /></button>
                <button type="button" class="icona-btn" onclick={() => togli(i)} aria-label="Togli" style="color:var(--danger)"><Icona n="elimina" s={20} /></button>
              {/if}
            </div>
          {/each}
          <!-- bordo in fondo: piedi / zoccolo -->
          {#if tipo !== 'mensola'}
            <div class="el bordo">
              <span class="nome"><Icona n="giu" s={20} /> Piedi</span>
              <div class="stepper piccolo">
                <button type="button" onclick={() => (zoccolo = Math.max(0, (zoccolo ?? zoccoloDi({ tipo })) - 1))} aria-label="Piedi più bassi">−</button>
                <input type="number" inputmode="numeric" min="0" value={zoccolo ?? zoccoloDi({ tipo })} oninput={(e) => (zoccolo = Math.max(0, Number((e.target as HTMLInputElement).value) || 0))} aria-label="Altezza dei piedi, cm" />
                <button type="button" onclick={() => (zoccolo = (zoccolo ?? zoccoloDi({ tipo })) + 1)} aria-label="Piedi più alti">+</button>
              </div>
            </div>
          {/if}
        </div>
        <p class="nota">"In cima" è lo spazio sopra l'ultimo elemento, fin dove arrivano montanti e fianchi; "piano" mette un ripiano di chiusura lassù.</p>
        <div class="azioni" style="margin:10px 0 12px">
          <button type="button" class="btn piccolo" onclick={() => aggiungi('ripiano')}><Icona n="piu" s={18} /> Ripiano</button>
          <button type="button" class="btn piccolo" onclick={() => aggiungi('cassetto')}><Icona n="piu" s={18} /> Cassetto</button>
          {#if colonne.length > 1}<button type="button" class="btn piccolo pericolo" onclick={togliColonna}>Togli colonna</button>{/if}
        </div>
      </div>
    {/if}
    <details class="extra">
      <summary>Costruzione (spessori, fianchi, schienale)</summary>
      <div class="riga-campi">
        <label class="campo"><span>Spessore piani cm</span><input type="number" inputmode="decimal" bind:value={spessore} placeholder={String(spessoreDi({ tipo }))} /></label>
      </div>
      <div class="scelte">
        <button type="button" class:on={fianchi === 'aperti'} onclick={() => (fianchi = 'aperti')}>Fianchi aperti</button>
        <button type="button" class:on={fianchi === 'chiusi'} onclick={() => (fianchi = 'chiusi')}>Fianchi chiusi</button>
        <button type="button" class:on={schienale} onclick={() => (schienale = !schienale)}>{schienale ? '✓ ' : ''}Schienale</button>
      </div>
      <p class="guida">Con i fianchi aperti le scatole possono stare a cavallo di due colonne.</p>
    </details>
  {:else}
    <!-- ===== 4. posizione ===== -->
    <p class="guida">Trascina il mobile dov'è nel magazzino. Il bordo scuro è il davanti, quello da cui prendi le cose.</p>
    <div class="scelte" style="margin-bottom:8px">
      <button type="button" class:on={vista === 'pianta'} onclick={() => (vista = 'pianta')}>Pianta</button>
      <button type="button" class:on={vista === '3d'} onclick={() => (vista = '3d')}>Controlla in 3D</button>
      <button type="button" onclick={ruota}>↻ Ruota</button>
    </div>
    <div class="card" style="padding:6px;margin-bottom:14px">
      {#if vista === '3d'}
        <Vista3D magazzinoId={magId} {anteprima} altezza="40vh" />
      {:else}
        <Pianta magazzinoId={magId} {anteprima} onsposta={(_: string, nx: number, ny: number) => { x = nx; y = ny; }} altezzaMax="40vh" />
      {/if}
    </div>
    {#if colonneTipo || tipo === 'pannello'}
      <label class="campo"><span>Appeso al muro? Altezza da terra (cm)</span><input type="number" inputmode="numeric" bind:value={z} placeholder="0 = appoggiato a terra" /></label>
    {/if}
    <label class="campo"><span>Note</span><textarea bind:value={note}></textarea></label>
  {/if}

  <div class="azioni fondo">
    {#if passo > 0}<button type="button" class="btn" onclick={() => (passo = passo === 3 && !colonneTipo ? 1 : passo - 1)}>Indietro</button>{/if}
    {#if passo < 3}<button type="button" class="btn {es ? '' : 'primario'}" onclick={() => (passo = passo === 1 && !colonneTipo ? 3 : passo + 1)}>Avanti</button>{/if}
    {#if es || passo === 3}<button type="submit" class="btn primario">Salva</button>{/if}
  </div>
  {#if !es && passo > 0 && passo < 3}<button type="submit" class="btn largo" style="margin-top:8px">Salva così</button>{/if}
  {#if es}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina mobile</button>{/if}
</form>

<style>
  .link { border: 0; background: none; color: var(--accent-text); font-weight: 700; padding: 0; text-decoration: underline; }
  .modelli { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; margin-bottom: 14px; }
  .modello { border: 2px solid var(--line); background: var(--card); color: var(--ink); border-radius: 14px; padding: 8px; display: flex; flex-direction: column; align-items: center; gap: 6px; font-weight: 600; font-size: 14px; }
  .modello.on { border-color: var(--accent); background: var(--accent-soft); }
  .modello .mini { width: 100%; height: 96px; display: grid; place-items: center; pointer-events: none; }
  .contatori { display: flex; gap: 10px; flex-wrap: wrap; }
  .contatori .campo { flex: 1 1 100px; }
  .stepper.piccolo button { width: 36px; height: 40px; font-size: 20px; }
  .stepper.piccolo input { width: 52px; border: 0; text-align: center; font-size: 17px; font-weight: 700; padding: 0; }
  .anteprima { padding: 10px; margin-bottom: 14px; position: sticky; top: -8px; z-index: 2; box-shadow: 0 6px 16px #0000001a; }
  .misure { text-align: center; font-size: 14px; color: var(--ink2); padding-top: 4px; }
  .blocco { padding: 14px 14px 4px; margin-bottom: 14px; }
  .elementi { display: flex; flex-direction: column; gap: 6px; }
  .el { display: flex; align-items: center; gap: 4px; background: var(--fill); border-radius: 12px; padding: 4px 4px 4px 6px; border: 2px solid transparent; }
  .el.sel { border-color: var(--accent); background: var(--accent-soft); }
  .el .nome { flex: 1; display: flex; align-items: center; gap: 8px; border: 0; background: transparent; font-weight: 600; text-align: left; min-height: 44px; }
  .el input { width: 76px; border: 1px solid var(--line); border-radius: 10px; padding: 8px; font-size: 17px; text-align: center; }
  .el .icona-btn { width: 40px; height: 40px; }
  .el .icona-btn:disabled { opacity: 0.25; }
  .el.bordo { background: transparent; border: 2px dashed var(--line); }
  .el.bordo .nome { color: var(--ink2); }
  .chiusura { display: flex; align-items: center; gap: 4px; font-size: 14px; font-weight: 600; color: var(--ink2); margin-right: 4px; }
  .chiusura input { width: 20px; height: 20px; accent-color: var(--accent); margin: 0; }
  .nota { font-size: 13px; color: var(--ink2); margin: 6px 0 12px; }
</style>
