<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import Pianta from '../components/Pianta.svelte';
  import Mondo from '../components/MondoPigro.svelte';
  import { TIPI_ARREDO, TIPI_APERTURA, dimMagazzino } from '../lib/geometria';
  import { S, mag, mob, mobiliDi, nomeMobile, salvaMobile, arredo, arrediDi, salvaArredo } from '../lib/store.svelte';
  import { vai, apri, avvisa } from '../lib/nav.svelte';
  import type { Mobile } from '../lib/types';
  let { id, focus }: { id: string; focus?: string } = $props();
  const g = $derived(mag(id));
  const mobili = $derived((S.rev, mobiliDi(id)));
  let disponi = $state(false);
  let vista = $state<'pianta' | '3d'>('3d');
  const arredi = $derived((S.rev, arrediDi(id)));
  const stanza = $derived.by(() => {
    if (!g) return '';
    const d = dimMagazzino(g);
    const ap = g.aperture ?? [];
    const porte = ap.filter((a) => TIPI_APERTURA[a.tipo]?.porta).length, fin = ap.length - porte;
    const f = (cm: number) => (cm / 100).toLocaleString('it-IT', { maximumFractionDigits: 1 });
    const parti = [`${f(d.l)} × ${f(d.p)} m`, `soffitto ${f(d.h)} m`];
    if (porte) parti.push(`${porte} ${porte === 1 ? 'porta' : 'porte'}`);
    if (fin) parti.push(`${fin} ${fin === 1 ? 'finestra' : 'finestre'}`);
    return parti.join(' · ');
  });
  async function spostaArredo(aid: string, x: number, y: number) {
    const a = arredo(aid); if (a) await salvaArredo({ ...a, x, y });
  }
  const apriArredo = (aid: string) => !S.modalitaSemplice && apri({ k: 'arredo', id: aid });
  async function sposta(mid: string, x: number, y: number) {
    const m = mob(mid); if (!m) return;
    try { await salvaMobile({ ...m, x, y }); } catch (e) { avvisa((e as Error).message); }
  }

  function riassunto(m: Mobile) {
    const vIds = new Set(S.vani.filter((v) => v.mobileId === m.id).map((v) => v.id));
    const sc = S.scatole.filter((s) => s.vanoId && vIds.has(s.vanoId) && !s.dentroScatolaId).length;
    const og = S.oggetti.filter((o) => !o.scatolaId && o.vanoId && vIds.has(o.vanoId)).length;
    const parti = [];
    const vv = S.vani.filter((v) => v.mobileId === m.id);
    const nr = vv.filter((v) => v.tipo === 'ripiano').length, nc = vv.filter((v) => v.tipo === 'cassetto').length;
    if (nr) parti.push(`${nr} ${nr === 1 ? 'ripiano' : 'ripiani'}`);
    if (nc) parti.push(`${nc} ${nc === 1 ? 'cassetto' : 'cassetti'}`);
    if (m.z) parti.push(`a ${m.z} cm da terra`);
    if (sc) parti.push(`${sc} scatole`);
    if (og) parti.push(`${og} oggetti`);
    return parti.join(' · ') || 'vuoto';
  }
</script>

{#if g}
  <Barra titolo={g.nome} sotto={g.note ?? ''}>
    {#snippet azioni()}
      {#if !S.modalitaSemplice}
        <button class="icona-btn" onclick={() => apri({ k: 'magazzino', id })} aria-label="Modifica magazzino"><Icona n="modifica" /></button>
      {/if}
    {/snippet}
  </Barra>

  <div class="contenuto">
    <!-- il cuore dell'app: il magazzino in 3D -->
    {#if vista === '3d'}
      <Mondo magazzinoId={id} {focus} altezza="calc(100dvh - 190px - env(safe-area-inset-bottom))" />
      <div class="scelte" style="justify-content:center">
        <button onclick={() => (vista = 'pianta')}>Pianta 2D</button>
        <button onclick={() => document.getElementById('elenco')?.scrollIntoView({ behavior: 'smooth' })}>Struttura</button>
      </div>
    {:else}
      <div class="card">
        <Pianta magazzinoId={id} modifica={disponi} onmobile={(mid) => vai({ k: 'mobile', id: mid })} onsposta={sposta} onarredo={apriArredo} onspostaArredo={spostaArredo} />
        <div style="padding:8px 16px 14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span style="flex:1;color:var(--ink2);font-size:14px">{disponi ? 'Trascina mobili ed elementi dove sono davvero.' : 'Tocca un mobile per vederlo di fronte. Il bordo scuro è il davanti.'}</span>
          {#if !S.modalitaSemplice}
            <button class="btn piccolo {disponi ? 'scuro' : ''}" onclick={() => (disponi = !disponi)}>{disponi ? 'Fatto' : 'Sposta mobili'}</button>
          {/if}
          <button class="btn piccolo primario" onclick={() => { vista = '3d'; disponi = false; }}>Torna al 3D</button>
        </div>
      </div>
    {/if}
    <!-- la struttura, a livelli: stanza › mobili › altre cose -->
    <div id="elenco"></div>
    <button class="card riga stanza" onclick={() => !S.modalitaSemplice && apri({ k: 'magazzino', id })}>
      <span class="ico-tondo accento"><Icona n="magazzino" /></span>
      <span class="testo"><div class="t1">Stanza</div><div class="t2">{stanza}</div></span>
      {#if !S.modalitaSemplice}<span class="chev"><Icona n="avanti" s={20} /></span>{/if}
    </button>

    <div class="sez">
      <span>Mobili</span>
      {#if !S.modalitaSemplice}<button onclick={() => apri({ k: 'mobile', magazzinoId: id })} aria-label="Aggiungi mobile"><Icona n="piu" s={18} /> Mobile</button>{/if}
    </div>
    <div class="card">
      {#each mobili as m (m.id)}
        <button class="riga" onclick={() => vai({ k: 'mobile', id: m.id })}>
          <span class="ico-tondo accento"><Icona n={m.tipo} /></span>
          <span class="testo">
            <div class="t1">{nomeMobile(m)}{m.nome ? ` · ${m.nome}` : ''}</div>
            <div class="t2">{riassunto(m)}</div>
          </span>
          <span class="chev"><Icona n="avanti" s={20} /></span>
        </button>
      {:else}
        <div class="vuoto">Ancora nessun mobile. Aggiungi scaffali, cassettiere, armadi…</div>
      {/each}
    </div>

    <div class="sez">
      <span>Altre cose</span>
      {#if !S.modalitaSemplice}<button onclick={() => apri({ k: 'arredo', magazzinoId: id })} aria-label="Aggiungi elemento"><Icona n="piu" s={18} /> Elemento</button>{/if}
    </div>
    <div class="card">
      {#each arredi as a (a.id)}
        <button class="riga" onclick={() => apriArredo(a.id)}>
          <span class="ico-tondo"><Icona n="arredo" /></span>
          <span class="testo"><div class="t1">{a.nome || TIPI_ARREDO[a.tipo].nome}</div><div class="t2">{a.larghezza}×{a.profondita}×{a.altezza} cm{a.z ? ` · da terra ${a.z}` : ''}</div></span>
          {#if !S.modalitaSemplice}<span class="chev"><Icona n="avanti" s={20} /></span>{/if}
        </button>
      {:else}
        <div class="vuoto">Pilastri, caldaia, auto, botti… non contengono niente ma aiutano a riconoscere il posto.</div>
      {/each}
    </div>
  </div>
{:else}
  <Barra titolo="Magazzino eliminato" />
{/if}

<style>
  .stanza { box-shadow: var(--shadow); background: var(--card); border-radius: var(--radius); border: 0; }
  .sez { display: flex; align-items: center; justify-content: space-between; margin: 6px 4px -6px; font-size: 13px; font-weight: 600; color: var(--ink2); }
  .sez button { border: 0; background: none; color: var(--accent-text); font-weight: 650; font-size: 15px; display: inline-flex; align-items: center; gap: 4px; padding: 6px 2px; }
</style>
