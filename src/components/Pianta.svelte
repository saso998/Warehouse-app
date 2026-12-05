<script lang="ts">
  // Pianta del magazzino vista dall'alto: muri con porte e finestre, mobili ed elementi.
  // I mobili sono toccabili; in modalità "modifica" mobili ed elementi si trascinano.
  // Il bordo scuro di ogni mobile è il suo davanti.
  import { S, mag, impronta, mobiliDi, arrediDi } from '../lib/store.svelte';
  import { dimMagazzino, dimMobile, improntaDi, segmentoApertura, TIPI_APERTURA, TIPI_ARREDO } from '../lib/geometria';
  import type { Apertura, Arredo, Lato, Magazzino, Mobile, TipoMobile } from '../lib/types';

  let {
    magazzinoId, magazzino, evidMobile, evidArredo, evidApertura, modifica = false, anteprima, anteprimaArredo,
    onmobile, onarredo, onsposta, onspostaArredo, altezzaMax = '52vh', onmuro, onapertura, onspostaApertura,
  }: {
    magazzinoId: string;
    magazzino?: Magazzino; // anteprima di un magazzino non ancora salvato
    evidMobile?: string;
    evidArredo?: string;
    evidApertura?: string;
    modifica?: boolean;
    anteprima?: Mobile; // mobile nuovo o in modifica (sempre trascinabile)
    anteprimaArredo?: Arredo; // elemento nuovo o in modifica (sempre trascinabile)
    onmobile?: (id: string) => void;
    onarredo?: (id: string) => void;
    onsposta?: (id: string, x: number, y: number) => void;
    onspostaArredo?: (id: string, x: number, y: number) => void;
    altezzaMax?: string;
    onmuro?: (lato: Lato, pos: number) => void; // tocco su un muro (per aggiungere porte e finestre)
    onapertura?: (id: string) => void;
    onspostaApertura?: (id: string, pos: number) => void; // se presente, le aperture si trascinano lungo il muro
  } = $props();

  const COLORI: Record<TipoMobile, string> = {
    scaffale: '#5b7fae', cassettiera: '#c0473d', armadio: '#a87645', mensola: '#b59468', tavolo: '#8b9199', pannello: '#7d8a6a', zona: '#00000000',
  };
  const g = $derived(magazzino ?? mag(magazzinoId));
  const dim = $derived(dimMagazzino(g));
  const fs = $derived(Math.max(dim.l, dim.p) * 0.045);
  const M = $derived(Math.max(70, fs * 1.6)); // margine attorno ai muri

  const mobili = $derived.by(() => {
    S.rev;
    const lista = mobiliDi(magazzinoId).filter((m) => m.id !== anteprima?.id);
    return anteprima ? [...lista, anteprima] : lista;
  });
  const arredi = $derived.by(() => {
    S.rev;
    const lista = arrediDi(magazzinoId).filter((a) => a.id !== anteprimaArredo?.id);
    return anteprimaArredo ? [...lista, anteprimaArredo] : lista;
  });

  // ---- trascinamento ------------------------------------------------------
  type Cosa = { id: string; tipo: 'mobile' | 'arredo'; w: number; h: number; x: number; y: number };
  let trascina = $state<{ id: string; dx: number; dy: number; x: number; y: number } | null>(null);
  let partenza = { x: 0, y: 0 };
  let svg: SVGSVGElement;
  const punto = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const trascinabile = (c: Cosa) => modifica || c.id === anteprima?.id || c.id === anteprimaArredo?.id;

  function giu(e: PointerEvent, c: Cosa) {
    partenza = { x: e.clientX, y: e.clientY };
    if (!trascinabile(c)) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = punto(e);
    trascina = { id: c.id, dx: p.x - c.x, dy: p.y - c.y, x: c.x, y: c.y };
  }
  function muovi(e: PointerEvent, c: Cosa) {
    if (!trascina || trascina.id !== c.id) return;
    const p = punto(e);
    const snap = (v: number) => Math.round(v / 5) * 5;
    trascina.x = Math.min(dim.l - c.w / 2, Math.max(c.w / 2, snap(p.x - trascina.dx)));
    trascina.y = Math.min(dim.p - c.h / 2, Math.max(c.h / 2, snap(p.y - trascina.dy)));
  }
  function su(e: PointerEvent, c: Cosa) {
    const mosso = Math.hypot(e.clientX - partenza.x, e.clientY - partenza.y) > 4;
    const t = trascina;
    trascina = null;
    if (t && t.id === c.id && mosso) {
      if (c.tipo === 'mobile') onsposta?.(c.id, t.x, t.y); else onspostaArredo?.(c.id, t.x, t.y);
    } else if (!mosso && !modifica) {
      if (c.tipo === 'mobile' && c.id !== anteprima?.id) onmobile?.(c.id);
      if (c.tipo === 'arredo' && c.id !== anteprimaArredo?.id) onarredo?.(c.id);
    } else if (!mosso && modifica && c.tipo === 'arredo') onarredo?.(c.id);
  }
  const pos = (id: string, x: number, y: number) => (trascina?.id === id ? { x: trascina.x, y: trascina.y } : { x, y });

  // ---- aperture ---------------------------------------------------------
  const aperture = $derived(g?.aperture ?? []);
  let trAp = $state<{ id: string; pos: number; d: number } | null>(null);
  const lungo = (lato: Lato, p: { x: number; y: number }) => (lato === 'sopra' || lato === 'sotto' ? p.x : p.y);
  function giuAp(e: PointerEvent, a: Apertura) {
    partenza = { x: e.clientX, y: e.clientY };
    if (!onspostaApertura) return;
    e.preventDefault(); e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    trAp = { id: a.id, pos: a.pos, d: lungo(a.lato, punto(e)) - a.pos };
  }
  function muoviAp(e: PointerEvent, a: Apertura) {
    if (!trAp || trAp.id !== a.id) return;
    const L = a.lato === 'sopra' || a.lato === 'sotto' ? dim.l : dim.p;
    trAp.pos = Math.max(0, Math.min(L - a.larghezza, Math.round((lungo(a.lato, punto(e)) - trAp.d) / 5) * 5));
  }
  function suAp(e: PointerEvent, a: Apertura) {
    const t = trAp; trAp = null;
    const mosso = Math.hypot(e.clientX - partenza.x, e.clientY - partenza.y) > 4;
    if (t && mosso) onspostaApertura?.(a.id, t.pos);
    else onapertura?.(a.id);
  }
  function toccaMuro(e: PointerEvent, lato: Lato) {
    e.stopPropagation();
    onmuro?.(lato, Math.round(lungo(lato, punto(e))));
  }
</script>

<svg
  bind:this={svg}
  viewBox="{-M} {-M} {dim.l + 2 * M} {dim.p + 2 * M}"
  style="width:100%;max-height:{altezzaMax};display:block;touch-action:{modifica || anteprima || anteprimaArredo || onspostaApertura ? 'none' : 'auto'}"
  role="img"
  aria-label="Pianta del magazzino"
>
  <!-- pavimento e griglia da 1 m -->
  <rect x="0" y="0" width={dim.l} height={dim.p} fill={g?.colorePavimento ?? '#ece8e1'} />
  {#each Array.from({ length: Math.floor(dim.l / 100) }, (_, i) => (i + 1) * 100) as x}<line x1={x} x2={x} y1="0" y2={dim.p} stroke="#00000010" stroke-width="2" />{/each}
  {#each Array.from({ length: Math.floor(dim.p / 100) }, (_, i) => (i + 1) * 100) as y}<line x1="0" x2={dim.l} y1={y} y2={y} stroke="#00000010" stroke-width="2" />{/each}
  <!-- muri -->
  <rect x="-10" y="-10" width={dim.l + 20} height={dim.p + 20} fill="none" stroke="#3a3d44" stroke-width="20" />

  <!-- porte e finestre -->
  <!-- muri toccabili (editor del magazzino) -->
  {#if onmuro}
    {#each [{ l: 'sopra', x: -30, y: -30, w: dim.l + 60, h: 40 }, { l: 'sotto', x: -30, y: dim.p - 10, w: dim.l + 60, h: 40 }, { l: 'sinistra', x: -30, y: 0, w: 40, h: dim.p }, { l: 'destra', x: dim.l - 10, y: 0, w: 40, h: dim.p }] as m (m.l)}
      <rect x={m.x} y={m.y} width={m.w} height={m.h} fill="#e8951c" fill-opacity="0.12" stroke="#e8951c" stroke-opacity="0.5" stroke-dasharray="8 8" stroke-width="2"
        role="button" tabindex="-1" style="cursor:copy" onpointerup={(e) => toccaMuro(e, m.l as Lato)} onkeydown={() => {}} />
    {/each}
  {/if}

  {#each aperture.map((x) => (trAp && trAp.id === x.id ? { ...x, pos: trAp.pos } : x)) as a (a.id)}
    {@const s = segmentoApertura(g ?? {}, a)}
    {@const t = TIPI_APERTURA[a.tipo]}
    {@const ev = a.id === evidApertura}
    {@const ox = -s.nx * 10}
    {@const oy = -s.ny * 10}
    {@const col = ev ? '#e8951c' : t.porta ? '#9a5a00' : '#4f86c6'}
    <g role="button" tabindex="-1" style="cursor:{onspostaApertura ? 'grab' : 'default'}" onpointerdown={(e) => giuAp(e, a)} onpointermove={(e) => muoviAp(e, a)} onpointerup={(e) => suAp(e, a)} onkeydown={() => {}}>
      <rect x={Math.min(s.x0, s.x1) - 18} y={Math.min(s.y0, s.y1) - 18} width={Math.abs(s.x1 - s.x0) + 36} height={Math.abs(s.y1 - s.y0) + 36} fill="transparent" />
      <!-- buco nel muro -->
      <line x1={s.x0 + ox} y1={s.y0 + oy} x2={s.x1 + ox} y2={s.y1 + oy} stroke={t.porta ? (g?.colorePavimento ?? '#ece8e1') : '#cfe3f2'} stroke-width="22" />
      {#if a.tipo === 'saracinesca' || a.tipo === 'basculante'}
        <line x1={s.x0 + ox} y1={s.y0 + oy} x2={s.x1 + ox} y2={s.y1 + oy} stroke={col} stroke-width="6" stroke-dasharray="14 8" />
      {:else if a.tipo === 'porta-legno' || a.tipo === 'porta-metallo' || a.tipo === 'porta-vetro'}
        <!-- anta con arco di apertura verso l'interno -->
        {@const cardSx = (a.cardini ?? 'sinistra') === 'sinistra'}
        {@const hx = cardSx ? s.x0 : s.x1}
        {@const hy = cardSx ? s.y0 : s.y1}
        {@const L = a.larghezza}
        {@const ex = hx + s.nx * L}
        {@const ey = hy + s.ny * L}
        {@const fx = cardSx ? s.x1 : s.x0}
        {@const fy = cardSx ? s.y1 : s.y0}
        <line x1={hx} y1={hy} x2={ex} y2={ey} stroke={col} stroke-width="5" />
        <path d="M{ex} {ey} A{L} {L} 0 0 {(s.nx + s.ny) * (cardSx ? 1 : -1) * (a.lato === 'sotto' || a.lato === 'destra' ? 1 : -1) > 0 ? 1 : 0} {fx} {fy}" fill="none" stroke={col} stroke-width="2" stroke-dasharray="6 6" />
      {:else if a.tipo === 'portone'}
        {@const L = a.larghezza / 2}
        <line x1={s.x0} y1={s.y0} x2={s.x0 + s.nx * L} y2={s.y0 + s.ny * L} stroke={col} stroke-width="5" />
        <line x1={s.x1} y1={s.y1} x2={s.x1 + s.nx * L} y2={s.y1 + s.ny * L} stroke={col} stroke-width="5" />
      {:else if a.tipo === 'porta-scorrevole'}
        <line x1={s.x0 + s.nx * 8} y1={s.y0 + s.ny * 8} x2={(s.x0 + s.x1) / 2 + s.nx * 8} y2={(s.y0 + s.y1) / 2 + s.ny * 8} stroke={col} stroke-width="5" />
      {:else if !t.porta}
        <line x1={s.x0 + ox} y1={s.y0 + oy} x2={s.x1 + ox} y2={s.y1 + oy} stroke={col} stroke-width="4" />
        <line x1={s.x0 + ox * 1.6} y1={s.y0 + oy * 1.6} x2={s.x1 + ox * 1.6} y2={s.y1 + oy * 1.6} stroke={col} stroke-width="2" />
        <line x1={s.x0 + ox * 0.4} y1={s.y0 + oy * 0.4} x2={s.x1 + ox * 0.4} y2={s.y1 + oy * 0.4} stroke={col} stroke-width="2" />
      {/if}
      {#if t.porta && a.tipo !== 'varco'}
        <text x={(s.x0 + s.x1) / 2 + s.nx * fs * 0.9} y={(s.y0 + s.y1) / 2 + s.ny * fs * 0.9 + fs * 0.22} text-anchor="middle" font-size={fs * 0.55} font-weight="700" fill={col} opacity="0.9"
          transform={s.nx ? `rotate(${s.nx > 0 ? 90 : -90} ${(s.x0 + s.x1) / 2 + s.nx * fs * 0.9} ${(s.y0 + s.y1) / 2})` : ''}>{t.nome.split(' ')[0]}</text>
      {/if}
    </g>
  {/each}

  <!-- elementi d'arredo -->
  {#each arredi as a (a.id)}
    {@const f = improntaDi(a.larghezza, a.profondita, a.rotazione)}
    {@const p = pos(a.id, a.x, a.y)}
    {@const t = TIPI_ARREDO[a.tipo]}
    {@const ev = a.id === evidArredo || a.id === anteprimaArredo?.id}
    {@const c = { id: a.id, tipo: 'arredo' as const, w: f.w, h: f.h, x: a.x, y: a.y }}
    <g role="button" tabindex="-1" style="cursor:{trascinabile(c) ? 'grab' : 'pointer'}"
      onpointerdown={(e) => giu(e, c)} onpointermove={(e) => muovi(e, c)} onpointerup={(e) => su(e, c)} onpointercancel={() => (trascina = null)} onkeydown={() => {}}>
      <g transform="translate({p.x} {p.y}) rotate({a.rotazione})">
        {#if t.forma === 'cilindro' && a.tipo !== 'tubo'}
          <ellipse rx={a.larghezza / 2} ry={a.profondita / 2} fill={a.colore ?? t.colore} stroke={ev ? '#e8951c' : '#00000040'} stroke-width={ev ? 6 : 2} />
        {:else}
          <rect x={-a.larghezza / 2} y={-a.profondita / 2} width={a.larghezza} height={a.profondita} rx={a.tipo === 'auto' ? 40 : 3}
            fill={a.colore ?? t.colore} fill-opacity={(a.z ?? 0) > 0 ? 0.55 : 1} stroke={ev ? '#e8951c' : '#00000045'} stroke-width={ev ? 6 : 2} stroke-dasharray={(a.z ?? 0) > 0 ? '8 6' : ''} />
          {#if a.tipo === 'gradini'}
            {#each Array.from({ length: Math.max(2, Math.floor(a.profondita / 28)) }, (_, i) => i) as i}<line x1={-a.larghezza / 2} x2={a.larghezza / 2} y1={-a.profondita / 2 + (i + 1) * 28} y2={-a.profondita / 2 + (i + 1) * 28} stroke="#00000040" stroke-width="2" />{/each}
          {/if}
        {/if}
      </g>
      {#if Math.max(f.w, f.h) >= 50}
        <text x={p.x} y={p.y + fs * 0.22} text-anchor="middle" font-size={Math.min(fs * 0.6, Math.max(f.w, f.h) / 5)} fill="#1d1f23" opacity="0.8" style="pointer-events:none">{a.nome || t.nome}</text>
      {/if}
    </g>
  {/each}

  <!-- mobili -->
  {#each mobili as m (m.id)}
    {@const p = pos(m.id, m.x ?? dim.l / 2, m.y ?? dim.p / 2)}
    {@const d = dimMobile(m)}
    {@const f = impronta(m)}
    {@const ev = m.id === evidMobile || m.id === anteprima?.id}
    {@const appeso = (m.z ?? 0) > 0}
    {@const c = { id: m.id, tipo: 'mobile' as const, w: f.w, h: f.h, x: m.x ?? dim.l / 2, y: m.y ?? dim.p / 2 }}
    <g role="button" tabindex="-1" style="cursor:{trascinabile(c) ? 'grab' : 'pointer'}"
      onpointerdown={(e) => giu(e, c)} onpointermove={(e) => muovi(e, c)} onpointerup={(e) => su(e, c)} onpointercancel={() => (trascina = null)} onkeydown={() => {}}>
      {#if ev}<circle cx={p.x} cy={p.y} r={Math.max(f.w, f.h) / 2 + 30} fill="#e8951c22" stroke="#e8951c" stroke-width="5" class="pulsa" />{/if}
      <g transform="translate({p.x} {p.y}) rotate({m.rotazione ?? 0})">
        {#if m.tipo === 'zona'}
          <rect x={-d.l / 2} y={-d.p / 2} width={d.l} height={d.p} fill={ev ? '#fdf0dc' : '#00000008'} stroke={ev ? '#e8951c' : '#8a857c'} stroke-width="4" stroke-dasharray="12 8" rx="6" />
        {:else}
          <rect x={-d.l / 2} y={-d.p / 2} width={d.l} height={d.p} fill={ev ? '#e8951c' : COLORI[m.tipo]} fill-opacity={appeso ? 0.6 : 1} rx="4"
            stroke={trascina?.id === m.id ? '#1d1f23' : appeso ? '#1d1f23' : 'none'} stroke-width="4" stroke-dasharray={appeso ? '10 6' : ''} />
          <rect x={-d.l / 2} y={d.p / 2 - 6} width={d.l} height="6" fill="#1d1f23" opacity="0.75" />
        {/if}
      </g>
      <text x={p.x} y={p.y + Math.min(f.w, f.h, fs * 1.6) * 0.33} text-anchor="middle" font-size={Math.min(fs * 1.6, Math.max(f.w, f.h) * 0.6)} font-weight="800" fill={m.tipo === 'zona' ? '#5f6470' : '#fff'} style="pointer-events:none">{m.codice}</text>
    </g>
  {/each}
</svg>

<style>
  .pulsa { animation: pulsa-pianta 1.2s ease-in-out infinite; }
  @keyframes pulsa-pianta { 50% { opacity: 0.25; } }
  @media (prefers-reduced-motion: reduce) { .pulsa { animation: none; } }
  svg :global(text) { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; user-select: none; }
</style>
