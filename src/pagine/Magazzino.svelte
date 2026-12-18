<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import Pianta from '../components/Pianta.svelte';
  import Mondo from '../components/MondoPigro.svelte';
  import { S, mag, mob, salvaMobile, arredo, salvaArredo } from '../lib/store.svelte';
  import { apri, avvisa, indietro, nav } from '../lib/nav.svelte';
  let { id, focus }: { id: string; focus?: string } = $props();
  const g = $derived(mag(id));
  let disponi = $state(false);
  let vista = $state<'pianta' | '3d'>('3d');
  async function spostaArredo(aid: string, x: number, y: number) {
    const a = arredo(aid); if (a) await salvaArredo({ ...a, x, y });
  }
  const apriArredo = (aid: string) => !S.modalitaSemplice && apri({ k: 'arredo', id: aid });
  async function sposta(mid: string, x: number, y: number) {
    const m = mob(mid); if (!m) return;
    try { await salvaMobile({ ...m, x, y }); } catch (e) { avvisa((e as Error).message); }
  }

</script>

{#if g}
  <!-- tutto si fa dalla mappa 3D, a tutto schermo; i comandi stanno sopra, piccoli -->
  <Mondo magazzinoId={id} {focus} pieno>
    {#snippet comandi()}
      <button class="tondo3d" onclick={indietro} aria-label="Indietro"><Icona n="indietro" s={20} /></button>
      <span class="nome3d">{g.nome}</span>
      <span style="flex:1"></span>
      <button class="tondo3d" class:on={vista === 'pianta'} onclick={() => (vista = vista === 'pianta' ? '3d' : 'pianta')} aria-label="Pianta 2D" title="Pianta 2D"><Icona n="mappa" s={20} /></button>
      {#if !S.modalitaSemplice}<button class="tondo3d" onclick={() => apri({ k: 'magazzino', id })} aria-label="Modifica magazzino" title="Stanza, porte e finestre"><Icona n="modifica" s={19} /></button>{/if}
    {/snippet}
  </Mondo>

  {#if vista === 'pianta'}
    <!-- la pianta, in un riquadro sopra la mappa -->
    <div class="pannello2d vetro">
      <Pianta magazzinoId={id} modifica={disponi} onmobile={(mid) => { vista = '3d'; nav.selezione3d = { id: mid }; }} onsposta={sposta} onarredo={apriArredo} onspostaArredo={spostaArredo} altezzaMax="52dvh" />
      <div class="piede2d">
        <span>{disponi ? 'Trascina mobili ed elementi dove sono davvero.' : 'Tocca un mobile per vederlo nel 3D.'}</span>
        {#if !S.modalitaSemplice}<button class="btn piccolo {disponi ? 'scuro' : ''}" onclick={() => (disponi = !disponi)}>{disponi ? 'Fatto' : 'Sposta mobili'}</button>{/if}
        <button class="btn piccolo primario" onclick={() => { vista = '3d'; disponi = false; }}>Chiudi</button>
      </div>
    </div>
  {/if}
{:else}
  <Barra titolo="Magazzino eliminato" />
{/if}

<style>
  :global(.tondo3d) { flex: none; width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; color: var(--ink); border: 1px solid var(--glass-line); background: var(--glass); -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); box-shadow: 0 6px 20px rgba(0,0,0,.12); }
  :global(.tondo3d.on) { background: var(--accent); color: var(--accent-ink); }
  :global(.nome3d) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; font-size: 17px; letter-spacing: -0.01em; padding: 9px 14px; border-radius: 999px; color: var(--ink); background: var(--glass); -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); border: 1px solid var(--glass-line); }
  .pannello2d { position: fixed; z-index: 7; left: 10px; right: 10px; top: calc(env(safe-area-inset-top) + 62px); border-radius: 24px; padding: 10px; box-shadow: var(--shadow-alta); max-width: 640px; margin: 0 auto; }
  .piede2d { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 4px 2px; font-size: 14px; color: var(--ink2); }
  .piede2d span { flex: 1; min-width: 140px; }
</style>

