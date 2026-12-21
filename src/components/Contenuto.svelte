<script lang="ts">
  // Cosa c'è dentro una scatola: la lista è il cuore. Si aggiunge dal campo in basso (sotto il pollice),
  // la quantità si cambia con − e +; foto, misure e note della scatola stanno in una riga chiusa.
  import { onMount } from 'svelte';
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { S, scat, scatoleDentro, oggettiIn, salvaOggetto, uid, magazzinoDi, doveBreve, DIM_SCATOLA } from '../lib/store.svelte';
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
  let tipo = $state<'oggetto' | 'scatola'>('oggetto');
  let dettagli = $state(false);
  const misure = $derived(s ? `${s.larghezza || DIM_SCATOLA.l} × ${s.profondita || DIM_SCATOLA.p} × ${s.altezza || DIM_SCATOLA.h} cm` : '');
  let filtro = $state('');
  let campo = $state<HTMLInputElement>();
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ogF = $derived(filtro.trim() ? og.filter((o) => norm(`${o.nome} ${o.note ?? ''} ${o.paroleChiave ?? ''}`).includes(norm(filtro.trim()))) : og);
  const denF = $derived(filtro.trim() ? dentro.filter((d) => norm(`${d.numero} ${d.scritta ?? ''}`).includes(norm(filtro.trim()))) : dentro);

  onMount(() => { if (subito) setTimeout(() => campo?.focus(), 250); });

  async function aggiungi(e: SubmitEvent) {
    e.preventDefault();
    if (tipo === 'scatola') {
      // una scatola dentro questa: si completa nel suo modulo (numero, forma…), con la scritta già messa
      apriSopra({ k: 'scatola', dentroScatolaId: id, scritta: nuovo.trim() || undefined });
      nuovo = ''; tipo = 'oggetto';
      return;
    }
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

    <!-- la scatola in sé: foto, misure e note, in fondo e chiuse -->
    <details class="det" bind:open={dettagli}>
      <summary>
        {#if s.fotoId}<span class="mini"><Foto id={s.fotoId} alt="Foto della scatola" /></span>{/if}
        <span class="det-t">Foto, misure e note<small>{misure}{s.note ? ' · ' + s.note.split('\n')[0] : ''}</small></span>
        <Icona n="giu" s={18} />
      </summary>
      <div class="det-corpo">
        {#if s.fotoId}<div class="foto-grande"><Foto id={s.fotoId} alt="Foto della scatola" /></div>{/if}
        <dl>
          <dt>Misure</dt><dd>{misure}</dd>
          {#if s.materiale}<dt>Materiale</dt><dd>{s.materiale}</dd>{/if}
          {#if s.categoria}<dt>Categoria</dt><dd>{s.categoria}</dd>{/if}
          {#if s.note}<dt>Note</dt><dd class="note">{s.note}</dd>{/if}
        </dl>
        <div class="det-azioni">
          <button class="btn" onclick={() => apriSopra({ k: 'scatola', id })}>Modifica</button>
          <button class="btn" onclick={() => tagliaPer('scatola', id, magId)}>Sposta</button>
        </div>
      </div>
    </details>

    <!-- aggiungere: sempre a portata di pollice. Di solito sono oggetti; una scatola dentro è rara -->
    <form class="aggiungi" onsubmit={aggiungi}>
      <div class="tipo" role="radiogroup" aria-label="Cosa aggiungi">
        <button type="button" role="radio" aria-checked={tipo === 'oggetto'} class:on={tipo === 'oggetto'} onclick={() => { tipo = 'oggetto'; campo?.focus(); }}>Oggetti</button>
        <button type="button" role="radio" aria-checked={tipo === 'scatola'} class:on={tipo === 'scatola'} onclick={() => { tipo = 'scatola'; campo?.focus(); }}>Un'altra scatola</button>
      </div>
      <div class="riga-agg">
        <div class="campo-agg">
          <input bind:this={campo} bind:value={nuovo} placeholder={tipo === 'oggetto' ? 'Aggiungi: es. metro, viti x 20' : 'Cosa c\'è scritto sopra? (facoltativo)'} aria-label={tipo === 'oggetto' ? 'Nuovo oggetto' : 'Scritta della nuova scatola'} enterkeyhint="done" />
          {#if tipo === 'oggetto'}<button type="button" class="foto" onclick={() => apriSopra({ k: 'oggetto', scatolaId: id })} aria-label="Aggiungi con foto e dettagli" title="Con foto e dettagli"><Icona n="foto" s={18} /></button>{/if}
        </div>
        <button type="submit" class="piu" disabled={tipo === 'oggetto' && !nuovo.trim()} aria-label="Aggiungi"><Icona n="piu" s={22} /></button>
      </div>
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
  .det { background: var(--card); border-radius: 16px; overflow: hidden; }
  .det summary { list-style: none; display: flex; align-items: center; gap: 10px; padding: 12px 14px; cursor: pointer; color: var(--ink2); }
  .det summary::-webkit-details-marker { display: none; }
  .det[open] summary :global(svg) { transform: rotate(180deg); }
  .det-t { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; color: var(--ink); display: flex; flex-direction: column; }
  .det-t small { font-size: 13px; font-weight: 400; color: var(--ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .det-corpo { padding: 0 14px 14px; display: flex; flex-direction: column; gap: 12px; }
  .foto-grande { border-radius: 12px; overflow: hidden; max-height: 220px; }
  .foto-grande :global(img) { width: 100%; height: 100%; max-height: 220px; object-fit: cover; display: block; }
  dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; font-size: 15px; }
  dt { color: var(--ink2); }
  dd { margin: 0; }
  dd.note { white-space: pre-line; }
  .det-azioni { display: flex; gap: 8px; }
  .det-azioni .btn { flex: 1; }
  .tipo { display: inline-flex; align-self: flex-start; background: var(--fill); border-radius: 10px; padding: 2px; margin-bottom: 8px; }
  .tipo button { border: 0; background: none; color: var(--ink2); font: inherit; font-size: 13px; font-weight: 600; padding: 6px 12px; border-radius: 8px; }
  .tipo button.on { background: var(--card); color: var(--ink); box-shadow: 0 1px 3px #0000001f; }
  .riga-agg { display: flex; gap: 8px; }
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
  .aggiungi { position: sticky; bottom: 0; display: flex; flex-direction: column; padding: 10px 0 calc(6px + env(safe-area-inset-bottom)); background: var(--bg); }
  .campo-agg { flex: 1; min-width: 0; position: relative; display: flex; }
  .campo-agg input { flex: 1; min-width: 0; font-size: 17px; padding: 13px 46px 13px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
  .campo-agg input:focus { outline: 0; border-color: var(--accent); }
  .campo-agg .foto { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 36px; height: 36px; border: 0; border-radius: 10px; background: none; color: var(--ink3, var(--ink2)); display: grid; place-items: center; }
  .piu { flex: none; width: 50px; border-radius: 14px; border: 0; background: var(--accent); display: grid; place-items: center; color: var(--accent-ink); }
  .piu:disabled { background: var(--fill); color: var(--ink3); }
</style>
