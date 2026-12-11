<script lang="ts">
  // Cosa c'è dentro una scatola: grande, chiaro, modificabile al volo.
  // Niente "dove si trova": quello si vede nel 3D.
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { S, scat, scatoleDentro, oggettiIn, salvaOggetto, uid, magazzinoDi, DIM_SCATOLA } from '../lib/store.svelte';
  import { apriSopra, chiudi, chiudiEVai, vai, avvisa } from '../lib/nav.svelte';

  let { id, foglio = false, inMondo = false }: { id: string; foglio?: boolean; inMondo?: boolean } = $props();
  const s = $derived((S.rev, scat(id)));
  const og = $derived((S.rev, oggettiIn({ scatolaId: id })));
  const dentro = $derived((S.rev, scatoleDentro(id)));
  const magId = $derived((S.rev, magazzinoDi(id)));
  const totale = $derived(og.length + dentro.length);
  let nuovo = $state('');

  async function aggiungi(e: SubmitEvent) {
    e.preventDefault();
    const nome = nuovo.trim();
    if (!nome) return;
    // "viti x 20" o "3 lampadine" → quantità
    let n: number | undefined, testo = nome;
    const a = testo.match(/^(\d+)\s+(.+)$/), b = testo.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
    if (a) { n = +a[1]; testo = a[2]; } else if (b) { testo = b[1]; n = +b[2]; }
    await salvaOggetto({ id: uid(), nome: testo, quantita: n, scatolaId: id, aggiornato: Date.now() });
    nuovo = '';
    avvisa(`Aggiunto "${testo}"`);
  }
  function vedi3d() {
    if (!magId) return;
    const v = { k: 'magazzino' as const, id: magId, focus: id };
    if (foglio) chiudiEVai(v); else vai(v);
  }
</script>

{#if s}
  <div class="cont">
    <div class="testa">
      <div class="numero" aria-label="Scatola numero {s.numero}">{s.numero}</div>
      <div class="titoli">
        <div class="t1">{s.scritta || `Scatola ${s.numero}`}</div>
        <div class="t2">{totale === 0 ? 'Vuota' : totale === 1 ? '1 cosa dentro' : `${totale} cose dentro`}</div>
      </div>
      <button class="tondo" onclick={() => apriSopra({ k: 'scatola', id })} aria-label="Modifica scatola"><Icona n="modifica" s={20} /></button>
      {#if foglio}<button class="tondo" onclick={chiudi} aria-label="Chiudi"><Icona n="x" s={20} /></button>{/if}
    </div>


    <form class="aggiungi" onsubmit={aggiungi}>
      <input bind:value={nuovo} placeholder="Aggiungi cosa c'è dentro…" aria-label="Nuovo oggetto" enterkeyhint="done" />
      <button type="submit" disabled={!nuovo.trim()} aria-label="Aggiungi"><Icona n="piu" s={22} /></button>
    </form>

    {#if totale}
      <ul class="lista">
        {#each og as o (o.id)}
          <li>
            <button onclick={() => apriSopra({ k: 'oggetto', id: o.id })}>
              {#if o.fotoId}<span class="mini"><Foto id={o.fotoId} alt={o.nome} /></span>{:else}<span class="pallino"></span>{/if}
              <span class="nome">{o.nome}</span>
              {#if o.quantita}<span class="qta">× {o.quantita}</span>{/if}
              {#if o.prestito}<span class="prest">da {o.prestito.a}</span>{/if}
            </button>
          </li>
        {/each}
        {#each dentro as d (d.id)}
          <li>
            <button onclick={() => apriSopra({ k: 'contenuto', id: d.id, inMondo })}>
              <span class="sc">{d.numero}</span>
              <span class="nome">{d.scritta || `Scatola ${d.numero}`}</span>
              <span class="qta">{oggettiIn({ scatolaId: d.id }).length} cose</span>
              <Icona n="avanti" s={18} />
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="vuota">Non c'è ancora niente. Scrivi qui sopra cosa contiene, una cosa alla volta.</p>
    {/if}

    <!-- i dettagli ci sono, ma non in primo piano -->
    <details class="extra dettagli">
      <summary>Dettagli · foto, misure, note</summary>
      {#if s.fotoId}<div class="foto"><Foto id={s.fotoId} grande alt="Foto della scatola {s.numero}" /></div>{/if}
      <dl class="info">
        <dt>Misure</dt><dd>{s.larghezza || DIM_SCATOLA.l} × {s.profondita || DIM_SCATOLA.p} × {s.altezza || DIM_SCATOLA.h} cm</dd>
        <dt>Tipo</dt><dd>{s.forma ?? 'scatola'}{s.materiale ? ` · ${s.materiale}` : ''}</dd>
        {#if s.categoria}<dt>Categoria</dt><dd>{s.categoria}</dd>{/if}
      </dl>
      {#if s.note}<p class="note">{s.note}</p>{/if}
      <button class="btn largo" onclick={() => apriSopra({ k: 'scatola', id })}><Icona n="modifica" s={18} /> Modifica i dettagli</button>
    </details>

    <div class="piede">
      <button class="btn" onclick={() => apriSopra({ k: 'scatola', dentroScatolaId: id })}><Icona n="scatola" s={20} /> Scatola dentro</button>
      <button class="btn" onclick={() => apriSopra({ k: 'sposta', cosa: 'scatola', id })}><Icona n="sposta" s={20} /> Sposta</button>
      {#if !inMondo && magId}<button class="btn primario" onclick={vedi3d}><Icona n="cubo" s={20} /> Vedi nel 3D</button>{/if}
    </div>
  </div>
{:else}
  <div class="cont"><p class="vuota">Questa scatola non c'è più.</p>{#if foglio}<button class="btn largo" onclick={chiudi}>Chiudi</button>{/if}</div>
{/if}

<style>
  .dettagli { margin: 0; background: var(--card); border-radius: 20px; box-shadow: var(--shadow); padding: 4px 16px 14px; }
  .dettagli summary { color: var(--ink2); font-weight: 600; font-size: 15px; padding: 10px 0; }
  .dettagli .info { padding: 4px 0 12px; }
  .dettagli .foto { margin-bottom: 8px; }
  .cont { display: flex; flex-direction: column; gap: 14px; }
  .testa { display: flex; align-items: center; gap: 12px; }
  .numero { flex: none; min-width: 64px; height: 64px; padding: 0 10px; border-radius: 16px; background: var(--accent); color: var(--accent-ink);
    display: grid; place-items: center; font-size: 30px; font-weight: 900; box-shadow: inset 0 -4px 0 #0000001a; }
  .titoli { flex: 1; min-width: 0; }
  .t1 { font-size: 22px; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
  .t2 { font-size: 15px; color: var(--ink2); margin-top: 2px; }
  .tondo { flex: none; width: 42px; height: 42px; border-radius: 50%; border: 0; background: var(--fill); color: var(--ink); display: grid; place-items: center; color: var(--ink); }
  .foto :global(img) { width: 100%; max-height: 32vh; object-fit: cover; border-radius: 14px; display: block; }
  .aggiungi { display: flex; gap: 8px; }
  .aggiungi input { flex: 1; min-width: 0; font-size: 18px; padding: 14px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
  .aggiungi input:focus { outline: 0; border-color: var(--accent); }
  .aggiungi button { flex: none; width: 56px; border-radius: 14px; border: 0; background: var(--accent); display: grid; place-items: center; color: var(--accent-ink); }
  .aggiungi button:disabled { background: var(--fill); color: var(--ink3); }
  .lista { list-style: none; margin: 0; padding: 0; background: var(--card); border-radius: 20px; box-shadow: var(--shadow); overflow: hidden; }
  .lista li + li { border-top: 1px solid var(--line); }
  .lista button { width: 100%; display: flex; align-items: center; gap: 12px; border: 0; background: none; text-align: left; padding: 14px 16px; min-height: 58px; color: var(--ink); }
  .nome { flex: 1; min-width: 0; font-size: 19px; font-weight: 650; overflow-wrap: anywhere; }
  .pallino { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
  .mini { flex: none; width: 44px; height: 44px; border-radius: 10px; overflow: hidden; }
  .mini :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .qta { flex: none; font-size: 16px; font-weight: 800; color: var(--ink2); background: var(--fill); border-radius: 10px; padding: 4px 10px; }
  .prest { flex: none; font-size: 13px; font-weight: 700; color: var(--accent-text); background: var(--accent-soft); border-radius: 10px; padding: 4px 8px; }
  .sc { flex: none; min-width: 34px; height: 30px; border-radius: 8px; background: var(--accent-soft); border: 2px solid var(--accent); display: grid; place-items: center; font-weight: 900; font-size: 15px; }
  .vuota { margin: 6px 0; color: var(--ink2); font-size: 16px; text-align: center; }
  .note { margin: 0; font-size: 15px; color: var(--ink2); background: #f8f6f2; border-radius: 12px; padding: 10px 12px; white-space: pre-line; }
  .piede { display: flex; gap: 8px; flex-wrap: wrap; }
  .piede .btn { flex: 1; }
</style>
