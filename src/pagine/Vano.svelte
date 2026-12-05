<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import RigaScatola from '../components/RigaScatola.svelte';
  import RigaOggetto from '../components/RigaOggetto.svelte';
  import Fronte from '../components/Fronte.svelte';
  import { S, vano, mob, percorsoVano, scatoleIn, oggettiIn } from '../lib/store.svelte';
  import { apri, vai } from '../lib/nav.svelte';
  let { id }: { id: string } = $props();
  const v = $derived(vano(id));
  const sc = $derived((S.rev, scatoleIn(id)));
  const og = $derived((S.rev, oggettiIn({ vanoId: id })));
  // Nei cassetti e sui pannelli di solito si mettono oggetti, sui ripiani scatole
  const oggettiPrima = $derived(v && (v.tipo === 'cassetto' || v.tipo === 'pannello'));
</script>

{#if v}
  <Barra titolo={v.nome} sotto={percorsoVano(id).slice(0, 2).join(' › ')} />
  <div class="contenuto">
    {#if mob(v.mobileId)}
      <div class="card" style="padding:12px">
        <Fronte mobile={mob(v.mobileId)!} evidVano={id} onvano={(vid) => vid !== id && vai({ k: 'vano', id: vid })} onscatola={(sid) => vai({ k: 'scatola', id: sid })} altezzaMax="36vh" />
      </div>
    {/if}
    <div class="card">
      <h2>Contenuto</h2>
      {#each sc as s (s.id)}<RigaScatola {s} />{/each}
      {#each og as o (o.id)}<RigaOggetto {o} />{/each}
      {#if !sc.length && !og.length}<div class="vuoto">Vuoto.</div>{/if}
    </div>
    <div class="azioni">
      {#if oggettiPrima}
        <button class="btn primario" onclick={() => apri({ k: 'oggetto', vanoId: id })}><Icona n="piu" /> Oggetto</button>
        <button class="btn" onclick={() => apri({ k: 'scatola', vanoId: id })}><Icona n="piu" /> Scatola</button>
      {:else}
        <button class="btn primario" onclick={() => apri({ k: 'scatola', vanoId: id })}><Icona n="piu" /> Scatola</button>
        <button class="btn" onclick={() => apri({ k: 'oggetto', vanoId: id })}><Icona n="piu" /> Oggetto sciolto</button>
      {/if}
    </div>
  </div>
{:else}
  <Barra titolo="Vano eliminato" />
{/if}
