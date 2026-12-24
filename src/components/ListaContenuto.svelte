<script lang="ts">
  // Cosa c'è dentro (una scatola, un cassetto, un pannello): l'elenco e il campo per aggiungere sono gli stessi ovunque.
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import Contatore from './Contatore.svelte';
  import { S, scatoleDentro, scatoleIn, oggettiIn, salvaOggetto } from '../lib/store.svelte';
  import { apriSopra } from '../lib/nav.svelte';
  let { scatolaId, vanoId }: { scatolaId?: string; vanoId?: string } = $props();
  const og = $derived((S.rev, oggettiIn(scatolaId ? { scatolaId } : { vanoId })));
  const sc = $derived((S.rev, scatolaId ? scatoleDentro(scatolaId) : scatoleIn(vanoId!)));
  let filtro = $state('');
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const f = $derived(norm(filtro.trim()));
  const ogF = $derived(f ? og.filter((o) => norm(`${o.nome} ${o.note ?? ''} ${o.paroleChiave ?? ''}`).includes(f)) : og);
  const scF = $derived(f ? sc.filter((d) => norm(`${d.numero} ${d.scritta ?? ''}`).includes(f)) : sc);
</script>

{#if og.length + sc.length > 6}
  <label class="filtro"><Icona n="cerca" s={16} /><input type="search" bind:value={filtro} placeholder="Cerca qui dentro" aria-label="Cerca qui dentro" onkeydown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} /></label>
{/if}
{#if og.length + sc.length}
  <ul class="lista">
    {#each ogF as o (o.id)}
      <li>
        <button type="button" class="apri" onclick={() => apriSopra({ k: 'oggetto', id: o.id })}>
          {#if o.fotoId}<span class="mini"><Foto id={o.fotoId} alt={o.nome} /></span>{/if}
          <span class="nome">{o.nome}{#if o.note}<small>{o.note.split('\n')[0]}</small>{/if}</span>
        </button>
        <Contatore piccolo nome="Quantità di {o.nome}" min={1} valore={o.quantita ?? 1} onset={(q) => salvaOggetto({ ...o, quantita: q > 1 ? q : undefined })} />
      </li>
    {/each}
    {#each scF as s (s.id)}
      {@const den = oggettiIn({ scatolaId: s.id })}
      <li>
        <button type="button" class="apri" onclick={() => apriSopra({ k: 'scatola', id: s.id })}>
          <span class="sc">{s.numero}</span>
          <span class="nome">{s.scritta || `Scatola ${s.numero}`}<small>{den.length ? den.map((o) => o.nome).join(', ') : 'vuota'}</small></span>
          <Icona n="avanti" s={18} />
        </button>
      </li>
    {/each}
    {#if !ogF.length && !scF.length}<li class="niente">Niente con "{filtro}"</li>{/if}
  </ul>
{:else}
  <p class="vuota">Non c'è ancora niente. Scrivi qui sotto cosa contiene, una cosa alla volta.</p>
{/if}

<style>
  .filtro { display: flex; align-items: center; gap: 8px; padding: 0 12px; border-radius: 12px; background: var(--fill); color: var(--ink2); }
  .filtro input { flex: 1; min-width: 0; border: 0; background: transparent; font-size: 16px; padding: 10px 0; color: var(--ink); outline: 0; }
  .lista { list-style: none; margin: 0; padding: 0; background: var(--card); border-radius: 16px; overflow: hidden; box-shadow: var(--shadow); }
  li { display: flex; align-items: center; padding-right: 10px; }
  li + li { border-top: 1px solid var(--line); }
  .apri { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; border: 0; background: none; text-align: left; padding: 10px 6px 10px 14px; min-height: 54px; color: var(--ink); }
  .nome { flex: 1; min-width: 0; font-size: 17px; font-weight: 600; overflow-wrap: anywhere; display: flex; flex-direction: column; }
  .nome small { font-size: 13px; font-weight: 400; color: var(--ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini { flex: none; width: 34px; height: 34px; border-radius: 8px; overflow: hidden; }
  .mini :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .sc { flex: none; min-width: 30px; height: 28px; padding: 0 4px; border-radius: 8px; background: var(--accent); color: var(--accent-ink); display: grid; place-items: center; font-weight: 850; font-size: 14px; }
  .niente, .vuota { color: var(--ink2); font-size: 15px; }
  .niente { padding: 14px; }
  .vuota { margin: 8px 6px; text-align: center; }
</style>
