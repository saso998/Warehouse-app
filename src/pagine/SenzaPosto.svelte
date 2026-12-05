<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import RigaScatola from '../components/RigaScatola.svelte';
  import RigaOggetto from '../components/RigaOggetto.svelte';
  import { S, senzaPosto } from '../lib/store.svelte';
  const sp = $derived((S.rev, senzaPosto()));
</script>

<Barra titolo="Senza posto" sotto="Elementi rimasti senza posizione: aprili e usa Sposta" />
<div class="contenuto">
  <div class="card">
    {#each sp.scatole as s (s.id)}<RigaScatola {s} />{/each}
    {#each sp.oggetti as o (o.id)}<RigaOggetto {o} />{/each}
    {#if !sp.scatole.length && !sp.oggetti.length}<div class="vuoto">Tutto è al suo posto.</div>{/if}
  </div>
</div>
