<script lang="ts">
  // Cosa c'è dentro una scatola: la lista è il cuore. Si aggiunge dal campo in basso (sotto il pollice),
  // la quantità si cambia con − e +; foto, misure e note della scatola stanno in una riga chiusa.
  import { onMount } from 'svelte';
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { S, scat, scatoleDentro, oggettiIn, salvaOggetto, uid, magazzinoDi, doveBreve, DIM_SCATOLA } from '../lib/store.svelte';
  import { apriSopra, chiudi, avvisa, tagliaPer } from '../lib/nav.svelte';
  import { leggiQuantita } from '../lib/testo';
  import { CATALOGO } from '../lib/catalogo';
  import { COLORI_OGGETTO } from '../lib/geometria';
  import type { Oggetto } from '../lib/types';

  let { id, foglio = false, inMondo = false, aggiungi: subito = false }: { id: string; foglio?: boolean; inMondo?: boolean; aggiungi?: boolean } = $props();
  const s = $derived((S.rev, scat(id)));
  const og = $derived((S.rev, oggettiIn({ scatolaId: id })));
  const dentro = $derived((S.rev, scatoleDentro(id)));
  const magId = $derived((S.rev, magazzinoDi(id)));
  const totale = $derived(og.length + dentro.length);
  let nuovo = $state('');
  let filtro = $state('');
  let campo: HTMLInputElement;
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ogF = $derived(filtro.trim() ? og.filter((o) => norm(`${o.nome} ${o.note ?? ''} ${o.paroleChiave ?? ''}`).includes(norm(filtro.trim()))) : og);
  const denF = $derived(filtro.trim() ? dentro.filter((d) => norm(`${d.numero} ${d.scritta ?? ''}`).includes(norm(filtro.trim()))) : dentro);
  // colore del pallino: quello dell'oggetto nel 3D, se c'è
  const tinta = (o: Oggetto) => o.colore ?? (o.modello ? CATALOGO[o.modello]?.colore : undefined) ?? COLORI_OGGETTO[[...o.id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORI_OGGETTO.length];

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
      {#if foglio}<button class="tondo" onclick={chiudi} aria-label="Chiudi"><Icona n="x" s={20} /></button>{/if}
    </div>

    {#if totale > 6}
      <label class="filtro"><Icona n="cerca" s={16} /><input type="search" bind:value={filtro} placeholder="Cerca in questa scatola ({totale})" aria-label="Cerca in questa scatola" /></label>
    {/if}

    {#if totale}
      <ul class="lista">
        {#each ogF as o (o.id)}
          <li>
            <button class="apri" onclick={() => apriSopra({ k: 'oggetto', id: o.id })}>
              {#if o.fotoId}<span class="mini"><Foto id={o.fotoId} alt={o.nome} /></span>{:else}<span class="mini tinta" style="background:{tinta(o)}"></span>{/if}
              <span class="nome">{o.nome}{#if o.note}<small>{o.note.split('\n')[0]}</small>{/if}</span>
            </button>
            <span class="passo">
              <button onclick={() => cambiaQta(o, -1)} disabled={(o.quantita ?? 1) <= 1} aria-label="Uno in meno di {o.nome}">−</button>
              <b>{o.quantita ?? 1}</b>
              <button onclick={() => cambiaQta(o, 1)} aria-label="Uno in più di {o.nome}">+</button>
            </span>
          </li>
        {/each}
        {#each denF as d (d.id)}
          <li>
            <button class="apri" onclick={() => apriSopra({ k: 'contenuto', id: d.id, inMondo })}>
              <span class="mini sc">{d.numero}</span>
              <span class="nome">{d.scritta || `Scatola ${d.numero}`}<small>dentro questa · {oggettiIn({ scatolaId: d.id }).length} cose</small></span>
              <Icona n="avanti" s={18} />
            </button>
          </li>
        {/each}
        {#if !ogF.length && !denF.length}<li class="niente">Niente con "{filtro}"</li>{/if}
      </ul>
    {:else}
      <p class="vuota">Non c'è ancora niente. Scrivi qui sotto cosa contiene, una cosa alla volta (anche "viti x 20").</p>
    {/if}

    <!-- i dettagli della scatola ci sono, ma chiusi -->
    <button class="riga-det" onclick={() => apriSopra({ k: 'scatola', id })}>
      {#if s.fotoId}<span class="mini"><Foto id={s.fotoId} alt="Foto della scatola" /></span>{/if}
      <span class="nome-det">Foto, misure e note della scatola<small>{s.larghezza || DIM_SCATOLA.l} × {s.profondita || DIM_SCATOLA.p} × {s.altezza || DIM_SCATOLA.h} cm{s.note ? ' · ' + s.note.split('\n')[0] : ''}</small></span>
      <Icona n="avanti" s={18} />
    </button>
    <div class="piede">
      <button onclick={() => apriSopra({ k: 'scatola', dentroScatolaId: id })}><Icona n="scatola" s={18} /> Scatola dentro</button>
      <button onclick={() => tagliaPer('scatola', id, magId)}><Icona n="forbici" s={18} /> Sposta la scatola</button>
    </div>

    <!-- aggiungere: sempre a portata di pollice -->
    <form class="aggiungi" onsubmit={aggiungi}>
      <input bind:this={campo} bind:value={nuovo} placeholder="Aggiungi: es. metro, viti x 20…" aria-label="Nuovo oggetto" enterkeyhint="done" />
      <button type="button" class="foto" onclick={() => apriSopra({ k: 'oggetto', scatolaId: id })} aria-label="Aggiungi con foto e dettagli"><Icona n="foto" s={22} /></button>
      <button type="submit" disabled={!nuovo.trim()} aria-label="Aggiungi"><Icona n="piu" s={22} /></button>
    </form>
  </div>
{:else}
  <div class="cont"><p class="vuota">Questa scatola non c'è più.</p>{#if foglio}<button class="btn largo" onclick={chiudi}>Chiudi</button>{/if}</div>
{/if}

<style>
  .cont { display: flex; flex-direction: column; gap: 12px; }
  .testa { display: flex; align-items: center; gap: 12px; }
  .numero { flex: none; min-width: 56px; height: 56px; padding: 0 10px; border-radius: 15px; background: var(--accent); color: var(--accent-ink);
    display: grid; place-items: center; font-size: 27px; font-weight: 900; box-shadow: inset 0 -4px 0 #0000001a; }
  .titoli { flex: 1; min-width: 0; }
  .t1 { font-size: 22px; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
  .t2 { font-size: 14px; color: var(--ink2); margin-top: 2px; }
  .tondo { flex: none; width: 42px; height: 42px; border-radius: 50%; border: 0; background: var(--fill); color: var(--ink); display: grid; place-items: center; }
  .filtro { display: flex; align-items: center; gap: 8px; padding: 0 12px; border-radius: 12px; background: var(--fill); color: var(--ink2); }
  .filtro input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 16px; padding: 11px 0; color: var(--ink); outline: 0; }
  .lista { list-style: none; margin: 0; padding: 0; background: var(--card); border-radius: 18px; box-shadow: var(--shadow); overflow: hidden; }
  .lista li { display: flex; align-items: center; }
  .lista li + li { border-top: 1px solid var(--line); }
  .apri { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; border: 0; background: none; text-align: left; padding: 10px 8px 10px 12px; min-height: 60px; color: var(--ink); }
  .nome { flex: 1; min-width: 0; font-size: 18px; font-weight: 650; overflow-wrap: anywhere; display: flex; flex-direction: column; }
  .nome small, .nome-det small { font-size: 13px; font-weight: 500; color: var(--ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini { flex: none; width: 40px; height: 40px; border-radius: 10px; overflow: hidden; }
  .mini :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .mini.tinta { opacity: .85; }
  .mini.sc { background: var(--accent-soft); border: 2px solid var(--accent); display: grid; place-items: center; font-weight: 900; font-size: 15px; box-sizing: border-box; }
  .passo { flex: none; display: flex; align-items: center; gap: 6px; padding-right: 12px; }
  .passo button { width: 34px; height: 34px; border-radius: 50%; border: 0; background: var(--fill); color: var(--ink); font-size: 19px; line-height: 1; }
  .passo button:disabled { opacity: .35; }
  .passo b { min-width: 22px; text-align: center; font-size: 16px; }
  .niente { padding: 14px 16px; color: var(--ink2); }
  .vuota { margin: 6px 0; color: var(--ink2); font-size: 16px; text-align: center; }
  .riga-det { display: flex; align-items: center; gap: 12px; border: 0; background: var(--card); border-radius: 16px; box-shadow: var(--shadow); padding: 12px 14px; text-align: left; color: var(--ink); }
  .nome-det { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; display: flex; flex-direction: column; }
  .piede { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; }
  .piede button { border: 0; background: none; color: var(--ink2); font-weight: 600; font-size: 14px; display: inline-flex; align-items: center; gap: 6px; padding: 8px 10px; }
  .aggiungi { position: sticky; bottom: 0; display: flex; gap: 8px; padding: 10px 0 calc(6px + env(safe-area-inset-bottom)); background: var(--bg); margin-top: 4px; }
  .aggiungi input { flex: 1; min-width: 0; font-size: 17px; padding: 13px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
  .aggiungi input:focus { outline: 0; border-color: var(--accent); }
  .aggiungi button { flex: none; width: 52px; border-radius: 14px; border: 0; background: var(--accent); display: grid; place-items: center; color: var(--accent-ink); }
  .aggiungi button.foto { background: var(--fill); color: var(--ink); }
  .aggiungi button:disabled { background: var(--fill); color: var(--ink3); }
</style>
