<script lang="ts">
  // I magazzini: un tocco e si entra nella mappa 3D. Qui si creano i magazzini nuovi e si
  // rimettono a posto le cose rimaste senza posto.
  import Icona from '../components/Icona.svelte';
  import Pianta from '../components/Pianta.svelte';
  import { S, mobiliDi, senzaPosto, magazzinoDi } from '../lib/store.svelte';
  import { vai, apri, tagliaPer } from '../lib/nav.svelte';

  const conta = (id: string) => {
    const ns = S.scatole.filter((x) => magazzinoDi(x.id) === id).length;
    const no = S.oggetti.filter((x) => magazzinoDi(x.id) === id).length;
    const nm = mobiliDi(id).length;
    return `${nm} ${nm === 1 ? 'mobile' : 'mobili'} · ${ns} ${ns === 1 ? 'scatola' : 'scatole'} · ${no} ${no === 1 ? 'oggetto' : 'oggetti'}`;
  };
  const sp = $derived((S.rev, senzaPosto()));
</script>

<header class="barra">
  <div class="titoli"><h1>Magazzini</h1></div>
</header>

<div class="contenuto">
  {#each S.magazzini as g (g.id)}
    <button class="card mag" onclick={() => vai({ k: 'magazzino', id: g.id })}>
      <span class="mini-pianta" aria-hidden="true"><Pianta magazzinoId={g.id} altezzaMax="120px" /></span>
      <span class="riga-mag">
        <span class="testo"><span class="t1">{g.nome}</span><span class="t2">{conta(g.id)}</span></span>
        <span class="apri"><Icona n="cubo" s={18} /> Apri</span>
      </span>
    </button>
  {:else}
    <div class="card"><div class="vuoto">Nessun magazzino. Tocca + in basso per crearne uno.</div></div>
  {/each}

  {#if sp.scatole.length || sp.oggetti.length}
    <div class="card">
      <h2>Da rimettere a posto</h2>
      <p class="spiega">Tocca una riga, poi nel 3D tocca dove si trova.</p>
      {#each sp.scatole as s (s.id)}
        <button class="riga" onclick={() => tagliaPer('scatola', s.id, S.magazzini[0]?.id)}>
          <span class="ico-tondo accento" style="font-weight:900">{s.numero}</span>
          <span class="testo"><div class="t1">{s.scritta || `Scatola ${s.numero}`}</div></span>
          <span class="chev"><Icona n="avanti" s={20} /></span>
        </button>
      {/each}
      {#each sp.oggetti as o (o.id)}
        <button class="riga" onclick={() => tagliaPer('oggetto', o.id, S.magazzini[0]?.id)}>
          <span class="ico-tondo"><Icona n="oggetto" /></span>
          <span class="testo"><div class="t1">{o.nome}</div></span>
          <span class="chev"><Icona n="avanti" s={20} /></span>
        </button>
      {/each}
    </div>
  {/if}

  {#if !S.modalitaSemplice && S.magazzini.length}
    <div style="height:56px"></div>
  {/if}
</div>
{#if !S.modalitaSemplice}<button class="fab-pag" onclick={() => apri({ k: 'magazzino' })} aria-label="Aggiungi un magazzino"><Icona n="piu" s={28} /></button>{/if}

<style>
  .fab-pag { position: fixed; right: max(12px, calc(50vw - 308px)); bottom: calc(env(safe-area-inset-bottom) + 84px); z-index: 4; width: 56px; height: 56px; border-radius: 50%; border: 0; background: var(--accent); color: var(--accent-ink); box-shadow: 0 10px 24px rgba(0,0,0,.22); display: grid; place-items: center; }
  .mag { display: block; width: 100%; padding: 0; border: 0; text-align: left; color: var(--ink); }
  .mini-pianta { display: block; pointer-events: none; padding: 10px 10px 0; }
  .riga-mag { display: flex; align-items: center; gap: 10px; padding: 12px 16px 14px; }
  .riga-mag .testo { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .riga-mag .t1 { font-weight: 700; font-size: 18px; }
  .riga-mag .t2 { font-size: 14px; color: var(--ink2); }
  .apri { flex: none; display: inline-flex; align-items: center; gap: 4px; background: var(--accent); color: var(--accent-ink); border-radius: 12px; padding: 8px 12px; font-weight: 700; font-size: 15px; }
  .spiega { margin: -4px 16px 6px; color: var(--ink2); font-size: 14px; }
</style>
