<script lang="ts">
  import { onMount } from 'svelte';
  import Icona from './components/Icona.svelte';
  import Cerca from './pagine/Cerca.svelte';
  import Esplora from './pagine/Esplora.svelte';
  import Altro from './pagine/Altro.svelte';
  import Magazzino from './pagine/Magazzino.svelte';
  import FormMagazzino from './fogli/FormMagazzino.svelte';
  import FormMobile from './fogli/FormMobile.svelte';
  import FormScatola from './fogli/FormScatola.svelte';
  import FormOggetto from './fogli/FormOggetto.svelte';
  import Contenuto from './components/Contenuto.svelte';
  import ElencoVano from './components/ElencoVano.svelte';
  import { S, carica, scat, ogg } from './lib/store.svelte';
  import { esempiAlPrimoAvvio } from './lib/esempi';
  import { copiaTutto, inAnteprima } from './lib/copie.svelte';
  import { nav, vistaCorrente, scheda, chiudi, installaIndietro } from './lib/nav.svelte';

  onMount(async () => { installaIndietro(); await carica(); await esempiAlPrimoAvvio(); });
  // tema chiaro/scuro: "automatico" segue il telefono
  $effect(() => {
    const t = S.tema;
    if (t === 'auto') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = t;
    const scuro = t === 'scuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scuro ? '#0e1014' : '#f4f2ee');
  });

  // anteprima: copia di sicurezza poco dopo ogni modifica
  let attesa: ReturnType<typeof setTimeout>;
  $effect(() => { S.rev; if (!inAnteprima || !S.pronto) return; clearTimeout(attesa); attesa = setTimeout(copiaTutto, 1500); });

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
      {#if nav.sotto.length}
        <!-- foglio aperto sopra un altro: si torna a quello di prima -->
        {@const prima = nav.sotto[nav.sotto.length - 1]}
        <button class="indietro-foglio" onclick={chiudi}><Icona n="indietro" s={18} /> {prima.k === 'contenuto' ? `Scatola ${scat(prima.id)?.numero ?? ''}` : prima.k === 'oggetto' && prima.id ? (ogg(prima.id)?.nome ?? 'Indietro') : 'Indietro'}</button>
      {/if}
      {#key f}
      {#if f.k === 'magazzino'}<FormMagazzino id={f.id} />
      {:else if f.k === 'mobile'}<FormMobile id={f.id} magazzinoId={f.magazzinoId} daMondo={f.daMondo} />
      {:else if f.k === 'scatola'}<FormScatola id={f.id} vanoId={f.vanoId} dentroScatolaId={f.dentroScatolaId} posizione={f.posizione} daMondo={f.daMondo} scritta={f.k === 'scatola' ? f.scritta : undefined} />
      {:else if f.k === 'oggetto'}<FormOggetto id={f.id} vanoId={f.vanoId} scatolaId={f.scatolaId} posizione={f.posizione} daMondo={f.daMondo} />
      {:else if f.k === 'contenuto'}<Contenuto id={f.id} foglio inMondo={f.inMondo} aggiungi={f.aggiungi} />
      {:else if f.k === 'elenco'}<ElencoVano vanoId={f.vanoId} />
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
