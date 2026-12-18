<script lang="ts">
  // Cosa c'è in un cassetto (o appeso a un pannello): qui non si dispone niente nel 3D, basta l'elenco.
  // Le scatole mostrano anche cosa contengono.
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { S, vano, mob, scatoleIn, oggettiIn, salvaOggetto, uid, nomeMobile } from '../lib/store.svelte';
  import { apriSopra, chiudi, avvisa } from '../lib/nav.svelte';
  import { leggiQuantita } from '../lib/testo';

  let { vanoId }: { vanoId: string } = $props();
  const v = $derived((S.rev, vano(vanoId)));
  const m = $derived(mob(v?.mobileId));
  const sc = $derived((S.rev, scatoleIn(vanoId)));
  const og = $derived((S.rev, oggettiIn({ vanoId })));
  let nuovo = $state('');

  async function aggiungi(e: SubmitEvent) {
    e.preventDefault();
    if (!nuovo.trim()) return;
    const { nome, quantita } = leggiQuantita(nuovo);
    await salvaOggetto({ id: uid(), nome, quantita, vanoId, aggiornato: Date.now() });
    nuovo = '';
    avvisa(`Aggiunto "${nome}"`);
  }
</script>

{#if v}
  <div class="cont">
    <div class="testa">
      <span class="ico"><Icona n={v.tipo === 'cassetto' ? 'cassetto' : 'scaffale'} s={26} /></span>
      <div class="titoli">
        <div class="t1">{v.tipo === 'cassetto' ? 'Cassetto' : 'Pannello'}</div>
        <div class="t2">{m ? nomeMobile(m) : ''} · {sc.length + og.length === 0 ? 'vuoto' : `${sc.length + og.length} ${sc.length + og.length === 1 ? 'cosa' : 'cose'}`}</div>
      </div>
      <button class="tondo" onclick={chiudi} aria-label="Chiudi"><Icona n="x" s={20} /></button>
    </div>

    <form class="aggiungi" onsubmit={aggiungi}>
      <input bind:value={nuovo} placeholder="Aggiungi cosa c'è…" aria-label="Nuovo oggetto" enterkeyhint="done" />
      <button type="submit" disabled={!nuovo.trim()} aria-label="Aggiungi"><Icona n="piu" s={22} /></button>
    </form>

    {#if sc.length || og.length}
      <ul class="lista">
        {#each og as o (o.id)}
          <li>
            <button onclick={() => apriSopra({ k: 'oggetto', id: o.id })}>
              {#if o.fotoId}<span class="mini"><Foto id={o.fotoId} alt={o.nome} /></span>{:else}<span class="pallino"></span>{/if}
              <span class="nome">{o.nome}</span>
              {#if o.quantita}<span class="qta">× {o.quantita}</span>{/if}
            </button>
          </li>
        {/each}
        {#each sc as s (s.id)}
          {@const den = oggettiIn({ scatolaId: s.id })}
          <li>
            <button onclick={() => apriSopra({ k: 'contenuto', id: s.id, inMondo: true })}>
              <span class="sc">{s.numero}</span>
              <span class="nome">{s.scritta || `Scatola ${s.numero}`}
                <small>{den.length ? den.map((o) => o.nome).join(', ') : 'vuota'}</small></span>
              <Icona n="avanti" s={18} />
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="vuota">Non c'è ancora niente. Scrivi qui sopra cosa contiene.</p>
    {/if}
    <button class="btn largo" onclick={() => apriSopra({ k: 'scatola', vanoId })}><Icona n="scatola" s={20} /> Aggiungi una scatola</button>
  </div>
{/if}

<style>
  .cont { display: flex; flex-direction: column; gap: 14px; }
  .testa { display: flex; align-items: center; gap: 12px; }
  .ico { flex: none; width: 56px; height: 56px; border-radius: 16px; background: var(--accent-soft); color: var(--accent-text); display: grid; place-items: center; }
  .titoli { flex: 1; min-width: 0; }
  .t1 { font-size: 22px; font-weight: 800; }
  .t2 { font-size: 15px; color: var(--ink2); margin-top: 2px; }
  .tondo { flex: none; width: 42px; height: 42px; border-radius: 50%; border: 0; background: var(--fill); color: var(--ink); display: grid; place-items: center; }
  .aggiungi { display: flex; gap: 8px; }
  .aggiungi input { flex: 1; min-width: 0; font-size: 18px; padding: 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); color: var(--ink); }
  .aggiungi input:focus { outline: 0; border-color: var(--accent); }
  .aggiungi button { flex: none; width: 56px; border-radius: 14px; border: 0; background: var(--accent); display: grid; place-items: center; color: var(--accent-ink); }
  .aggiungi button:disabled { background: var(--fill); color: var(--ink3); }
  .lista { list-style: none; margin: 0; padding: 0; background: var(--card); border-radius: 20px; box-shadow: var(--shadow); overflow: hidden; }
  .lista li + li { border-top: 1px solid var(--line); }
  .lista button { width: 100%; display: flex; align-items: center; gap: 12px; border: 0; background: none; text-align: left; padding: 14px 16px; min-height: 58px; color: var(--ink); }
  .nome { flex: 1; min-width: 0; font-size: 19px; font-weight: 650; overflow-wrap: anywhere; display: flex; flex-direction: column; }
  .nome small { font-size: 14px; font-weight: 500; color: var(--ink2); }
  .pallino { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
  .mini { flex: none; width: 44px; height: 44px; border-radius: 10px; overflow: hidden; }
  .mini :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .qta { flex: none; font-size: 16px; font-weight: 800; color: var(--ink2); background: var(--fill); border-radius: 10px; padding: 4px 10px; }
  .sc { flex: none; min-width: 34px; height: 30px; border-radius: 8px; background: var(--accent-soft); border: 2px solid var(--accent); display: grid; place-items: center; font-weight: 900; font-size: 15px; }
  .vuota { margin: 6px 0; color: var(--ink2); font-size: 16px; text-align: center; }
</style>
