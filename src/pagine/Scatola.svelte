<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import Foto from '../components/Foto.svelte';
  import DoveGrafico from '../components/DoveGrafico.svelte';
  import RigaScatola from '../components/RigaScatola.svelte';
  import RigaOggetto from '../components/RigaOggetto.svelte';
  import { S, scat, scatoleDentro, oggettiIn } from '../lib/store.svelte';
  import { apri } from '../lib/nav.svelte';
  let { id }: { id: string } = $props();
  const s = $derived(scat(id));
  const og = $derived((S.rev, oggettiIn({ scatolaId: id })));
  const dentro = $derived((S.rev, scatoleDentro(id)));
  const dim = $derived(s && [s.larghezza, s.profondita, s.altezza].every(Boolean) ? `${s.larghezza} × ${s.profondita} × ${s.altezza} cm` : '');
</script>

{#if s}
  <Barra titolo={`Scatola ${s.numero}`} sotto={s.scritta ?? ''}>
    {#snippet azioni()}
      <button class="icona-btn" onclick={() => apri({ k: 'scatola', id })} aria-label="Modifica scatola"><Icona n="modifica" /></button>
    {/snippet}
  </Barra>

  <div class="contenuto">
    <div class="card">
      {#if s.fotoId}<Foto id={s.fotoId} grande alt={`Contenuto della scatola ${s.numero}`} />{/if}
      <h2>Si trova in</h2>
      <DoveGrafico vanoId={s.vanoId} scatolaId={s.id} />
    </div>

    <div class="card">
      <h2>Contenuto</h2>
      {#each og as o (o.id)}<RigaOggetto {o} />{/each}
      {#each dentro as d (d.id)}<RigaScatola s={d} />{/each}
      {#if !og.length && !dentro.length}<div class="vuoto">La scatola è vuota.</div>{/if}
    </div>

    <div class="azioni">
      <button class="btn primario" onclick={() => apri({ k: 'oggetto', scatolaId: id })}><Icona n="piu" /> Aggiungi oggetto</button>
      <button class="btn" onclick={() => apri({ k: 'sposta', cosa: 'scatola', id })}><Icona n="sposta" /> Sposta scatola</button>
    </div>

    <div class="card">
      <h2>Dettagli</h2>
      <dl class="info">
        <dt>Tipo</dt><dd>{s.forma}, {s.materiale}</dd>
        {#if dim}<dt>Misure</dt><dd>{dim}</dd>{/if}
        {#if s.categoria}<dt>Categoria</dt><dd>{s.categoria}</dd>{/if}
        {#if s.note}<dt>Note</dt><dd style="font-weight:400">{s.note}</dd>{/if}
      </dl>
      <div style="padding:0 16px 14px"><button class="btn piccolo" onclick={() => apri({ k: 'scatola', dentroScatolaId: id })}><Icona n="piu" s={20} /> Scatola dentro questa</button></div>
    </div>

  </div>
{:else}
  <Barra titolo="Scatola eliminata" />
{/if}
