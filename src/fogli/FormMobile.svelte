<script lang="ts">
  import SceltaColore from '../components/SceltaColore.svelte';
  // Editor completo di un mobile: modello di partenza, colonne, ripiani e cassetti con le loro
  // altezze, ante, zoccolo, quota da terra, misure, posizione in pianta e anteprima 3D.
  import Scheda from '../components/Scheda.svelte';
  import Sezione from '../components/Sezione.svelte';
  import Misure from '../components/Misure.svelte';
  import Contatore from '../components/Contatore.svelte';
  import Scelte from '../components/Scelte.svelte';
  import Icona from '../components/Icona.svelte';
  import Fronte from '../components/Fronte.svelte';
  import Pianta from '../components/Pianta.svelte';
  import Vista3D from '../components/Vista3DPigra.svelte';
  import { S, mob, uid, salvaMobile, eliminaMobile, prossimoCodice, posizioneLibera, nomeMobile, ETICHETTA_TIPO, vaniDi, scatoleIn, oggettiIn } from '../lib/store.svelte';
  import { MODELLI, aColonne, dimMobile, fiancoDi, spessoreDi, zoccoloDi, colonneDi, haCappello, type Modello } from '../lib/geometria';
  import { chiudiTutto, apriSopra, avvisa, chiedi, nav, guardia } from '../lib/nav.svelte';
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

  const ANTE: [Ante, string][] = [['nessuna', 'Nessuna'], ['battente', 'A battente'], ['scorrevole', 'Scorrevoli'], ['ribalta', 'A ribalta']];
  const MATERIALI = [['', 'Automatico'], ['metallo', 'Metallo'], ['legno', 'Legno'], ['truciolato', 'Truciolato'], ['plastica', 'Plastica']] as const;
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

  const stato = $derived(JSON.stringify([nome, note, modello, tipo, nRipiani, colonne, profondita, zoccolo, cima, cappello, spessore, z, fianchi, schienale, larghezza, altezza, materiale, colore, rotazione, x, y]));
  async function salva() {
    if (colonneTipo) {
      if (!colonne.length) throw new Error('Serve almeno una colonna.');
      if (colonne.some((c) => !c.elementi.length)) throw new Error('Ogni colonna deve avere almeno un ripiano o un cassetto.');
      if (colonne.some((c) => !(c.larghezza > 0) || c.elementi.some((x) => !(x.altezza > 0)))) throw new Error('Controlla le misure: devono essere maggiori di zero.');
    }
    await salvaMobile({ ...anteprima, codice: codice || prossimoCodice(magId), nome: nome.trim() || undefined, note: note.trim() || undefined, creato: es?.creato ?? Date.now() });
  }
  function dopo() { nav.selezione3d = { id: idAnteprima }; } // si vede subito, scelto, nel 3D
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare "${nomeMobile(es)}"?`, 'Elimina'))) return;
    await eliminaMobile(es.id); chiudiTutto(); avvisa('Mobile eliminato');
  }
  /** "Sposta": si chiude la scheda e lo si sposta nella mappa, come le scatole e gli oggetti. */
  async function spostaNel3D() {
    if (guardia.attuale?.sporca() && !(await guardia.attuale.salva())) return;
    chiudiTutto(); nav.selezione3d = { id: idAnteprima, sposta: true };
  }
  // ---- cosa contiene, ripiano per ripiano ----
  const contenuto = $derived((S.rev, es ? vaniDi(es.id).map((v) => ({ v, sc: scatoleIn(v.id), og: oggettiIn({ vanoId: v.id }) })).filter((q) => q.sc.length + q.og.length) : []));
  const nCose = $derived(contenuto.reduce((t, q) => t + q.sc.length + q.og.length, 0));
  // sezioni aperte: per un mobile nuovo si parte dal tipo, poi dalle misure
  let apCont = $state(false), apTipo = $state(!es), apMisure = $state(!!es), apInt = $state(false), apAspetto = $state(false), apPos = $state(false), apNote = $state(false);
  let unaPerUna = $state(false);
  const plur = (n: number, u: string, t: string) => `${n} ${n === 1 ? u : t}`;
</script>

<Scheda etichetta={apTipo && !es ? 'Mobile' : ETICHETTA_TIPO[tipo]} icona={tipo === 'pavimento' ? 'zona' : tipo} bind:nome segnaposto="Nome (facoltativo)" {stato} nuovo={!es} bind:errore onsalva={salva} {dopo} onelimina={elimina} nomeElimina="mobile"
  sotto="{Math.round(dim.l)} × {Math.round(dim.p)} × {Math.round(dim.h)} cm{z ? ` · a ${z} cm da terra` : ''}">

  {#if !(apTipo && !es)}
    <!-- disegno sempre in vista: si tocca un ripiano per sceglierlo, si trascinano i pallini per regolare -->
    <div class="card anteprima">
      <Fronte mobile={anteprima} quote selezione={apInt && elSel != null ? { colonna: colSel + 1, pos: elSel } : undefined}
        onelemento={(c, p) => { tocca(c, p); apInt = true; unaPerUna = true; }} onregola={colonneTipo ? regola : undefined} altezzaMax="22vh" />
    </div>
  {/if}

  {#if es}
    <Sezione icona="scatola" titolo="Contenuto" riass={nCose ? plur(nCose, 'cosa', 'cose') : 'vuoto'} bind:aperta={apCont}>
      {#each contenuto as q (q.v.id)}
        <div class="vano-t">{q.v.nome}</div>
        <div class="cose">
          {#each q.sc as s (s.id)}<button type="button" onclick={() => apriSopra({ k: 'scatola', id: s.id })}><i>{s.numero}</i>{s.scritta || `Scatola ${s.numero}`}<Icona n="avanti" s={16} /></button>{/each}
          {#each q.og as o (o.id)}<button type="button" onclick={() => apriSopra({ k: 'oggetto', id: o.id })}>{o.nome}{o.quantita ? ` × ${o.quantita}` : ''}<Icona n="avanti" s={16} /></button>{/each}
        </div>
      {:else}<p class="nota">Niente. Per metterci qualcosa toccalo nella mappa e scegli Aggiungi.</p>{/each}
    </Sezione>
  {:else}
    <Sezione icona="cubo" titolo="Tipo" riass={MODELLI.find((x) => x.id === modello)?.nome ?? ''} bind:aperta={apTipo}>
      <p class="nota" style="margin:0 0 10px">Scegli quello che gli somiglia di più: poi si regola tutto.</p>
      <div class="modelli">
        {#each MODELLI as md (md.id)}
          {@const prova = { id: 'm-' + md.id, magazzinoId: '', tipo: md.tipo, codice: '', nRipiani: md.valori.nRipiani ?? 0, nCassetti: 0, ...md.valori, x: 0, y: 0, z: 0, creato: 0 } as Mobile}
          <button type="button" class="modello" class:on={modello === md.id} onclick={() => { applicaModello(md); apTipo = false; apMisure = true; }}>
            <div class="mini"><Fronte mobile={prova} altezzaMax="80px" /></div><span>{md.nome}</span>
          </button>
        {/each}
      </div>
    </Sezione>
  {/if}

  <Sezione icona="righello" titolo="Misure" riass="{Math.round(dim.l)} × {Math.round(dim.p)} × {Math.round(dim.h)} cm" bind:aperta={apMisure}>
    {#if colonneTipo}
      <Misure l={Math.round(dim.l)} p={profondita} h={Math.round(dim.h)} onset={(k, v) => { if (k === 'l') { larghezzaVoluta = v; distribuisciLarghezza(); } else if (k === 'p') profondita = v; else impostaAltezza(v ?? 0); }} />
      <p class="nota">Cambiando l'altezza cambia solo lo spazio libero in cima: ripiani e cassetti restano come sono.</p>
    {:else}
      <Misure l={larghezza} p={profondita} h={altezza} tipiche={{ l: Math.round(dim.l), p: Math.round(dim.p), h: Math.round(dim.h) }} onset={(k, v) => { if (k === 'l') larghezza = v; else if (k === 'p') profondita = v; else altezza = v; }} />
    {/if}
  </Sezione>

  {#if colonneTipo}
    <Sezione icona="ripiano" titolo="Ripiani e cassetti" riass={[conta('ripiano') ? plur(conta('ripiano'), 'ripiano', 'ripiani') : '', conta('cassetto') ? plur(conta('cassetto'), 'cassetto', 'cassetti') : '', colonne.length > 1 ? `${colonne.length} colonne` : ''].filter(Boolean).join(', ')} bind:aperta={apInt}>
      <div class="riga-c"><span>Colonne</span><Contatore nome="Colonne" min={1} max={12} valore={colonne.length} onset={impostaColonne} /></div>
      <div class="riga-c"><span>Ripiani</span><Contatore nome="Ripiani" max={30} valore={conta('ripiano')} onset={(v) => impostaNumero('ripiano', v)} /></div>
      <div class="riga-c"><span>Cassetti</span><Contatore nome="Cassetti" max={30} valore={conta('cassetto')} onset={(v) => impostaNumero('cassetto', v)} /></div>
      {#if misti}<Scelte titolo="I cassetti stanno" voci={[['basso', 'In basso'], ['meta', 'A metà'], ['alto', 'In alto']]} valore={dovCassetti as 'basso' | 'meta' | 'alto' | undefined} onscegli={posCassetti} />{/if}
      <div class="azioni" style="margin-bottom:10px">
        <button type="button" class="btn piccolo" onclick={ripianiUguali}>Tutti uguali</button>
        <button type="button" class="btn piccolo" class:scuro={unaPerUna} onclick={() => (unaPerUna = !unaPerUna)}>Una per una</button>
      </div>
      {#if unaPerUna && col}
        {#if colonne.length > 1}
          <Scelte voci={colonne.map((_, i) => [String(i), `Colonna ${i + 1}`] as const)} valore={String(colSel)} onscegli={(k) => { colSel = +k; elSel = null; }} scorri={colonne.length > 3} />
          <div class="riga-c"><span>Larga</span><Contatore nome="Larghezza colonna" min={5} valore={Math.round(col.larghezza)} onset={(v) => (col.larghezza = v)} unita="cm" /></div>
        {/if}
        <div class="elementi">
          <!-- in cima: spazio libero e piano di chiusura (uguali per tutto il mobile) -->
          <div class="el bordo"><span class="ne">In cima<small>spazio libero</small></span><Contatore piccolo nome="Spazio in cima" valore={cima} onset={(v) => (cima = v)} /></div>
          <label class="el bordo"><span class="ne">Piano di chiusura</span><input type="checkbox" class="interruttore" checked={conCappello} onchange={(e) => (cappello = (e.target as HTMLInputElement).checked)} /></label>
          {#each [...col.elementi.keys()].reverse() as i (i)}
            {@const el = col.elementi[i]}
            <div class="el" class:sel={elSel === i}>
              <button type="button" class="ne" onclick={() => (elSel = elSel === i ? null : i)}><Icona n={el.tipo === 'cassetto' ? 'cassetto' : 'ripiano'} s={20} />{el.tipo === 'cassetto' ? 'Cassetto' : 'Ripiano'}</button>
              <Contatore piccolo nome="Altezza" min={3} valore={el.altezza} onset={(v) => (el.altezza = v)} />
              {#if elSel === i}
                <span class="mosse">
                  <button type="button" onclick={() => sposta(i, 1)} aria-label="Su" disabled={i === col.elementi.length - 1}><Icona n="su" s={20} /></button>
                  <button type="button" onclick={() => sposta(i, -1)} aria-label="Giù" disabled={i === 0}><Icona n="giu" s={20} /></button>
                  <button type="button" onclick={() => togli(i)} aria-label="Togli" style="color:var(--danger)"><Icona n="elimina" s={20} /></button>
                </span>
              {/if}
            </div>
          {/each}
          {#if tipo !== 'mensola'}
            <div class="el bordo"><span class="ne">Piedi</span><Contatore piccolo nome="Piedi" valore={zoccolo ?? zoccoloDi({ tipo })} onset={(v) => (zoccolo = v)} /></div>
          {/if}
        </div>
        <p class="nota">Centimetri. Per un ripiano è lo spazio libero sopra il piano. Tocca un elemento per spostarlo su o giù, o toglierlo.</p>
        <div class="azioni" style="margin-top:10px">
          <button type="button" class="btn piccolo" onclick={() => aggiungi('ripiano')}><Icona n="piu" s={18} /> Ripiano</button>
          <button type="button" class="btn piccolo" onclick={() => aggiungi('cassetto')}><Icona n="piu" s={18} /> Cassetto</button>
          {#if colonne.length > 1}
            <button type="button" class="btn piccolo" onclick={copiaSuTutte}><Icona n="copia" s={18} /> Uguale per tutte</button>
            <button type="button" class="btn piccolo pericolo" onclick={togliColonna}>Togli colonna</button>
          {/if}
        </div>
        {#if colonne.length > 1 && tipo !== 'mensola'}<div style="margin-top:12px"><Scelte titolo="Ante di questa colonna" voci={ANTE} valore={col.ante} onscegli={(k) => (col.ante = k)} /></div>{/if}
      {/if}
    </Sezione>
  {:else if tipo === 'tavolo'}
    <Sezione icona="ripiano" titolo="Ripiani e cassetti" riass={nRipiani < 2 ? 'solo piano' : 'piano e ripiano sotto'} bind:aperta={apInt}>
      <Scelte voci={[['1', 'Solo piano'], ['2', 'Piano + ripiano sotto']]} valore={nRipiani < 2 ? '1' : '2'} onscegli={(k) => (nRipiani = +k)} />
    </Sezione>
  {/if}

  <Sezione icona="pennello" titolo="Aspetto" riass={[materiale, anteTutte && anteTutte !== 'nessuna' ? 'ante ' + ANTE.find((a) => a[0] === anteTutte)![1].toLowerCase() : ''].filter(Boolean).join(', ')} bind:aperta={apAspetto}>
    <Scelte titolo="Materiale" voci={MATERIALI} valore={materiale as ''} onscegli={(k) => (materiale = k)} />
    <SceltaColore bind:valore={colore} />
    {#if colonneTipo}
      {#if tipo !== 'mensola'}<Scelte titolo="Ante" voci={ANTE} valore={anteTutte} onscegli={(k) => colonne.forEach((c) => (c.ante = k))} />{/if}
      <Scelte titolo="Fianchi" voci={[['aperti', 'Aperti'], ['chiusi', 'Chiusi']]} valore={fianchi} onscegli={(k) => (fianchi = k)} />
      <label class="interr"><span>Schienale</span><input type="checkbox" class="interruttore" bind:checked={schienale} /></label>
      <div class="riga-c"><span>Spessore dei piani</span><Contatore nome="Spessore" min={1} max={20} valore={spessore ?? spessoreDi({ tipo })} onset={(v) => (spessore = v)} unita="cm" /></div>
    {/if}
  </Sezione>

  <Sezione icona="punto" titolo="Posizione" riass={z ? `a ${z} cm da terra` : ''} bind:aperta={apPos}>
    <div class="azioni" style="margin-bottom:12px">
      {#if es}<button type="button" class="btn" onclick={spostaNel3D}><Icona n="croce" s={18} /> Sposta</button>{/if}
      <button type="button" class="btn" onclick={ruota}><Icona n="gira" s={18} /> Gira</button>
    </div>
    <Scelte voci={[['pianta', 'Pianta'], ['3d', '3D']]} valore={vista} onscegli={(k) => (vista = k)} />
    <div class="dis">
      {#if vista === '3d'}<Vista3D magazzinoId={magId} {anteprima} altezza="38vh" />
      {:else}<Pianta magazzinoId={magId} {anteprima} onsposta={(_: string, nx: number, ny: number) => { x = nx; y = ny; }} altezzaMax="38vh" />{/if}
    </div>
    <p class="nota">Trascinalo dov'è davvero. Il bordo scuro è il davanti.</p>
    {#if colonneTipo || tipo === 'pannello'}
      <div class="riga-c" style="margin-top:10px"><span>Appeso al muro, cm da terra<small>0 = appoggiato a terra</small></span><Contatore nome="Altezza da terra" valore={z} onset={(v) => (z = v)} /></div>
    {/if}
  </Sezione>

  <Sezione icona="nota" titolo="Note" riass={note.trim().split('\n')[0]} bind:aperta={apNote}>
    <label class="campo"><textarea bind:value={note} aria-label="Note"></textarea></label>
  </Sezione>
</Scheda>

<style>
  .modelli { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 8px; }
  .modello { border: 2px solid var(--line); background: var(--card); color: var(--ink); border-radius: 14px; padding: 8px; display: flex; flex-direction: column; align-items: center; gap: 6px; font-weight: 600; font-size: 14px; }
  .modello.on { border-color: var(--accent); background: var(--accent-soft); }
  .modello .mini { width: 100%; height: 84px; display: grid; place-items: center; pointer-events: none; }
  .anteprima { padding: 8px; position: sticky; top: -8px; z-index: 2; box-shadow: 0 6px 16px #0000001a; flex: none; }
  .vano-t { font-size: 13px; font-weight: 600; color: var(--ink2); padding: 8px 0 4px; }
  .vano-t:first-child { padding-top: 0; }
  .cose { display: flex; flex-direction: column; background: var(--fill); border-radius: 12px; overflow: hidden; }
  .cose button { display: flex; align-items: center; gap: 8px; border: 0; background: none; color: var(--ink); font-size: 16px; font-weight: 600; text-align: left; padding: 11px 12px; }
  .cose button + button { border-top: 1px solid var(--line); }
  .cose button :global(svg) { margin-left: auto; color: var(--ink3); }
  .cose i { font-style: normal; flex: none; min-width: 26px; height: 24px; padding: 0 4px; border-radius: 7px; background: var(--accent); color: var(--accent-ink); display: grid; place-items: center; font-weight: 850; font-size: 13px; }
  .elementi { display: flex; flex-direction: column; gap: 6px; }
  .el { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; background: var(--bg); border-radius: 12px; padding: 5px 6px 5px 12px; border: 2px solid transparent; min-height: 48px; }
  .el.sel { border-color: var(--accent); background: var(--accent-soft); }
  .el.bordo { background: none; border: 2px dashed var(--line); }
  .ne { flex: 1; display: flex; align-items: center; gap: 8px; border: 0; background: none; color: var(--ink); font-weight: 600; font-size: 16px; text-align: left; padding: 4px 0; }
  .ne small { font-weight: 400; color: var(--ink2); font-size: 13px; }
  .mosse { display: flex; width: 100%; justify-content: flex-end; gap: 6px; }
  .mosse button { width: 46px; height: 40px; border: 0; border-radius: 10px; background: var(--card); color: var(--ink); display: grid; place-items: center; }
  .mosse button:disabled { opacity: .3; }
  .dis { border: 1px solid var(--line); border-radius: 14px; padding: 4px; overflow: hidden; }
</style>
