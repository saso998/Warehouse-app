<script lang="ts">
  // Vista frontale di un mobile, come lo vedi stando davanti.
  // Ripiani, cassetti e scatole sono toccabili; quello cercato è evidenziato.
  import { S, vaniPrevisti, dimMobile, layoutVano, oggettiIn, type BoxDisegno } from '../lib/store.svelte';
  import type { Mobile, Scatola, TipoVano } from '../lib/types';

  let {
    mobile,
    evidVano,
    evidScatola,
    anteprima,
    onvano,
    onscatola,
    altezzaMax = '48vh',
  }: {
    mobile: Mobile;
    evidVano?: string;
    evidScatola?: string;
    anteprima?: Scatola; // scatola nuova o in modifica, disegnata ed evidenziata
    onvano?: (id: string) => void;
    onscatola?: (id: string) => void;
    altezzaMax?: string;
  } = $props();

  const COL = {
    montante: '#3d5f8c', trave: '#e07a1f', legno: '#b98250', legnoScuro: '#8a5a2e',
    rosso: '#b8312a', metallo: '#9aa1a9', ink: '#1d1f23', ink2: '#5f6470', accento: '#e8951c',
  };
  const coloreScatola = (s: Scatola) => {
    if (s.materiale === 'plastica trasparente') return '#d6e8f0';
    if (s.colore && s.colore !== '#c09564') return s.colore;
    return { cartone: '#c9a06a', plastica: '#4f86c6', legno: '#a8753f', metallo: '#9aa0a6', 'plastica trasparente': '#d6e8f0' }[s.materiale];
  };
  const testoSu = (hex: string) => {
    const n = parseInt(hex.replace('#', ''), 16);
    const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return l > 140 ? '#1d1f23' : '#ffffff';
  };

  // vani previsti dal tipo di mobile, collegati a quelli salvati (per contenuti e click)
  const vani = $derived.by(() => {
    S.rev;
    const salvati = S.vani.filter((v) => v.mobileId === mobile.id);
    return vaniPrevisti(mobile).map((p) => ({ ...p, id: salvati.find((v) => v.tipo === p.tipo && v.indice === p.indice)?.id }));
  });
  const vano = (tipo: TipoVano, indice: number) => vani.find((v) => v.tipo === tipo && v.indice === indice);

  const D = $derived(dimMobile(mobile));
  const W = $derived(D.l), H = $derived(D.h);
  const ML = $derived(mobile.tipo === 'tavolo' ? 62 : 30); // margine sinistro per le etichette
  const fs = $derived(Math.max(11, Math.min(W, H) * 0.09)); // grandezza testo in cm

  function boxes(vanoId: string | undefined, larghezza: number): BoxDisegno[] {
    S.rev;
    const extra = anteprima && anteprima.vanoId === vanoId && !anteprima.dentroScatolaId ? anteprima : undefined;
    if (!vanoId) return extra ? layoutVano('__nuovo__', larghezza, extra) : [];
    return layoutVano(vanoId, larghezza, extra);
  }
  const nSciolti = (vanoId?: string) => (vanoId ? oggettiIn({ vanoId }).length : 0);

  // --- geometria per tipo -------------------------------------------------
  type Piano = { tipo: TipoVano; indice: number; nome: string; y: number; spazio: number; x0: number; x1: number; etichetta: string };
  const piani = $derived.by((): Piano[] => {
    const out: Piano[] = [];
    if (mobile.tipo === 'scaffale' || (mobile.tipo === 'armadio' && mobile.nRipiani > 0)) {
      const n = Math.max(1, mobile.nRipiani);
      const base = mobile.tipo === 'armadio' && mobile.nCassetti > 0 ? H * 0.36 : 8;
      const step = (H - base - 6) / n;
      const x0 = mobile.tipo === 'armadio' ? 4 : 5, x1 = mobile.tipo === 'armadio' ? W - 4 : W - 5;
      for (let i = 1; i <= n; i++) out.push({ tipo: 'ripiano', indice: i, nome: `${i}° ripiano`, y: H - base - (i - 1) * step, spazio: step - 4, x0, x1, etichetta: `${i}°` });
    }
    if (mobile.tipo === 'tavolo') {
      out.push({ tipo: 'piano', indice: 1, nome: 'Piano', y: H - D.h + 4, spazio: 60, x0: 0, x1: W, etichetta: 'Piano' });
      if (mobile.nRipiani >= 2) out.push({ tipo: 'piano', indice: 2, nome: 'Ripiano sotto', y: H - 14, spazio: D.h - 26, x0: 6, x1: W - 6, etichetta: 'Sotto' });
    }
    if (mobile.tipo === 'zona') out.push({ tipo: 'zona', indice: 1, nome: 'Zona', y: H, spazio: H - 6, x0: 0, x1: W, etichetta: '' });
    return out;
  });
  // spazio sopra il tavolo/zona per le scatole appoggiate
  const extraSopra = $derived.by(() => {
    if (mobile.tipo !== 'tavolo') return 0;
    const v = vano('piano', 1);
    const bs = boxes(v?.id, W);
    return Math.max(10, ...bs.map((b) => b.h + 6));
  });
  type Cassetto = { indice: number; y: number; h: number; x0: number; x1: number };
  const cassetti = $derived.by((): Cassetto[] => {
    const out: Cassetto[] = [];
    if (mobile.tipo === 'cassettiera') {
      const n = Math.max(1, mobile.nCassetti), top = 4, bottom = H - 10, h = (bottom - top) / n;
      for (let i = 1; i <= n; i++) out.push({ indice: i, y: top + (i - 1) * h, h, x0: 4, x1: W - 4 });
    }
    if (mobile.tipo === 'armadio' && mobile.nCassetti > 0) {
      const n = mobile.nCassetti, top = mobile.nRipiani > 0 ? H - H * 0.36 + 4 : 6, bottom = H - 8, h = (bottom - top) / n;
      for (let i = 1; i <= n; i++) out.push({ indice: i, y: top + (i - 1) * h, h, x0: 5, x1: W - 5 });
    }
    return out;
  });

  const ante = $derived(mobile.tipo === 'armadio' ? 22 : 0); // ante aperte ai lati
  const vb = $derived(`${-ML - ante} ${-12 - extraSopra} ${W + ML + 2 * ante + 8} ${H + 22 + extraSopra}`);

  function clicca(e: Event, id?: string, cb?: (id: string) => void) {
    if (!id || !cb) return;
    e.stopPropagation();
    cb(id);
  }
  const evidenziato = (id?: string) => !!id && id === evidVano;
</script>

<svg viewBox={vb} style="width:100%;max-height:{altezzaMax};display:block" role="img" aria-label="Vista frontale">
  <defs>
    <pattern id="fori-{mobile.id}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="0.9" fill="#00000030" /></pattern>
  </defs>
  <!-- pavimento -->
  <line x1={-ML - ante} x2={W + ante + 8} y1={H} y2={H} stroke="#c9c5bc" stroke-width="1.5" />

  {#if mobile.tipo === 'scaffale'}
    {#each [0, W - 5] as x}<rect {x} y={-6} width="5" height={H + 6} fill={COL.montante} rx="1" />{/each}
  {/if}

  {#if mobile.tipo === 'armadio'}
    <!-- ante aperte -->
    <polygon points="0,{-4} {-ante},{6} {-ante},{H - 8} 0,{H - 2}" fill={COL.legnoScuro} opacity="0.55" />
    <polygon points="{W},{-4} {W + ante},{6} {W + ante},{H - 8} {W},{H - 2}" fill={COL.legnoScuro} opacity="0.55" />
    <rect x="0" y="-6" width={W} height={H + 4} fill="#efe6da" stroke={COL.legnoScuro} stroke-width="4" rx="2" />
  {/if}

  {#if mobile.tipo === 'cassettiera'}
    <rect x="0" y="0" width={W} height={H - 6} fill={COL.rosso} rx="3" />
    {#each [8, W - 8] as cx}<circle {cx} cy={H - 3} r="3" fill="#222" />{/each}
  {/if}

  {#if mobile.tipo === 'tavolo'}
    {@const yPiano = H - D.h}
    {#each [4, W - 10] as x}<rect {x} y={yPiano} width="6" height={D.h} fill={COL.metallo} />{/each}
    <rect x="-4" y={yPiano} width={W + 8} height="5" fill={COL.legno} rx="1" />
    {#if mobile.nRipiani >= 2}<rect x="4" y={H - 14} width={W - 8} height="3" fill={COL.legno} />{/if}
  {/if}

  {#if mobile.tipo === 'pannello'}
    {@const v = vano('pannello', 1)}
    {@const og = v?.id ? oggettiIn({ vanoId: v.id }) : []}
    <g role="button" tabindex="-1" onclick={(e) => clicca(e, v?.id, onvano)} onkeydown={() => {}} style="cursor:pointer">
      <rect x="0" y={H * 0.2} width={W} height={H * 0.6} fill="#d9c7a7" stroke={evidenziato(v?.id) ? COL.accento : COL.legnoScuro} stroke-width={evidenziato(v?.id) ? 4 : 2} rx="2" />
      <rect x="0" y={H * 0.2} width={W} height={H * 0.6} fill="url(#fori-{mobile.id})" />
      {#each og.slice(0, 5) as o, i}
        <text x={W / 2} y={H * 0.2 + 14 + i * fs * 1.1} text-anchor="middle" font-size={fs * 0.8} fill={COL.ink}>{o.nome}</text>
      {/each}
      {#if og.length > 5}<text x={W / 2} y={H * 0.78} text-anchor="middle" font-size={fs * 0.7} fill={COL.ink2}>+{og.length - 5} altri</text>{/if}
    </g>
  {/if}

  {#if mobile.tipo === 'zona'}
    {@const v = vano('zona', 1)}
    <rect x="0" y="0" width={W} height={H} fill={evidenziato(v?.id) ? '#fdf0dc' : '#00000006'} stroke={evidenziato(v?.id) ? COL.accento : '#9a958c'} stroke-dasharray="6 5" stroke-width="2" rx="4"
      role="button" tabindex="-1" onclick={(e) => clicca(e, v?.id, onvano)} onkeydown={() => {}} style="cursor:pointer" />
  {/if}

  <!-- ripiani / piani con le loro scatole -->
  {#each piani as p (p.tipo + p.indice)}
    {@const v = vano(p.tipo, p.indice)}
    {@const bs = boxes(v?.id, p.x1 - p.x0)}
    {@const n = nSciolti(v?.id)}
    <g role="button" tabindex="-1" onclick={(e) => clicca(e, v?.id, onvano)} onkeydown={() => {}} style="cursor:pointer">
      <!-- area cliccabile ed evidenziazione del ripiano -->
      <rect x={p.x0} y={p.y - p.spazio} width={p.x1 - p.x0} height={p.spazio} fill={evidenziato(v?.id) ? '#fdf0dc' : 'transparent'} />
      {#if evidenziato(v?.id)}<rect x={p.x0} y={p.y - p.spazio} width={p.x1 - p.x0} height={p.spazio} fill="none" stroke={COL.accento} stroke-width="2.5" stroke-dasharray="5 3" />{/if}
      {#if p.tipo === 'ripiano'}
        <rect x={mobile.tipo === 'armadio' ? 2 : 0} y={p.y} width={mobile.tipo === 'armadio' ? W - 4 : W} height="4" fill={mobile.tipo === 'armadio' ? COL.legno : COL.trave} rx="1" />
      {/if}
      {#if p.etichetta}
        <text x={-ante - 6} y={p.y - p.spazio / 2 + fs * 0.35} text-anchor="end" font-size={fs} font-weight={evidenziato(v?.id) ? 800 : 600} fill={evidenziato(v?.id) ? COL.ink : COL.ink2}>{p.etichetta}</text>
      {/if}

      {#each bs as b (b.s.id)}
        {@const h = Math.min(b.h, p.spazio - 2)}
        {@const x = p.x0 + b.x}
        {@const y = p.y - h}
        {@const ev = b.s.id === evidScatola || b.s.id === anteprima?.id}
        {@const col = coloreScatola(b.s)}
        <g role="button" tabindex="-1" onclick={(e) => clicca(e, b.s.id, onscatola)} onkeydown={() => {}} style="cursor:pointer">
          {#if ev}<rect x={x - 4} y={y - 4} width={b.w + 8} height={h + 4} rx="4" fill="none" stroke={COL.accento} stroke-width="3" class="pulsa" />{/if}
          <rect {x} {y} width={b.w} height={h} rx="1.5" fill={col} stroke={ev ? COL.accento : b.fuori ? '#c23a2b' : '#00000040'} stroke-width={ev ? 2.5 : 1} stroke-dasharray={b.fuori && !ev ? '3 2' : ''} opacity={b.s.materiale === 'plastica trasparente' ? 0.85 : 1} />
          {#if b.s.materiale === 'cartone'}<line x1={x + b.w / 2} x2={x + b.w / 2} y1={y} y2={y + Math.min(8, h / 3)} stroke="#00000030" stroke-width="3" />{/if}
          <text x={x + b.w / 2} y={y + h / 2 + Math.min(h * 0.45, b.w * 0.42, 18) * 0.36} text-anchor="middle" font-size={Math.min(h * 0.45, b.w * 0.42, 18)} font-weight="800" fill={testoSu(col)}>{b.s.numero}</text>
          {#if b.s.scritta && h > 26}
            <text x={x + b.w / 2} y={y + h - 4} text-anchor="middle" font-size={Math.min(7, b.w / Math.max(4, b.s.scritta.length) * 1.6)} fill={testoSu(col)} opacity="0.85">{b.s.scritta}</text>
          {/if}
        </g>
      {/each}
      {#if n > 0}
        {@const xs = Math.min(p.x1 - 24, p.x0 + (bs.length ? Math.max(...bs.map((b) => b.x + b.w)) + 4 : 4))}
        <rect x={xs} y={p.y - 12} width="22" height="11" rx="5" fill="#ffffffd0" stroke="#00000030" />
        <text x={xs + 11} y={p.y - 4} text-anchor="middle" font-size="7" font-weight="700" fill={COL.ink}>{n} ogg.</text>
      {/if}
    </g>
  {/each}

  <!-- cassetti -->
  {#each cassetti as c (c.indice)}
    {@const v = vano('cassetto', c.indice)}
    {@const ev = evidenziato(v?.id)}
    {@const nOgg = v?.id ? oggettiIn({ vanoId: v.id }).length + S.scatole.filter((s) => s.vanoId === v!.id && !s.dentroScatolaId).length : 0}
    {@const sporgi = ev ? 4 : 0}
    <g role="button" tabindex="-1" onclick={(e) => clicca(e, v?.id, onvano)} onkeydown={() => {}} style="cursor:pointer">
      <rect x={c.x0 - sporgi} y={c.y + 1.5 - sporgi / 2} width={c.x1 - c.x0 + 2 * sporgi} height={c.h - 3 + sporgi} rx="2"
        fill={ev ? '#fdf0dc' : mobile.tipo === 'cassettiera' ? '#c94a40' : '#e3d3bd'} stroke={ev ? COL.accento : '#00000035'} stroke-width={ev ? 3 : 1} class:pulsa={ev} />
      <rect x={(c.x0 + c.x1) / 2 - (c.x1 - c.x0) * 0.2} y={c.y + c.h * 0.22} width={(c.x1 - c.x0) * 0.4} height={Math.min(3, c.h * 0.12)} rx="1.5" fill={ev ? COL.ink : '#e9e9e9'} />
      <text x={c.x0 + 5} y={c.y + c.h * 0.72} font-size={Math.min(fs, c.h * 0.42)} font-weight="800" fill={ev ? COL.ink : mobile.tipo === 'cassettiera' ? '#fff' : COL.ink}>{c.indice}°</text>
      {#if nOgg}<text x={c.x1 - 5} y={c.y + c.h * 0.72} text-anchor="end" font-size={Math.min(fs * 0.75, c.h * 0.34)} fill={ev ? COL.ink : mobile.tipo === 'cassettiera' ? '#ffffffd0' : COL.ink2}>{nOgg}</text>{/if}
    </g>
  {/each}
</svg>

<style>
  .pulsa { animation: pulsa-fronte 1.2s ease-in-out infinite; }
  @keyframes pulsa-fronte { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { .pulsa { animation: none; } }
  svg :global(text) { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; user-select: none; }
</style>
