<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import Pianta from '../components/Pianta.svelte';
  import Vista3D from '../components/Vista3D.svelte';
  import { S, mag, mob, mobiliDi, nomeMobile, salvaMobile } from '../lib/store.svelte';
  import { vai, apri, avvisa } from '../lib/nav.svelte';
  import type { Mobile } from '../lib/types';
  let { id }: { id: string } = $props();
  const g = $derived(mag(id));
  const mobili = $derived((S.rev, mobiliDi(id)));
  let disponi = $state(false);
  let vista = $state<'pianta' | '3d'>('pianta');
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
    {#if mobili.length}
      <div class="card">
        <div class="scelte" style="padding:12px 12px 8px">
          <button class:on={vista === 'pianta'} onclick={() => (vista = 'pianta')}>Pianta</button>
          <button class:on={vista === '3d'} onclick={() => { vista = '3d'; disponi = false; }}>3D</button>
        </div>
        {#if vista === '3d'}
          <div style="padding:0 8px"><Vista3D magazzinoId={id} onmobile={(mid) => vai({ k: 'mobile', id: mid })} onscatola={(sid) => vai({ k: 'scatola', id: sid })} /></div>
        {:else}
          <Pianta magazzinoId={id} modifica={disponi} onmobile={(mid) => vai({ k: 'mobile', id: mid })} onsposta={sposta} />
        {/if}
        <div style="padding:8px 16px 14px;display:flex;align-items:center;gap:10px">
          <span style="flex:1;color:var(--ink2);font-size:14px">{disponi ? 'Trascina i mobili dove sono davvero.' : 'Tocca un mobile per vederlo di fronte. Il bordo scuro è il davanti.'}</span>
          {#if !S.modalitaSemplice}
            <button class="btn piccolo {disponi ? 'scuro' : ''}" onclick={() => (disponi = !disponi)}>{disponi ? 'Fatto' : 'Sposta mobili'}</button>
          {/if}
        </div>
      </div>
    {/if}
    <div class="card">
      <h2>Mobili</h2>
      {#each mobili as m (m.id)}
        <button class="riga" onclick={() => vai({ k: 'mobile', id: m.id })}>
          <span class="ico-tondo"><Icona n={m.tipo} /></span>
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
    {#if !S.modalitaSemplice}
      <button class="btn primario largo" onclick={() => apri({ k: 'mobile', magazzinoId: id })}><Icona n="piu" /> Aggiungi mobile</button>
    {/if}
  </div>
{:else}
  <Barra titolo="Magazzino eliminato" />
{/if}
