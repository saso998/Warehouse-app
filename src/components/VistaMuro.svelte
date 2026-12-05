<script lang="ts">
  // Un muro visto di fronte, con le sue porte e finestre in scala (per regolare le altezze).
  import { dimMagazzino, lunghezzaMuro, TIPI_APERTURA } from '../lib/geometria';
  import type { Apertura, Lato, Magazzino } from '../lib/types';
  let { magazzino, lato, evid, onapertura }: { magazzino: Magazzino; lato: Lato; evid?: string; onapertura?: (id: string) => void } = $props();
  const L = $derived(lunghezzaMuro(magazzino, lato));
  const H = $derived(dimMagazzino(magazzino).h);
  const fs = $derived(Math.max(L, H) * 0.04);
  const ap = $derived((magazzino.aperture ?? []).filter((a) => a.lato === lato));
  const fuori = (a: Apertura) => a.pos < 0 || a.pos + a.larghezza > L || a.quota + a.altezza > H;
</script>

<svg viewBox="{-fs * 2} {-fs * 1.5} {L + fs * 4} {H + fs * 4.2}" style="width:100%;display:block;max-height:26vh" role="img" aria-label="Vista del muro">
  <rect x="0" y="0" width={L} height={H} fill="#e6e1d8" stroke="#3a3d44" stroke-width={fs * 0.15} />
  <line x1={-fs} x2={L + fs} y1={H} y2={H} stroke="#3a3d44" stroke-width={fs * 0.2} />
  {#each ap as a (a.id)}
    {@const t = TIPI_APERTURA[a.tipo]}
    {@const ev = a.id === evid}
    <g role="button" tabindex="-1" onclick={() => onapertura?.(a.id)} onkeydown={() => {}} style="cursor:pointer">
      <rect x={a.pos} y={H - a.quota - a.altezza} width={a.larghezza} height={a.altezza}
        fill={t.porta ? (a.tipo === 'saracinesca' ? '#9aa1a9' : a.tipo === 'porta-vetro' ? '#cfe3f2' : '#b98250') : '#cfe3f2'}
        stroke={ev ? '#e8951c' : fuori(a) ? '#c23a2b' : '#3a3d44'} stroke-width={ev ? fs * 0.3 : fs * 0.1} />
      <text x={a.pos + a.larghezza / 2} y={H - a.quota - a.altezza / 2 + fs * 0.35} text-anchor="middle" font-size={fs * 0.9} fill="#1d1f23">{a.larghezza}×{a.altezza}</text>
      {#if a.quota > 0}<text x={a.pos + a.larghezza / 2} y={H - a.quota / 2 + fs * 0.35} text-anchor="middle" font-size={fs * 0.8} fill="#5f6470">↕ {a.quota}</text>{/if}
    </g>
  {/each}
  <text x={L / 2} y={H + fs * 1.6} text-anchor="middle" font-size={fs} fill="#5f6470">{Math.round(L)} cm</text>
  <text x={-fs * 0.6} y={H / 2} text-anchor="middle" font-size={fs} fill="#5f6470" transform="rotate(-90 {-fs * 0.6} {H / 2})">h {Math.round(H)}</text>
</svg>

<style>
  svg :global(text) { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; user-select: none; }
</style>
