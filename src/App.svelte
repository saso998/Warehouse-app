<script lang="ts">
  import { onMount } from 'svelte';
  import Icona from './components/Icona.svelte';
  import Cerca from './pagine/Cerca.svelte';
  import Esplora from './pagine/Esplora.svelte';
  import Altro from './pagine/Altro.svelte';
  import Magazzino from './pagine/Magazzino.svelte';
  import Mobile from './pagine/Mobile.svelte';
  import Vano from './pagine/Vano.svelte';
  import Scatola from './pagine/Scatola.svelte';
  import Oggetto from './pagine/Oggetto.svelte';
  import SenzaPosto from './pagine/SenzaPosto.svelte';
  import FormMagazzino from './fogli/FormMagazzino.svelte';
  import FormMobile from './fogli/FormMobile.svelte';
  import FormScatola from './fogli/FormScatola.svelte';
  import FormOggetto from './fogli/FormOggetto.svelte';
  import Sposta from './fogli/Sposta.svelte';
  import Prestito from './fogli/Prestito.svelte';
  import Contenuto from './components/Contenuto.svelte';
  import FormArredo from './fogli/FormArredo.svelte';
  import { S, carica } from './lib/store.svelte';
  import { esempiAlPrimoAvvio } from './lib/esempi';
  import { nav, vistaCorrente, scheda, chiudi, installaIndietro } from './lib/nav.svelte';

  onMount(async () => { installaIndietro(); await carica(); await esempiAlPrimoAvvio(); });
  // tema chiaro/scuro: "automatico" segue il telefono
  $effect(() => {
    const t = S.tema;
    if (t === 'auto') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = t;
    const scuro = t === 'scuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scuro ? '#0e1014' : '#f4f2ee');
  });

  const v = $derived(vistaCorrente());
  const f = $derived(nav.foglio);
  // La scheda in basso evidenziata dipende dalla radice della pila
  const radice = $derived(nav.pila[0].k);
  const TABS = [
    { k: 'cerca', t: 'Cerca', i: 'cerca' },
    { k: 'esplora', t: 'Magazzini', i: 'magazzino' },
    { k: 'altro', t: 'Altro', i: 'altro' },
  ] as const;
</script>

<div class="app">
  {#if S.errore}
    <div class="centro"><div><Icona n="avviso" s={40} /><p>{S.errore}</p></div></div>
  {:else if !S.pronto}
    <div class="centro">Carico…</div>
  {:else}
    <!-- la chiave forza un componente nuovo a ogni cambio di schermata -->
    {#key nav.pila.length + ':' + ('id' in v ? v.id : v.k)}
      {#if v.k === 'cerca'}<Cerca />
      {:else if v.k === 'esplora'}<Esplora />
      {:else if v.k === 'altro'}<Altro />
      {:else if v.k === 'magazzino'}<Magazzino id={v.id} focus={v.focus} />
      {:else if v.k === 'mobile'}<Mobile id={v.id} />
      {:else if v.k === 'vano'}<Vano id={v.id} />
      {:else if v.k === 'scatola'}<Scatola id={v.id} />
      {:else if v.k === 'oggetto'}<Oggetto id={v.id} />
      {:else if v.k === 'senzaPosto'}<SenzaPosto />
      {/if}
    {/key}
  {/if}
</div>

<nav class="tabs" aria-label="Sezioni">
  <div class="in">
    {#each TABS as t}
      <button class:on={radice === t.k} onclick={() => scheda(t.k)}>
        <span class="pill"><Icona n={t.i} /></span>{t.t}
      </button>
    {/each}
  </div>
</nav>

{#if f}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="velo" onclick={(e) => { if (e.target === e.currentTarget) chiudi(); }}>
    <div class="foglio" role="dialog" aria-modal="true">
      <div class="maniglia"></div>
      {#key f}
      {#if f.k === 'magazzino'}<FormMagazzino id={f.id} />
      {:else if f.k === 'mobile'}<FormMobile id={f.id} magazzinoId={f.magazzinoId} daMondo={f.daMondo} />
      {:else if f.k === 'scatola'}<FormScatola id={f.id} vanoId={f.vanoId} dentroScatolaId={f.dentroScatolaId} posizione={f.posizione} daMondo={f.daMondo} />
      {:else if f.k === 'oggetto'}<FormOggetto id={f.id} vanoId={f.vanoId} scatolaId={f.scatolaId} posizione={f.posizione} daMondo={f.daMondo} />
      {:else if f.k === 'sposta'}<Sposta cosa={f.cosa} id={f.id} />
      {:else if f.k === 'prestito'}<Prestito id={f.id} />
      {:else if f.k === 'arredo'}<FormArredo id={f.id} magazzinoId={f.magazzinoId} daMondo={f.daMondo} />
      {:else if f.k === 'contenuto'}<Contenuto id={f.id} foglio inMondo={f.inMondo} />
      {/if}
      {/key}
    </div>
  </div>
{/if}

{#if nav.domanda}
  {@const d = nav.domanda}
  <div class="velo" style="align-items:center;z-index:40;padding:20px">
    <div class="card" role="alertdialog" aria-modal="true" style="padding:20px;max-width:420px;width:100%">
      <p style="margin:0 0 18px;font-size:18px;white-space:pre-line">{d.testo}</p>
      <div class="azioni">
        <button class="btn" onclick={() => d.risolvi(false)}>Annulla</button>
        <button class="btn {d.pericolo ? 'scuro' : 'primario'}" style={d.pericolo ? 'background:var(--danger)' : ''} onclick={() => d.risolvi(true)}>{d.si}</button>
      </div>
    </div>
  </div>
{/if}

{#if nav.avviso}<div class="toast" role="status">{nav.avviso}</div>{/if}
