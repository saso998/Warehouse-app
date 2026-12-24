<script lang="ts">
  // Scheda di un cassetto o di un pannello: lì le cose non si dispongono nel 3D, basta l'elenco.
  import Scheda from './Scheda.svelte';
  import ListaContenuto from './ListaContenuto.svelte';
  import BarraAggiungi from './BarraAggiungi.svelte';
  import { S, vano, mob, scatoleIn, oggettiIn, nomeMobile } from '../lib/store.svelte';
  let { vanoId, aggiungi = false }: { vanoId: string; aggiungi?: boolean } = $props();
  const v = $derived((S.rev, vano(vanoId)));
  const m = $derived(mob(v?.mobileId));
  const n = $derived((S.rev, scatoleIn(vanoId).length + oggettiIn({ vanoId }).length));
</script>

{#if v}
  <Scheda etichetta={v.tipo === 'cassetto' ? 'Cassetto' : 'Pannello'} icona={v.tipo === 'cassetto' ? 'cassetto' : 'pannello'}
    sotto="{m ? nomeMobile(m) : ''}{v.tipo === 'cassetto' ? ' · ' + v.nome : ''} · {n === 0 ? 'vuoto' : n === 1 ? '1 cosa' : `${n} cose`}">
    <ListaContenuto {vanoId} />
    {#snippet barra()}<BarraAggiungi {vanoId} subito={aggiungi} />{/snippet}
  </Scheda>
{/if}
