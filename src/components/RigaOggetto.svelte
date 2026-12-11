<script lang="ts">
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { vai } from '../lib/nav.svelte';
  import type { Oggetto } from '../lib/types';
  let { o, sotto = '' }: { o: Oggetto; sotto?: string } = $props();
</script>

<button class="riga" onclick={() => vai({ k: 'oggetto', id: o.id })}>
  {#if o.fotoId}<Foto id={o.fotoId} />{:else}<span class="ico-tondo"><Icona n="oggetto" /></span>{/if}
  <span class="testo">
    <div class="t1">{o.nome}{o.quantita ? ` (${o.quantita})` : ''}</div>
    {#if o.prestito}<div class="t2" style="color:var(--accent-text)">Prestato a {o.prestito.a}</div>
    {:else if sotto}<div class="t2">{sotto}</div>
    {:else if o.paroleChiave}<div class="t2">{o.paroleChiave}</div>{/if}
  </span>
  <span class="chev"><Icona n="avanti" s={20} /></span>
</button>
