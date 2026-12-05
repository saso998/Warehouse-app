<script lang="ts">
  // Pianta del magazzino vista dall'alto. I mobili sono toccabili; in modalità
  // "modifica" si trascinano col dito. Il bordo scuro di ogni mobile è il suo davanti.
  import { S, mag, dimMagazzino, impronta, dimMobile, mobiliDi } from '../lib/store.svelte';
  import type { Magazzino, Mobile, TipoMobile } from '../lib/types';

  let {
    magazzinoId,
    magazzino,
    evidMobile,
    modifica = false,
    anteprima,
    onmobile,
    onsposta,
    altezzaMax = '52vh',
  }: {
    magazzinoId: string;
    magazzino?: Magazzino; // anteprima di un magazzino non ancora salvato
    evidMobile?: string;
    modifica?: boolean;
    anteprima?: Mobile; // mobile nuovo o in modifica (sempre trascinabile)
    onmobile?: (id: string) => void;
    onsposta?: (id: string, x: number, y: number) => void;
    altezzaMax?: string;
  } = $props();

  const COLORI: Record<TipoMobile, string> = {
    scaffale: '#5b7fae', cassettiera: '#c0473d', armadio: '#a87645', tavolo: '#8b9199', pannello: '#7d8a6a', zona: '#00000000',
  };
  const g = $derived(magazzino ?? mag(magazzinoId));
  const dim = $derived(dimMagazzino(g));
  const M = 70; // margine attorno ai muri (spazio per la scritta Ingresso)
  const fs = $derived(Math.max(dim.l, dim.p) * 0.045);

  const mobili = $derived.by(() => {
    S.rev;
    const lista = mobiliDi(magazzinoId).filter((m) => m.id !== anteprima?.id);
    return anteprima ? [...lista, anteprima] : lista;
  });

  // posizioni temporanee durante il trascinamento
  let trascina = $state<{ id: string; dx: number; dy: number; x: number; y: number } | null>(null);
  let svg: SVGSVGElement;

  function punto(e: PointerEvent) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }
  const trascinabile = (m: Mobile) => modifica || m.id === anteprima?.id;

  function giu(e: PointerEvent, m: Mobile) {
    if (!trascinabile(m)) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = punto(e);
    trascina = { id: m.id, dx: p.x - (m.x ?? 0), dy: p.y - (m.y ?? 0), x: m.x ?? 0, y: m.y ?? 0 };
  }
  function muovi(e: PointerEvent, m: Mobile) {
    if (!trascina || trascina.id !== m.id) return;
    const p = punto(e), f = impronta(m);
    const snap = (v: number) => Math.round(v / 10) * 10;
    trascina.x = Math.min(dim.l - f.w / 2, Math.max(f.w / 2, snap(p.x - trascina.dx)));
    trascina.y = Math.min(dim.p - f.h / 2, Math.max(f.h / 2, snap(p.y - trascina.dy)));
  }
  function su(m: Mobile, mosso: boolean) {
    if (!trascina || trascina.id !== m.id) return;
    const t = trascina;
    trascina = null;
    if (mosso) onsposta?.(m.id, t.x, t.y);
  }
  let partenza = { x: 0, y: 0 };
  function tocca(m: Mobile) {
    if (modifica) return;
    if (m.id !== anteprima?.id) onmobile?.(m.id);
  }
  const pos = (m: Mobile) => (trascina?.id === m.id ? { x: trascina.x, y: trascina.y } : { x: m.x ?? dim.l / 2, y: m.y ?? dim.p / 2 });

  // ingresso
  const ing = $derived(g?.ingresso ?? { lato: 'sotto' as const, pos: 0.5 });
  const porta = $derived.by(() => {
    const L = 120;
    switch (ing.lato) {
      case 'sopra': return { x1: ing.pos * dim.l - L / 2, y1: 0, x2: ing.pos * dim.l + L / 2, y2: 0, tx: ing.pos * dim.l, ty: -16 - fs * 0.15, ax: 0, ay: 1 };
      case 'sinistra': return { x1: 0, y1: ing.pos * dim.p - L / 2, x2: 0, y2: ing.pos * dim.p + L / 2, tx: -20, ty: ing.pos * dim.p, ax: 1, ay: 0 };
      case 'destra': return { x1: dim.l, y1: ing.pos * dim.p - L / 2, x2: dim.l, y2: ing.pos * dim.p + L / 2, tx: dim.l + 20, ty: ing.pos * dim.p, ax: -1, ay: 0 };
      default: return { x1: ing.pos * dim.l - L / 2, y1: dim.p, x2: ing.pos * dim.l + L / 2, y2: dim.p, tx: ing.pos * dim.l, ty: dim.p + 16 + fs * 0.9, ax: 0, ay: -1 };
    }
  });
</script>

<svg
  bind:this={svg}
  viewBox="{-M} {-M} {dim.l + 2 * M} {dim.p + 2 * M}"
  style="width:100%;max-height:{altezzaMax};display:block;touch-action:{modifica || anteprima ? 'none' : 'auto'}"
  role="img"
  aria-label="Pianta del magazzino"
>
  <!-- pavimento e griglia da 1 m -->
  <rect x="0" y="0" width={dim.l} height={dim.p} fill="#ece8e1" />
  {#each Array.from({ length: Math.floor(dim.l / 100) }, (_, i) => (i + 1) * 100) as x}<line x1={x} x2={x} y1="0" y2={dim.p} stroke="#00000010" stroke-width="2" />{/each}
  {#each Array.from({ length: Math.floor(dim.p / 100) }, (_, i) => (i + 1) * 100) as y}<line x1="0" x2={dim.l} y1={y} y2={y} stroke="#00000010" stroke-width="2" />{/each}
  <!-- muri -->
  <rect x="-8" y="-8" width={dim.l + 16} height={dim.p + 16} fill="none" stroke="#3a3d44" stroke-width="16" />
  <!-- ingresso -->
  <line x1={porta.x1} y1={porta.y1} x2={porta.x2} y2={porta.y2} stroke="#ece8e1" stroke-width="20" />
  <line x1={porta.x1} y1={porta.y1} x2={porta.x2} y2={porta.y2} stroke="#e8951c" stroke-width="5" stroke-dasharray="10 8" />
  <text x={porta.tx} y={porta.ty + (ing.lato === 'sotto' ? 0 : fs * 0.35)} text-anchor={ing.lato === 'sinistra' ? 'end' : ing.lato === 'destra' ? 'start' : 'middle'} font-size={fs * 0.8} font-weight="700" fill="#9a5a00">Ingresso</text>

  {#each mobili as m (m.id)}
    {@const p = pos(m)}
    {@const d = dimMobile(m)}
    {@const f = impronta(m)}
    {@const ev = m.id === evidMobile || m.id === anteprima?.id}
    {@const r = m.rotazione ?? 0}
    <g
      role="button"
      tabindex="-1"
      style="cursor:{trascinabile(m) ? 'grab' : 'pointer'}"
      onpointerdown={(e) => { partenza = { x: e.clientX, y: e.clientY }; giu(e, m); }}
      onpointermove={(e) => muovi(e, m)}
      onpointerup={(e) => { const mosso = Math.hypot(e.clientX - partenza.x, e.clientY - partenza.y) > 4; su(m, mosso); if (!mosso) tocca(m); }}
      onpointercancel={() => (trascina = null)}
      onkeydown={() => {}}
    >
      {#if ev}<circle cx={p.x} cy={p.y} r={Math.max(f.w, f.h) / 2 + 30} fill="#e8951c22" stroke="#e8951c" stroke-width="5" class="pulsa" />{/if}
      <g transform="translate({p.x} {p.y}) rotate({r})">
        {#if m.tipo === 'zona'}
          <rect x={-d.l / 2} y={-d.p / 2} width={d.l} height={d.p} fill={ev ? '#fdf0dc' : '#00000008'} stroke={ev ? '#e8951c' : '#8a857c'} stroke-width="4" stroke-dasharray="12 8" rx="6" />
        {:else}
          <rect x={-d.l / 2} y={-d.p / 2} width={d.l} height={d.p} fill={ev ? '#e8951c' : COLORI[m.tipo]} rx="4" stroke={trascina?.id === m.id ? '#1d1f23' : 'none'} stroke-width="4" />
          <!-- il davanti (da dove si prendono le cose) -->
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
