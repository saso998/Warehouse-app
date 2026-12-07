<script lang="ts">
  // "Dove si trova", a disegni: 1) la pianta con il mobile evidenziato,
  // 2) il mobile visto di fronte con il ripiano/cassetto e la scatola evidenziati.
  import Pianta from './Pianta.svelte';
  import Fronte from './Fronte.svelte';
  import Dove from './Dove.svelte';
  import Vista3D from './Vista3DPigra.svelte';
  import { scat, vano, mob, mag, nomeMobile } from '../lib/store.svelte';
  import { vai } from '../lib/nav.svelte';

  let { vanoId, scatolaId, compatto = false }: { vanoId?: string; scatolaId?: string; compatto?: boolean } = $props();

  // la scatola più esterna è quella visibile sul ripiano
  const esterna = $derived.by(() => {
    let s = scat(scatolaId), guard = 0;
    while (s?.dentroScatolaId && guard++ < 20) s = scat(s.dentroScatolaId);
    return s;
  });
  const v = $derived(vano(esterna ? esterna.vanoId : vanoId));
  const m = $derived(mob(v?.mobileId));
  const g = $derived(mag(m?.magazzinoId));
  let in3d = $state(false);
  const dentro = $derived(scatolaId && esterna && esterna.id !== scatolaId ? scat(scatolaId) : undefined);
</script>

{#if m && g && v}
  <div class="passo">
    <div class="num">1</div>
    <div class="testo">In <b>{g.nome}</b>, vai a <b>{nomeMobile(m)}</b>{m.nome ? ` (${m.nome})` : ''}</div>
    <button class="btn piccolo primario" onclick={() => vai({ k: 'magazzino', id: g.id, focus: scatolaId ?? m.id })}>Vedi in 3D</button>
  </div>
  {#if in3d}
    <div style="padding:0 8px"><Vista3D magazzinoId={g.id} evidMobile={m.id} evidScatola={esterna?.id} evidVano={v.id} onmobile={(id: string) => vai({ k: 'mobile', id })} onscatola={(id: string) => vai({ k: 'scatola', id })} altezza={compatto ? '36vh' : '44vh'} /></div>
  {:else}
    <Pianta magazzinoId={g.id} evidMobile={m.id} onmobile={(id: string) => vai({ k: 'mobile', id })} altezzaMax={compatto ? '30vh' : '40vh'} />
  {/if}
  <div class="passo">
    <div class="num">2</div>
    <div class="testo">
      {#if v.colonna && v.nome.startsWith('Colonna')}<b>Colonna {v.colonna}</b>: {/if}{v.tipo === 'cassetto' ? 'apri il' : v.tipo === 'ripiano' ? 'guarda il' : 'guarda:'} <b>{v.nome.replace(/^Colonna \d+, /, '')}</b>{#if esterna}, <b>scatola {esterna.numero}</b>{/if}{#if dentro}, dentro c'è la <b>scatola {dentro.numero}</b>{/if}
    </div>
  </div>
  <Fronte mobile={m} evidVano={v.id} evidScatola={esterna?.id} onvano={(id) => vai({ k: 'vano', id })} onscatola={(id) => vai({ k: 'scatola', id })} altezzaMax={compatto ? '34vh' : '44vh'} />
  {#if !compatto}<Dove {vanoId} scatolaId={scatolaId} />{/if}
{:else}
  <Dove {vanoId} scatolaId={scatolaId} />
{/if}

<style>
  .passo { display: flex; align-items: center; gap: 10px; padding: 12px 16px 6px; font-size: 16px; }
  .num { width: 28px; height: 28px; border-radius: 50%; background: var(--accent); color: var(--accent-ink); font-weight: 800; display: grid; place-items: center; flex: none; }
  .testo { flex: 1; }
</style>
