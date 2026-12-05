<script lang="ts">
  // Un ripiano visto dall'alto (il davanti è in basso). Serve a sistemare le scatole:
  // trascinale a destra/sinistra, avanti/indietro, oppure sopra un'altra scatola per impilarle.
  // Se le colonne vicine hanno i fianchi aperti, il ripiano continua anche lì.
  import { S, filaDi, layoutVano, layoutOggetti, posizionaScatola, posizionaOggetto, type BoxDisegno } from '../lib/store.svelte';
  import type { Oggetto } from '../lib/types';

  let { vanoId, modifica = false, evidScatola, onscatola, onoggetto }: {
    vanoId: string; modifica?: boolean; evidScatola?: string;
    onscatola?: (id: string) => void; onoggetto?: (id: string) => void;
  } = $props();

  const fila = $derived((S.rev, filaDi(vanoId)));
  const P = $derived(fila?.profondita ?? 50);
  const L = $derived(fila?.larghezza ?? 100);

  type B = BoxDisegno & { seg: number; ax: number }; // ax = x assoluta nella fila
  const scatole = $derived.by((): B[] => {
    S.rev;
    if (!fila) return [];
    return fila.segmenti.flatMap((sg, i) => layoutVano(sg.vanoId, sg.w, undefined, P).map((b) => ({ ...b, seg: i, ax: sg.x0 + b.x })))
      .sort((a, b) => a.y - b.y);
  });
  const oggetti = $derived.by(() => {
    S.rev;
    if (!fila) return [];
    return fila.segmenti.flatMap((sg) => {
      const fine = Math.max(0, ...scatole.filter((b) => fila.segmenti[b.seg] === sg && b.z < 10).map((b) => b.ax - sg.x0 + b.w));
      return layoutOggetti(sg.vanoId, sg.w, fine).map((q) => ({ ...q, ax: sg.x0 + q.x, sg }));
    });
  });

  // la profondità è disegnata più grande quando il ripiano è lungo e stretto (si tocca meglio)
  const fy = $derived(Math.min(3, Math.max(1, L / (P * 2.4))));
  const fs = $derived(Math.max(6, Math.min(14, P * fy * 0.22, L * 0.05)));
  const R = 7; // raggio dei segnaposto degli oggetti

  // ---- trascinamento ----------------------------------------------------
  let svg: SVGSVGElement;
  let trascina = $state<null | { tipo: 'scatola' | 'oggetto'; id: string; dx: number; dy: number; x: number; y: number; w: number; d: number; mosso: boolean }>(null);
  let partenza = { x: 0, y: 0 };
  const punto = (e: PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y / fy }; // in cm reali
  };
  function giu(e: PointerEvent, tipo: 'scatola' | 'oggetto', id: string, x: number, y: number, w: number, d: number) {
    partenza = { x: e.clientX, y: e.clientY };
    if (!modifica) return;
    e.preventDefault(); e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = punto(e);
    trascina = { tipo, id, dx: p.x - x, dy: p.y - y, x, y, w, d, mosso: false };
  }
  function muovi(e: PointerEvent) {
    if (!trascina) return;
    const p = punto(e);
    if (Math.hypot(e.clientX - partenza.x, e.clientY - partenza.y) > 4) trascina.mosso = true;
    trascina.x = Math.round(Math.min(L - trascina.w * 0.3, Math.max(-trascina.w * 0.7, p.x - trascina.dx)));
    trascina.y = Math.round(Math.min(P - trascina.d, Math.max(0, p.y - trascina.dy)));
  }
  // scatola su cui si sta lasciando quella trascinata (per impilare)
  const bersaglio = $derived.by(() => {
    if (!trascina || trascina.tipo !== 'scatola' || !trascina.mosso) return undefined;
    const cx = trascina.x + trascina.w / 2, cy = trascina.y + trascina.d / 2;
    const sotto = (id: string): boolean => { const b = scatole.find((q) => q.s.id === id); return !!b?.s.posizione?.sopraId && (b.s.posizione.sopraId === trascina!.id || sotto(b.s.posizione.sopraId)); };
    return [...scatole].reverse().find((b) => b.s.id !== trascina!.id && !sotto(b.s.id)
      && cx > b.ax + 2 && cx < b.ax + b.w - 2 && cy > P - b.z - b.d + 2 && cy < P - b.z - 2);
  });
  function segmentoPer(cx: number) {
    if (!fila) return 0;
    let best = 0, dist = Infinity;
    fila.segmenti.forEach((sg, i) => {
      const dd = cx < sg.x0 ? sg.x0 - cx : cx > sg.x0 + sg.w ? cx - sg.x0 - sg.w : 0;
      if (dd < dist) { dist = dd; best = i; }
    });
    return best;
  }
  async function su(e: PointerEvent, tipo: 'scatola' | 'oggetto', id: string) {
    const t = trascina;
    trascina = null;
    if (!t || !t.mosso || !fila) {
      if (Math.hypot(e.clientX - partenza.x, e.clientY - partenza.y) <= 4) (tipo === 'scatola' ? onscatola : onoggetto)?.(id);
      return;
    }
    const cx = t.x + t.w / 2;
    const sg = fila.segmenti[segmentoPer(cx)];
    if (tipo === 'scatola') {
      const b = scatole.find((q) => q.s.id === id);
      const target = scatoleTarget(t);
      if (target) await posizionaScatola(id, fila.segmenti[target.seg].vanoId, { sopraId: target.s.id });
      else await posizionaScatola(id, sg.vanoId, { x: t.x - sg.x0, profondita: P - t.y - (b?.d ?? t.d) });
    } else {
      await posizionaOggetto(id, sg.vanoId, t.x - sg.x0, P - t.y - t.d);
    }
  }
  // (stesso calcolo di `bersaglio`, ma sullo stato al momento del rilascio)
  function scatoleTarget(t: NonNullable<typeof trascina>) {
    const cx = t.x + t.w / 2, cy = t.y + t.d / 2;
    return [...scatole].reverse().find((b) => b.s.id !== t.id && b.s.posizione?.sopraId !== t.id
      && cx > b.ax + 2 && cx < b.ax + b.w - 2 && cy > P - b.z - b.d + 2 && cy < P - b.z - 2);
  }

  const colore = (b: B) => {
    const s = b.s;
    if (s.materiale === 'plastica trasparente') return '#d6e8f0';
    if (s.colore && s.colore !== '#c09564') return s.colore;
    return { cartone: '#c9a06a', plastica: '#4f86c6', legno: '#a8753f', metallo: '#9aa0a6', 'plastica trasparente': '#d6e8f0' }[s.materiale];
  };
  const pos = (tipo: string, id: string, x: number, y: number) => (trascina && trascina.id === id && trascina.tipo === tipo ? { x: trascina.x, y: trascina.y } : { x, y });
  const nomeBreve = (o: Oggetto) => (o.nome.length > 12 ? o.nome.slice(0, 11) + '…' : o.nome);
</script>

{#if fila}
  <svg bind:this={svg} viewBox="{-8} {-8} {L + 16} {P * fy + 16 + fs * 1.6}" style="width:100%;display:block;max-height:40vh;touch-action:{modifica ? 'none' : 'auto'}"
    role="img" aria-label="Ripiano visto dall'alto" onpointermove={muovi}>
    <!-- piano dei ripiani della fila -->
    {#each fila.segmenti as sg, i (sg.vanoId)}
      <rect x={sg.x0} y="0" width={sg.w} height={P * fy} fill={sg.vanoId === vanoId ? '#f3ead9' : '#ece6da'} stroke="#c9bfae" stroke-width="0.8" />
      {#if fila.segmenti.length > 1}<text x={sg.x0 + 3} y={fs * 0.9} font-size={fs * 0.6} fill="#8a8476">col. {sg.colonna}</text>{/if}
      {#if i > 0}{#each [0, P * fy - 4] as py}<rect x={sg.x0 - 4} y={py} width="4" height="4" fill="#3d5f8c" />{/each}{/if}
    {/each}
    <line x1="0" x2={L} y1={P * fy} y2={P * fy} stroke="#e07a1f" stroke-width="2.5" />
    <text x={L / 2} y={P * fy + fs * 1.3} text-anchor="middle" font-size={fs * 0.8} font-weight="700" fill="#9a5a00">DAVANTI</text>

    <!-- scatole (le impilate disegnate dopo, più piccole, con il numero del piano) -->
    {#each scatole as b (b.s.id)}
      {@const p = pos('scatola', b.s.id, b.ax, P - b.z - b.d)}
      {@const ins = b.y > 0 ? Math.min(6, b.w * 0.12) : 0}
      {@const ev = b.s.id === evidScatola}
      {@const tgt = bersaglio?.s.id === b.s.id}
      {@const col = colore(b)}
      <g role="button" tabindex="-1" style="cursor:{modifica ? 'grab' : 'pointer'}"
        onpointerdown={(e) => giu(e, 'scatola', b.s.id, b.ax, P - b.z - b.d, b.w, b.d)}
        onpointerup={(e) => su(e, 'scatola', b.s.id)} onpointercancel={() => (trascina = null)} onkeydown={() => {}}>
        <rect x={p.x + ins} y={p.y * fy + ins} width={b.w - 2 * ins} height={b.d * fy - 2 * ins} rx="1.5"
          fill={col} stroke={tgt ? '#2f8a4c' : ev ? '#e8951c' : b.fuori ? '#c23a2b' : '#00000050'} stroke-width={tgt || ev ? 2.5 : 0.8}
          stroke-dasharray={b.fuori && !ev ? '3 2' : ''} opacity={trascina?.id === b.s.id ? 0.75 : 1} />
        <text x={p.x + b.w / 2} y={(p.y + b.d / 2) * fy + fs * 0.35} text-anchor="middle" font-size={Math.min(fs, b.w * 0.4)} font-weight="800" fill="#1d1f23">{b.s.numero}</text>
        {#if b.y > 0}<text x={p.x + b.w - ins - 2} y={p.y * fy + ins + fs * 0.6} text-anchor="end" font-size={fs * 0.5} fill="#1d1f23">impilata</text>{/if}
      </g>
    {/each}
    {#if bersaglio && trascina}
      <text x={bersaglio.ax + bersaglio.w / 2} y={(P - bersaglio.z - bersaglio.d) * fy - 2} text-anchor="middle" font-size={fs * 0.7} font-weight="700" fill="#2f8a4c">metti sopra la {bersaglio.s.numero}</text>
    {/if}

    <!-- oggetti sciolti -->
    {#each oggetti as q (q.o.id)}
      {@const p = pos('oggetto', q.o.id, q.ax, P - q.z - 2 * R)}
      <g role="button" tabindex="-1" style="cursor:{modifica ? 'grab' : 'pointer'}"
        onpointerdown={(e) => giu(e, 'oggetto', q.o.id, q.ax, P - q.z - 2 * R, 2 * R, 2 * R)}
        onpointerup={(e) => su(e, 'oggetto', q.o.id)} onpointercancel={() => (trascina = null)} onkeydown={() => {}}>
        <circle cx={p.x + R} cy={(p.y + R) * fy} r={R} fill="#ffffff" stroke="#5f6470" stroke-width="1.2" />
        <circle cx={p.x + R} cy={(p.y + R) * fy} r="2" fill="#5f6470" />
        <text x={p.x + R} y={p.y * fy - 2} text-anchor="middle" font-size={fs * 0.6} fill="#1d1f23">{nomeBreve(q.o)}</text>
      </g>
    {/each}
  </svg>
{/if}

<style>
  svg :global(text) { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; user-select: none; pointer-events: none; }
</style>
