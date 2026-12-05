<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import Foto from '../components/Foto.svelte';
  import DoveGrafico from '../components/DoveGrafico.svelte';
  import { ogg, salvaOggetto } from '../lib/store.svelte';
  import { apri, avvisa } from '../lib/nav.svelte';
  let { id }: { id: string } = $props();
  const o = $derived(ogg(id));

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

    <div class="card">
      {#if o.fotoId}<Foto id={o.fotoId} grande alt={o.nome} />{/if}
      <h2>Si trova in</h2>
      <DoveGrafico vanoId={o.vanoId} scatolaId={o.scatolaId} />
    </div>

    <div class="azioni">
      <button class="btn primario" onclick={() => apri({ k: 'sposta', cosa: 'oggetto', id })}><Icona n="sposta" /> Sposta</button>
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
