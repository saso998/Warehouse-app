<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import Foto from '../components/Foto.svelte';
  import { S, ogg, scat, salvaOggetto, magazzinoDi } from '../lib/store.svelte';
  import { apri, vai, avvisa } from '../lib/nav.svelte';
  let { id }: { id: string } = $props();
  const o = $derived((S.rev, ogg(id)));
  const sc = $derived(scat(o?.scatolaId));
  const magId = $derived((S.rev, magazzinoDi(id)));

  async function restituito() {
    if (!o) return;
    await salvaOggetto({ ...o, prestito: undefined });
    avvisa('Segnato come restituito');
  }
</script>

{#if o}
  <Barra titolo={o.nome} sotto={o.quantita ? `Quantità: ${o.quantita}` : ''}>
    {#snippet azioni()}
      <button class="icona-btn" onclick={() => apri({ k: 'oggetto', id })} aria-label="Modifica oggetto"><Icona n="modifica" /></button>
    {/snippet}
  </Barra>

  <div class="contenuto">
    {#if o.prestito}
      <div class="banner">
        <Icona n="prestito" />
        <div class="testo">Prestato a <b>{o.prestito.a}</b> il {new Date(o.prestito.data).toLocaleDateString('it-IT')}</div>
        <button class="btn piccolo scuro" onclick={restituito}>Restituito</button>
      </div>
    {/if}

    {#if o.fotoId}<div class="card"><Foto id={o.fotoId} grande alt={o.nome} /></div>{/if}

    {#if sc}
      <button class="card riga" onclick={() => vai({ k: 'scatola', id: sc.id })}>
        <span class="ico-tondo accento" style="font-weight:900">{sc.numero}</span>
        <span class="testo"><div class="t2">È nella scatola</div><div class="t1">{sc.scritta || `Scatola ${sc.numero}`}</div></span>
        <span class="chev"><Icona n="avanti" s={20} /></span>
      </button>
    {/if}

    <div class="azioni">
      {#if magId}<button class="btn primario" onclick={() => vai({ k: 'magazzino', id: magId, focus: id })}><Icona n="cubo" /> Vedi nel 3D</button>{/if}
      <button class="btn" onclick={() => apri({ k: 'sposta', cosa: 'oggetto', id })}><Icona n="sposta" /> Sposta</button>
      {#if !o.prestito}
        <button class="btn" onclick={() => apri({ k: 'prestito', id })}><Icona n="prestito" /> Presta</button>
      {/if}
    </div>

    {#if o.paroleChiave || o.note}
      <div class="card">
        <h2>Dettagli</h2>
        <dl class="info">
          {#if o.paroleChiave}<dt>Parole chiave</dt><dd>{o.paroleChiave}</dd>{/if}
          {#if o.note}<dt>Note</dt><dd style="font-weight:400">{o.note}</dd>{/if}
        </dl>
      </div>
    {/if}

  </div>
{:else}
  <Barra titolo="Oggetto eliminato" />
{/if}
