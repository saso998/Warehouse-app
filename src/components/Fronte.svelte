<script lang="ts">
  // Vista frontale di un mobile, come lo vedi stando davanti.
  // Ripiani, cassetti e scatole sono toccabili; quello cercato è evidenziato.
  // In modalità editor (quote) mostra le misure e permette di scegliere un elemento.
  import { S, layoutVano, layoutOggetti, oggettiIn, type BoxDisegno } from '../lib/store.svelte';
  import { aColonne, chiaveVano, dimMobile, geometriaMobile, tratteAnte, vaniPrevisti } from '../lib/geometria';
  import type { Mobile, Scatola, TipoVano } from '../lib/types';

  let {
    mobile, evidVano, evidScatola, anteprima, onvano, onscatola, altezzaMax = '48vh',
    quote = false, selezione, onelemento, raggiX = false, onregola,
  }: {
    mobile: Mobile;
    evidVano?: string;
    evidScatola?: string;
    anteprima?: Scatola;
    onvano?: (id: string) => void;
    onscatola?: (id: string) => void;
    altezzaMax?: string;
    quote?: boolean; // mostra le misure (editor)
    selezione?: { colonna: number; pos: number }; // elemento selezionato nell'editor
    onelemento?: (colonna: number, pos: number) => void;
    raggiX?: boolean; // le scatole davanti diventano trasparenti per vedere quelle dietro
    /** editor: trascinando un piano (su/giù) o un divisorio (destra/sinistra) arriva la variazione in cm */
    onregola?: (tipo: 'piano' | 'divisorio', colonna: number, pos: number, delta: number) => void;
  } = $props();

  // ---- maniglie per regolare piani e divisori trascinandoli ----
  let svgEl: SVGSVGElement;
  let reg: { tipo: 'piano' | 'divisorio'; colonna: number; pos: number; start: number; fatto: number } | null = null;
  const puntoSvg = (e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svgEl.getScreenCTM()!.inverse());
  function iniziaRegola(e: PointerEvent, tipo: 'piano' | 'divisorio', colonna: number, pos: number) {
    e.stopPropagation(); e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = puntoSvg(e);
    reg = { tipo, colonna, pos, start: tipo === 'piano' ? p.y : p.x, fatto: 0 };
  }
  function muoviRegola(e: PointerEvent) {
    if (!reg || !onregola) return;
    const p = puntoSvg(e);
    const tot = Math.round(reg.tipo === 'piano' ? reg.start - p.y : p.x - reg.start);
    const d = tot - reg.fatto;
    if (d) { onregola(reg.tipo, reg.colonna, reg.pos, d); reg.fatto = tot; }
  }

  const C = {
    montante: '#3d5f8c', trave: '#e07a1f', legno: '#c49a64', legnoScuro: '#8a5a2e', metallo: '#9aa1a9',
    ink: '#1d1f23', ink2: '#5f6470', accento: '#e8951c', soft: '#fdf0dc',
  };
  const coloreScatola = (s: Scatola) => {
    if (s.materiale === 'plastica trasparente') return '#d6e8f0';
    if (s.colore && s.colore !== '#c09564') return s.colore;
    return { cartone: '#c9a06a', plastica: '#4f86c6', legno: '#a8753f', metallo: '#9aa0a6', 'plastica trasparente': '#d6e8f0', carta: '#c4a06a', tela: '#a6865a' }[s.materiale];
  };
  const testoSu = (hex: string) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
    const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return l > 140 ? '#1d1f23' : '#ffffff';
  };
  const schiarisci = (hex: string, k: number) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
    const f = (c: number) => Math.round(c + (255 - c) * k).toString(16).padStart(2, '0');
    return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
  };

  // vani previsti collegati a quelli salvati (per contenuti e tocchi)
  const idVano = $derived.by(() => {
    S.rev;
    const salvati = S.vani.filter((v) => v.mobileId === mobile.id);
    const mappa = new Map<string, string>();
    for (const p of vaniPrevisti(mobile)) {
      const v = salvati.find((x) => chiaveVano(x) === chiaveVano(p));
      if (v) mappa.set(chiaveVano(p), v.id);
    }
    return mappa;
  });
  const vid = (tipo: TipoVano, indice: number, colonna = 1) => idVano.get(chiaveVano({ tipo, indice, colonna }));

  const D = $derived(dimMobile(mobile));
  const W = $derived(D.l), H = $derived(D.h);
  const fs = $derived(Math.max(10, Math.min(Math.max(W, 60), Math.max(H, 60)) * 0.075));
  const legno = $derived(mobile.materiale === 'legno' || mobile.materiale === 'truciolato');
  const coloreCorpo = $derived(mobile.colore && mobile.colore !== '#8a8f98' ? mobile.colore : legno ? C.legno : mobile.tipo === 'scaffale' ? C.montante : C.metallo);

  // --- bande (ripiani/piani) e cassetti, in coordinate SVG (y verso il basso) ---
  type Banda = { tipo: TipoVano; indice: number; colonna: number; pos: number; x0: number; x1: number; yPiano: number; spazio: number; etichetta: string };
  type Cassetto = { indice: number; colonna: number; pos: number; x0: number; x1: number; y0: number; y1: number };
  const geo = $derived(aColonne(mobile) ? geometriaMobile(mobile) : null);
  const multi = $derived((geo?.colonne.length ?? 1) > 1);

  const bande = $derived.by((): Banda[] => {
    if (geo) {
      return geo.colonne.flatMap((c) => c.elementi.filter((e) => e.tipo === 'ripiano').map((e) => ({
        tipo: 'ripiano' as TipoVano, indice: e.indice, colonna: c.n, pos: e.pos, x0: c.x0, x1: c.x1,
        yPiano: H - e.y0, spazio: e.y1 - e.y0, etichetta: `${e.indice}°`,
      })));
    }
    if (mobile.tipo === 'tavolo') {
      const out: Banda[] = [{ tipo: 'piano', indice: 1, colonna: 1, pos: 0, x0: 0, x1: W, yPiano: 0, spazio: 60, etichetta: 'Piano' }];
      if (mobile.nRipiani >= 2) out.push({ tipo: 'piano', indice: 2, colonna: 1, pos: 1, x0: 6, x1: W - 6, yPiano: H - 14, spazio: H - 26, etichetta: 'Sotto' });
      return out;
    }
    if (mobile.tipo === 'zona') return [{ tipo: 'zona', indice: 1, colonna: 1, pos: 0, x0: 0, x1: W, yPiano: H, spazio: H - 6, etichetta: '' }];
    return [];
  });
  const cassetti = $derived.by((): Cassetto[] =>
    geo ? geo.colonne.flatMap((c) => c.elementi.filter((e) => e.tipo === 'cassetto').map((e) => ({
      indice: e.indice, colonna: c.n, pos: e.pos, x0: c.x0, x1: c.x1, y0: H - e.y1, y1: H - e.y0,
    }))) : []);

  function boxes(vanoId: string | undefined, larghezza: number): BoxDisegno[] {
    S.rev;
    const extra = anteprima && anteprima.vanoId === vanoId && !anteprima.dentroScatolaId ? anteprima : undefined;
    const prof = dimMobile(mobile).p;
    if (!vanoId) return extra ? layoutVano('__nuovo__', larghezza, extra, prof) : [];
    return layoutVano(vanoId, larghezza, extra, prof);
  }
  const nInCassetto = (id?: string) => (id ? oggettiIn({ vanoId: id }).length + S.scatole.filter((s) => s.vanoId === id && !s.dentroScatolaId).length : 0);

  // spazio sopra (scatole appoggiate sul tavolo) e margini per etichette e misure
  const sopra = $derived.by(() => {
    if (mobile.tipo !== 'tavolo') return 0;
    return Math.max(10, ...boxes(vid('piano', 1), W).map((b) => b.h + 6));
  });
  const ML = $derived(mobile.tipo === 'tavolo' ? 62 : multi ? (quote ? 30 : 8) : 30);
  const MB = $derived(quote ? 28 : 12);
  const ante = $derived(geo && geo.colonne.some((c) => c.ante === 'battente') ? Math.min(30, Math.max(...geo.colonne.map((c) => (c.x1 - c.x0) / 2))) : 0);
  const vb = $derived(`${-ML - ante} ${-12 - sopra} ${W + ML + 2 * ante + 10} ${H + 12 + sopra + MB}`);

  function clic(e: Event, f: () => void) { e.stopPropagation(); f(); }
  const evid = (id?: string) => !!id && id === evidVano;
  const scelto = (colonna: number, pos: number) => !!selezione && selezione.colonna === colonna && selezione.pos === pos;
  function toccaElemento(e: Event, colonna: number, pos: number, id?: string) {
    if (onelemento) clic(e, () => onelemento(colonna, pos));
    else if (id && onvano) clic(e, () => onvano(id));
  }
</script>

<svg bind:this={svgEl} viewBox={vb} style="width:100%;max-height:{altezzaMax};display:block;touch-action:{onregola ? 'none' : 'auto'}" role="img" aria-label="Vista frontale">
  <defs>
    <pattern id="fori-{mobile.id}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="0.9" fill="#00000030" /></pattern>
  </defs>

  {#if (mobile.z ?? 0) > 0}
    <!-- appeso al muro: niente pavimento, solo l'indicazione dell'altezza -->
    <text x={W / 2} y={H + 10} text-anchor="middle" font-size={fs * 0.7} fill={C.ink2}>a {mobile.z} cm da terra</text>
  {:else}
    <line x1={-ML - ante} x2={W + ante + 10} y1={H} y2={H} stroke="#c9c5bc" stroke-width="1.5" />
  {/if}

  <!-- ===== mobili a colonne: telaio ===== -->
  {#if geo}
    {#if mobile.schienale}<rect x={geo.fianco} y={0} width={W - 2 * geo.fianco} height={H - geo.zoccolo} fill={schiarisci(coloreCorpo, 0.72)} />{/if}
    {#if mobile.tipo === 'mensola'}
      <!-- staffe -->
      {#each [W * 0.15, W * 0.85] as bx}<path d="M{bx - 1.5} {H} h3 v12 l-3 -3z" fill={C.ink2} />{/each}
    {:else if mobile.fianchi === 'chiusi' || legno || mobile.tipo !== 'scaffale'}
      <!-- fianchi pieni, divisori e cappello -->
      {#each [0, ...geo.colonne.map((c) => c.x1)] as x}<rect {x} y="0" width={geo.fianco} height={H} fill={coloreCorpo} />{/each}
      {#if geo.cappello}<rect x="0" y="0" width={W} height={geo.sp} fill={coloreCorpo} />{/if}
      {#if geo.zoccolo > 0}<rect x="0" y={H - geo.zoccolo} width={W} height={geo.zoccolo} fill={coloreCorpo} opacity="0.85" />{/if}
      {#if mobile.tipo === 'cassettiera' && geo.zoccolo >= 10}{#each [8, W - 8] as cx}<circle {cx} cy={H - 3} r="3" fill="#222" />{/each}{/if}
    {:else}
      <!-- scaffale metallico: montanti -->
      {#each [0, ...geo.colonne.map((c) => c.x1)] as x}<rect {x} y={geo.cappello ? 0 : -4} width={geo.fianco} height={H + (geo.cappello ? 0 : 4)} fill={coloreCorpo} rx="1" />{/each}
      {#if geo.cappello}{#each geo.colonne as c}<rect x={c.x0} y="0" width={c.x1 - c.x0} height={geo.sp} fill={C.montante} opacity="0.75" />{/each}{/if}
    {/if}

    <!-- ante aperte -->
    {#each geo.colonne as c (c.n)}
      {#each tratteAnte(c, geo.sp) as t}
      {@const ya = H - t.y1}
      {@const yb = H - t.y0}
      {#if c.ante === 'battente'}
        {@const half = !multi && c.x1 - c.x0 > 70}
        {@const lw = Math.min(ante, (c.x1 - c.x0) / (half ? 2 : 1))}
        {@const ultima = c.n === geo.colonne.length}
        <!-- colonne con anta singola: cerniera a sinistra, l'ultima a destra -->
        {#if !multi || !ultima}
          <polygon points="{c.x0 - geo.fianco},{ya} {c.x0 - geo.fianco - lw},{ya + 8} {c.x0 - geo.fianco - lw},{yb - 6} {c.x0 - geo.fianco},{yb}" fill={coloreCorpo} opacity="0.45" />
        {/if}
        {#if half || !multi || ultima}
          <polygon points="{c.x1 + geo.fianco},{ya} {c.x1 + geo.fianco + lw},{ya + 8} {c.x1 + geo.fianco + lw},{yb - 6} {c.x1 + geo.fianco},{yb}" fill={coloreCorpo} opacity="0.45" />
        {/if}
      {:else if c.ante === 'scorrevole'}
        <rect x={c.x0 + (c.x1 - c.x0) / 2} y={ya} width={(c.x1 - c.x0) / 2} height={yb - ya} fill={coloreCorpo} opacity="0.35" stroke={coloreCorpo} stroke-dasharray="4 3" />
      {:else if c.ante === 'ribalta'}
        <rect x={c.x0} y={ya - 10} width={c.x1 - c.x0} height="6" fill={coloreCorpo} opacity="0.45" />
      {/if}
      {/each}
    {/each}
  {/if}

  <!-- ===== tavolo, pannello, zona ===== -->
  {#if mobile.tipo === 'tavolo'}
    {@const yP = H - D.h}
    {#each [4, W - 10] as x}<rect {x} y={yP} width="6" height={D.h} fill={C.metallo} />{/each}
    <rect x="-4" y={yP} width={W + 8} height="5" fill={C.legno} rx="1" />
    {#if mobile.nRipiani >= 2}<rect x="4" y={H - 14} width={W - 8} height="3" fill={C.legno} />{/if}
  {/if}
  {#if mobile.tipo === 'pannello'}
    {@const id = vid('pannello', 1)}
    {@const og = id ? oggettiIn({ vanoId: id }) : []}
    <g role="button" tabindex="-1" onclick={(e) => id && onvano && clic(e, () => onvano(id))} onkeydown={() => {}} style="cursor:pointer">
      <rect x="0" y="0" width={W} height={H} fill="#d9c7a7" stroke={evid(id) ? C.accento : C.legnoScuro} stroke-width={evid(id) ? 4 : 2} rx="2" />
      <rect x="0" y="0" width={W} height={H} fill="url(#fori-{mobile.id})" />
      {#each og.slice(0, 5) as o, i}<text x={W / 2} y={14 + i * fs * 1.1} text-anchor="middle" font-size={fs * 0.8} fill={C.ink}>{o.nome}</text>{/each}
      {#if og.length > 5}<text x={W / 2} y={H - 6} text-anchor="middle" font-size={fs * 0.7} fill={C.ink2}>+{og.length - 5} altri</text>{/if}
    </g>
  {/if}
  {#if mobile.tipo === 'zona'}
    {@const id = vid('zona', 1)}
    <rect x="0" y="0" width={W} height={H} fill={evid(id) ? C.soft : '#00000006'} stroke={evid(id) ? C.accento : '#9a958c'} stroke-dasharray="6 5" stroke-width="2" rx="4"
      role="button" tabindex="-1" onclick={(e) => id && onvano && clic(e, () => onvano(id))} onkeydown={() => {}} style="cursor:pointer" />
  {/if}

  <!-- ===== ripiani con le scatole ===== -->
  {#each bande as b (b.tipo + b.colonna + ':' + b.indice)}
    {@const id = vid(b.tipo, b.indice, b.colonna)}
    {@const bs = boxes(id, b.x1 - b.x0)}
    {@const og = id && !quote ? layoutOggetti(id, b.x1 - b.x0) : []}
    {@const consentito = geo && mobile.fianchi !== 'chiusi' && multi ? W - geo.fianco - b.x0 : b.x1 - b.x0}
    {@const sel = scelto(b.colonna, b.pos)}
    <g role="button" tabindex="-1" onclick={(e) => toccaElemento(e, b.colonna, b.pos, id)} onkeydown={() => {}} style="cursor:pointer">
      <rect x={b.x0} y={b.yPiano - b.spazio} width={b.x1 - b.x0} height={b.spazio} fill={evid(id) || sel ? C.soft : 'transparent'} />
      {#if evid(id) || sel}<rect x={b.x0 + 1} y={b.yPiano - b.spazio + 1} width={b.x1 - b.x0 - 2} height={b.spazio - 2} fill="none" stroke={C.accento} stroke-width="2.5" stroke-dasharray={sel ? '' : '5 3'} />{/if}
      {#if b.tipo === 'ripiano' && geo}
        <rect x={b.x0 - (geo.fianco && mobile.tipo === 'scaffale' && !legno ? geo.fianco : 0)} y={b.yPiano} width={b.x1 - b.x0 + (mobile.tipo === 'scaffale' && !legno ? 2 * geo.fianco : 0)} height={geo.sp}
          fill={mobile.tipo === 'scaffale' && !legno ? C.trave : coloreCorpo} rx="0.8" />
      {/if}
      {#if b.etichetta && !quote}
        {#if multi}
          <text x={b.x0 + 3} y={b.yPiano - b.spazio + fs * 0.85} font-size={fs * 0.75} font-weight={evid(id) ? 800 : 600} fill={evid(id) ? C.ink : C.ink2} opacity="0.8">{b.etichetta}</text>
        {:else}
          <text x={-ante - 6} y={b.yPiano - b.spazio / 2 + fs * 0.35} text-anchor="end" font-size={fs} font-weight={evid(id) ? 800 : 600} fill={evid(id) ? C.ink : C.ink2}>{b.etichetta}</text>
        {/if}
      {/if}
      {#if quote && b.tipo === 'ripiano'}
        <text x={b.x1 - 3} y={b.yPiano - 3} text-anchor="end" font-size={fs * 0.6} fill={C.ink2}>{Math.round(b.spazio)}</text>
      {/if}

      {#if !quote}
        {#each bs as x (x.s.id)}
          {@const h = Math.max(2, Math.min(x.h, b.spazio - 2 - x.y))}
          {@const bx = b.x0 + x.x}
          {@const by = b.yPiano - x.y - h}
          {@const fuori = x.x < -0.5 || x.x + x.w > consentito + 0.5}
          {@const op = raggiX ? (x.dietro ? 1 : 0.28) : x.dietro ? 0.55 : 1}
          {@const ev = x.s.id === evidScatola || x.s.id === anteprima?.id}
          {@const col = coloreScatola(x.s)}
          {@const fz = Math.max(4, Math.min(h * 0.45, x.w * 0.42, 18))}
          <g role="button" tabindex="-1" onclick={(e) => onscatola && clic(e, () => onscatola(x.s.id))} onkeydown={() => {}} style="cursor:pointer" opacity={ev ? 1 : op}>
            {#if ev}<rect x={bx - 4} y={by - 4} width={x.w + 8} height={h + 4} rx="4" fill="none" stroke={C.accento} stroke-width="3" class="pulsa" />{/if}
            <rect x={bx} y={by} width={x.w} height={h} rx="1.5" fill={col} stroke={ev ? C.accento : fuori ? '#c23a2b' : x.dietro ? '#00000070' : '#00000040'} stroke-width={ev ? 2.5 : 1} stroke-dasharray={(fuori || x.dietro) && !ev ? '3 2' : ''} />
            {#if x.s.materiale === 'cartone'}<line x1={bx + x.w / 2} x2={bx + x.w / 2} y1={by} y2={by + Math.min(8, h / 3)} stroke="#00000030" stroke-width="3" />{/if}
            <text x={bx + x.w / 2} y={by + h / 2 + fz * 0.36} text-anchor="middle" font-size={fz} font-weight="800" fill={testoSu(col)}>{x.s.numero}</text>
            {#if x.s.scritta && h > 26}
              <text x={bx + x.w / 2} y={by + h - 4} text-anchor="middle" font-size={Math.min(7, x.w / Math.max(4, x.s.scritta.length) * 1.6)} fill={testoSu(col)} opacity="0.85">{x.s.scritta}</text>
            {/if}
          </g>
        {/each}
        <!-- oggetti sciolti: un'etichetta col nome, nel punto in cui stanno -->
        {#each og as q (q.o.id)}
          {@const testo = q.o.nome.length > 10 ? q.o.nome.slice(0, 9) + '…' : q.o.nome}
          {@const lw = Math.max(14, testo.length * 3.6 + 6)}
          <g opacity={q.z >= 10 && !raggiX ? 0.6 : 1}>
            <rect x={b.x0 + q.x} y={b.yPiano - 11} width={lw} height="10" rx="5" fill="#ffffffe6" stroke="#00000040" />
            <text x={b.x0 + q.x + lw / 2} y={b.yPiano - 3.6} text-anchor="middle" font-size="6.2" font-weight="600" fill={C.ink}>{testo}</text>
          </g>
        {/each}
      {/if}
    </g>
  {/each}

  <!-- ===== cassetti ===== -->
  {#each cassetti as c (c.colonna + ':' + c.indice)}
    {@const id = vid('cassetto', c.indice, c.colonna)}
    {@const ev = evid(id)}
    {@const sel = scelto(c.colonna, c.pos)}
    {@const n = nInCassetto(id)}
    {@const h = c.y1 - c.y0}
    {@const sporgi = ev ? 4 : 0}
    {@const fondo = mobile.colore && mobile.colore !== '#8a8f98' ? schiarisci(mobile.colore, 0.12) : legno ? '#d8b98f' : '#c94a40'}
    <g role="button" tabindex="-1" onclick={(e) => toccaElemento(e, c.colonna, c.pos, id)} onkeydown={() => {}} style="cursor:pointer">
      <rect x={c.x0 - sporgi} y={c.y0 + 0.8 - sporgi / 2} width={c.x1 - c.x0 + 2 * sporgi} height={h - 1.6 + sporgi} rx="1.5"
        fill={ev || sel ? C.soft : fondo} stroke={ev || sel ? C.accento : '#00000035'} stroke-width={ev || sel ? 3 : 1} class:pulsa={ev} />
      <rect x={(c.x0 + c.x1) / 2 - (c.x1 - c.x0) * 0.18} y={c.y0 + Math.min(h * 0.25, 6)} width={(c.x1 - c.x0) * 0.36} height={Math.min(2.5, h * 0.12)} rx="1" fill={ev || sel ? C.ink : '#ffffffcc'} />
      {#if quote}
        <text x={c.x1 - 3} y={c.y1 - 3} text-anchor="end" font-size={Math.min(fs * 0.6, h * 0.5)} fill={ev || sel ? C.ink : testoSu(fondo)}>{Math.round(h)}</text>
      {:else}
        <text x={c.x0 + 3} y={c.y0 + h * 0.72} font-size={Math.min(fs * 0.9, h * 0.45)} font-weight="800" fill={ev ? C.ink : testoSu(fondo)}>{c.indice}°</text>
        {#if n}<text x={c.x1 - 3} y={c.y0 + h * 0.72} text-anchor="end" font-size={Math.min(fs * 0.7, h * 0.36)} fill={ev ? C.ink : testoSu(fondo)} opacity="0.85">{n}</text>{/if}
      {/if}
    </g>
  {/each}

  <!-- ===== misure (editor) ===== -->
  {#if quote}
    {#if geo}
      {#each geo.colonne as c (c.n)}
        <line x1={c.x0} x2={c.x1} y1={H + 8} y2={H + 8} stroke={C.ink2} stroke-width="0.8" />
        <text x={(c.x0 + c.x1) / 2} y={H + 18} text-anchor="middle" font-size={fs * 0.65} fill={C.ink2}>{Math.round(c.x1 - c.x0)}</text>
      {/each}
    {/if}
    <text x={-ML + 4} y={H / 2} font-size={fs * 0.7} fill={C.ink} font-weight="700" transform="rotate(-90 {-ML + 4 + fs * 0.25} {H / 2})" text-anchor="middle">{Math.round(H)} cm</text>
    <text x={W / 2} y={H + MB - 1} text-anchor="middle" font-size={fs * 0.7} font-weight="700" fill={C.ink}>{Math.round(W)} cm</text>
  {/if}

  <!-- ===== maniglie (editor): trascina i piani su/giù e i divisori a destra/sinistra ===== -->
  {#if quote && onregola && geo}
    {@const rr = Math.max(4, fs * 0.45)}
    {#each geo.colonne as c (c.n)}
      {#each c.elementi.filter((e) => e.pos > 0) as e (e.pos)}
        {@const yb = H - (e.tipo === 'ripiano' ? e.y0 - geo.sp / 2 : e.y0)}
        <g role="slider" aria-label="Sposta il piano" aria-valuenow={Math.round(e.y0)} tabindex="-1" style="cursor:ns-resize"
          onpointerdown={(ev) => iniziaRegola(ev, 'piano', c.n, e.pos)} onpointermove={muoviRegola} onpointerup={() => (reg = null)} onpointercancel={() => (reg = null)}>
          <rect x={c.x1 - rr * 3.2} y={yb - rr * 1.6} width={rr * 3.2} height={rr * 3.2} fill="transparent" />
          <circle cx={c.x1 - rr * 1.6} cy={yb} r={rr} fill="#fff" stroke={C.accento} stroke-width="1.6" />
          <path d="M{c.x1 - rr * 1.6} {yb - rr * 0.55} l{-rr * 0.35} {rr * 0.3} h{rr * 0.7}z M{c.x1 - rr * 1.6} {yb + rr * 0.55} l{-rr * 0.35} {-rr * 0.3} h{rr * 0.7}z" fill={C.accento} />
        </g>
      {/each}
      {#if c.n < geo.colonne.length}
        {@const xd = c.x1 + geo.fianco / 2}
        <g role="slider" aria-label="Sposta il divisorio" aria-valuenow={Math.round(c.x1)} tabindex="-1" style="cursor:ew-resize"
          onpointerdown={(ev) => iniziaRegola(ev, 'divisorio', c.n, 0)} onpointermove={muoviRegola} onpointerup={() => (reg = null)} onpointercancel={() => (reg = null)}>
          <rect x={xd - rr * 1.6} y={H - geo.zoccolo - rr * 4} width={rr * 3.2} height={rr * 3.2} fill="transparent" />
          <circle cx={xd} cy={H - geo.zoccolo - rr * 2.4} r={rr} fill="#fff" stroke={C.accento} stroke-width="1.6" />
          <path d="M{xd - rr * 0.55} {H - geo.zoccolo - rr * 2.4} l{rr * 0.3} {-rr * 0.35} v{rr * 0.7}z M{xd + rr * 0.55} {H - geo.zoccolo - rr * 2.4} l{-rr * 0.3} {-rr * 0.35} v{rr * 0.7}z" fill={C.accento} />
        </g>
      {/if}
    {/each}
  {/if}
</svg>

<style>
  .pulsa { animation: pulsa-fronte 1.2s ease-in-out infinite; }
  @keyframes pulsa-fronte { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .pulsa { animation: none; } }
  svg :global(text) { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; user-select: none; }
</style>
