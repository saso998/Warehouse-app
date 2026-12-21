<script lang="ts">
  // Cosa c'è dentro una scatola: la lista è il cuore. Si aggiunge dal campo in basso (sotto il pollice),
  // la quantità si cambia con − e +; foto, misure e note della scatola stanno in una riga chiusa.
  import { onMount } from 'svelte';
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { S, scat, scatoleDentro, oggettiIn, salvaOggetto, uid, magazzinoDi, doveBreve } from '../lib/store.svelte';
  import { apriSopra, chiudi, avvisa, tagliaPer } from '../lib/nav.svelte';
  import { leggiQuantita } from '../lib/testo';
  import type { Oggetto } from '../lib/types';

  let { id, foglio = false, inMondo = false, aggiungi: subito = false }: { id: string; foglio?: boolean; inMondo?: boolean; aggiungi?: boolean } = $props();
  const s = $derived((S.rev, scat(id)));
  const og = $derived((S.rev, oggettiIn({ scatolaId: id })));
  const dentro = $derived((S.rev, scatoleDentro(id)));
  const magId = $derived((S.rev, magazzinoDi(id)));
  const totale = $derived(og.length + dentro.length);
  let nuovo = $state('');
  let menu = $state(false);
  let filtro = $state('');
  let campo: HTMLInputElement;
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ogF = $derived(filtro.trim() ? og.filter((o) => norm(`${o.nome} ${o.note ?? ''} ${o.paroleChiave ?? ''}`).includes(norm(filtro.trim()))) : og);
  const denF = $derived(filtro.trim() ? dentro.filter((d) => norm(`${d.numero} ${d.scritta ?? ''}`).includes(norm(filtro.trim()))) : dentro);

  onMount(() => { if (subito) setTimeout(() => campo?.focus(), 250); });

  async function aggiungi(e: SubmitEvent) {
    e.preventDefault();
    if (!nuovo.trim()) return;
    // "viti x 20" o "3 lampadine" → quantità
    const { nome, quantita } = leggiQuantita(nuovo);
    await salvaOggetto({ id: uid(), nome, quantita, scatolaId: id, aggiornato: Date.now() });
    nuovo = '';
    avvisa(`Aggiunto "${nome}"`);
    campo?.focus();
  }
  async function cambiaQta(o: Oggetto, d: number) {
    const q = Math.max(1, (o.quantita ?? 1) + d);
    if (q === (o.quantita ?? 1)) return;
    await salvaOggetto({ ...o, quantita: q > 1 ? q : undefined, aggiornato: Date.now() });
  }
</script>

{#if s}
  <div class="cont">
    <div class="testa">
      <div class="numero" aria-label="Scatola numero {s.numero}">{s.numero}</div>
      <div class="titoli">
        <div class="t1">{s.scritta || `Scatola ${s.numero}`}</div>
        <div class="t2">{doveBreve(id)} · {totale === 0 ? 'vuota' : totale === 1 ? '1 cosa' : `${totale} cose`}</div>
      </div>
      <button class="tondo" onclick={() => (menu = !menu)} aria-label="Altre azioni" aria-expanded={menu}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>
      </button>
      {#if foglio}<button class="tondo" onclick={chiudi} aria-label="Chiudi"><Icona n="x" s={20} /></button>{/if}
    </div>
    {#if menu}
      <div class="menu" role="menu">
        <button role="menuitem" onclick={() => { menu = false; apriSopra({ k: 'scatola', id }); }}>Foto, misure e note della scatola</button>
        <button role="menuitem" onclick={() => { menu = false; tagliaPer('scatola', id, magId); }}>Sposta la scatola</button>
        <button role="menuitem" onclick={() => { menu = false; apriSopra({ k: 'scatola', dentroScatolaId: id }); }}>Metti una scatola dentro</button>
      </div>
    {/if}
    {#if s.note}<p class="nota-sc">{s.note.split('\n')[0]}</p>{/if}

    {#if totale > 6}
      <label class="filtro"><Icona n="cerca" s={16} /><input type="search" bind:value={filtro} placeholder="Cerca in questa scatola" aria-label="Cerca in questa scatola" /></label>
    {/if}

    {#if og.length}
      <ul class="lista">
        {#each ogF as o (o.id)}
          <li>
            <button class="apri" onclick={() => apriSopra({ k: 'oggetto', id: o.id })}>
              {#if o.fotoId}<span class="mini"><Foto id={o.fotoId} alt={o.nome} /></span>{/if}
              <span class="nome">{o.nome}{#if o.note}<small>{o.note.split('\n')[0]}</small>{/if}</span>
            </button>
            <span class="passo" aria-label="Quantità di {o.nome}">
              <button onclick={() => cambiaQta(o, -1)} disabled={(o.quantita ?? 1) <= 1} aria-label="Uno in meno di {o.nome}">−</button>
              <b>{o.quantita ?? 1}</b>
              <button onclick={() => cambiaQta(o, 1)} aria-label="Uno in più di {o.nome}">+</button>
            </span>
          </li>
        {/each}
        {#if !ogF.length}<li class="niente">Niente con "{filtro}"</li>{/if}
      </ul>
    {:else if !dentro.length}
      <p class="vuota">Non c'è ancora niente.<br />Scrivi qui sotto cosa contiene, una cosa alla volta.</p>
    {/if}

    <!-- scatole dentro: capita di rado, quindi in piccolo -->
    {#if denF.length}
      <div class="dentro">
        <span class="etich">Contiene anche</span>
        {#each denF as d (d.id)}
          <button onclick={() => apriSopra({ k: 'contenuto', id: d.id, inMondo })}>
            <span class="sc">{d.numero}</span>{d.scritta || `Scatola ${d.numero}`}<small>{oggettiIn({ scatolaId: d.id }).length} cose</small><Icona n="avanti" s={16} />
          </button>
        {/each}
      </div>
    {/if}

    <!-- aggiungere: sempre a portata di pollice; la foto è facoltativa, quindi discreta -->
    <form class="aggiungi" onsubmit={aggiungi}>
      <div class="campo-agg">
        <input bind:this={campo} bind:value={nuovo} placeholder="Aggiungi: es. metro, viti x 20" aria-label="Nuovo oggetto" enterkeyhint="done" />
        <button type="button" class="foto" onclick={() => apriSopra({ k: 'oggetto', scatolaId: id })} aria-label="Aggiungi con foto e dettagli" title="Con foto e dettagli"><Icona n="foto" s={18} /></button>
      </div>
      <button type="submit" class="piu" disabled={!nuovo.trim()} aria-label="Aggiungi"><Icona n="piu" s={22} /></button>
    </form>
  </div>
{:else}
  <div class="cont"><p class="vuota">Questa scatola non c'è più.</p>{#if foglio}<button class="btn largo" onclick={chiudi}>Chiudi</button>{/if}</div>
{/if}

<style>
  .cont { display: flex; flex-direction: column; gap: 12px; }
  .testa { display: flex; align-items: center; gap: 12px; }
  .numero { flex: none; min-width: 50px; height: 50px; padding: 0 8px; box-sizing: border-box; border-radius: 14px; background: var(--accent); color: var(--accent-ink);
    display: grid; place-items: center; font-size: 24px; font-weight: 900; }
  .titoli { flex: 1; min-width: 0; }
  .t1 { font-size: 21px; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
  .t2 { font-size: 14px; color: var(--ink2); margin-top: 2px; }
  .tondo { flex: none; width: 40px; height: 40px; border-radius: 50%; border: 0; background: var(--fill); color: var(--ink); display: grid; place-items: center; }
  .menu { display: flex; flex-direction: column; background: var(--card); border-radius: 14px; box-shadow: var(--shadow); overflow: hidden; }
  .menu button { border: 0; background: none; color: var(--ink); font: inherit; font-size: 16px; text-align: left; padding: 13px 14px; }
  .menu button + button { border-top: 1px solid var(--line); }
  .nota-sc { margin: -4px 0 0; font-size: 14px; color: var(--ink2); }
  .filtro { display: flex; align-items: center; gap: 8px; padding: 0 12px; border-radius: 12px; background: var(--fill); color: var(--ink2); }
  .filtro input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 16px; padding: 10px 0; color: var(--ink); outline: 0; }
  .lista { list-style: none; margin: 0; padding: 0; background: var(--card); border-radius: 16px; overflow: hidden; }
  .lista li { display: flex; align-items: center; }
  .lista li + li { border-top: 1px solid var(--line); }
  .apri { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; border: 0; background: none; text-align: left; padding: 12px 6px 12px 16px; min-height: 52px; color: var(--ink); }
  .nome { flex: 1; min-width: 0; font-size: 17px; font-weight: 600; overflow-wrap: anywhere; display: flex; flex-direction: column; }
  .nome small { font-size: 13px; font-weight: 400; color: var(--ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini { flex: none; width: 34px; height: 34px; border-radius: 8px; overflow: hidden; }
  .mini :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  /* quantità: una pillola leggera, non tre bottoni pesanti */
  .passo { flex: none; display: flex; align-items: center; margin-right: 12px; border-radius: 999px; background: var(--fill); }
  .passo button { width: 32px; height: 32px; border: 0; background: none; color: var(--ink2); font-size: 18px; line-height: 1; }
  .passo button:disabled { opacity: .3; }
  .passo b { min-width: 18px; text-align: center; font-size: 15px; font-weight: 650; }
  .niente { padding: 14px 16px; color: var(--ink2); }
  .vuota { margin: 10px 0; color: var(--ink2); font-size: 15px; text-align: center; line-height: 1.5; }
  .dentro { display: flex; flex-direction: column; gap: 2px; }
  .dentro .etich { font-size: 12px; font-weight: 600; color: var(--ink2); letter-spacing: .04em; text-transform: uppercase; padding: 0 4px 2px; }
  .dentro button { display: flex; align-items: center; gap: 8px; border: 0; background: none; color: var(--ink); font: inherit; font-size: 15px; text-align: left; padding: 6px 4px; }
  .dentro small { margin-left: auto; color: var(--ink2); font-size: 13px; }
  .sc { min-width: 26px; height: 22px; padding: 0 4px; box-sizing: border-box; border-radius: 6px; border: 1.5px solid var(--accent); color: var(--accent-text); display: grid; place-items: center; font-weight: 800; font-size: 12px; }
  .aggiungi { position: sticky; bottom: 0; display: flex; gap: 8px; padding: 10px 0 calc(6px + env(safe-area-inset-bottom)); background: var(--bg); }
  .campo-agg { flex: 1; min-width: 0; position: relative; display: flex; }
  .campo-agg input { flex: 1; min-width: 0; font-size: 17px; padding: 13px 46px 13px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
  .campo-agg input:focus { outline: 0; border-color: var(--accent); }
  .campo-agg .foto { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 36px; height: 36px; border: 0; border-radius: 10px; background: none; color: var(--ink3, var(--ink2)); display: grid; place-items: center; }
  .piu { flex: none; width: 50px; border-radius: 14px; border: 0; background: var(--accent); display: grid; place-items: center; color: var(--accent-ink); }
  .piu:disabled { background: var(--fill); color: var(--ink3); }
</style>
