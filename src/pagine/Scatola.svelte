<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Contenuto from '../components/Contenuto.svelte';
  import { scat } from '../lib/store.svelte';
  let { id }: { id: string } = $props();
  const s = $derived(scat(id));
</script>

<Barra titolo={s ? `Scatola ${s.numero}` : 'Scatola eliminata'} />
<div class="contenuto">
  <Contenuto {id} />
</div>
