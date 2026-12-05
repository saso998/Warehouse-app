<script lang="ts">
  import Icona from './Icona.svelte';
  import Foto from './Foto.svelte';
  import { S } from '../lib/store.svelte';
  import { vai } from '../lib/nav.svelte';
  import type { Scatola } from '../lib/types';
  let { s, sotto = '' }: { s: Scatola; sotto?: string } = $props();
  const n = $derived(S.oggetti.filter((o) => o.scatolaId === s.id).length + S.scatole.filter((x) => x.dentroScatolaId === s.id).length);
</script>

<button class="riga" onclick={() => vai({ k: 'scatola', id: s.id })}>
  {#if s.fotoId}<Foto id={s.fotoId} />{:else}<span class="ico-tondo accento"><Icona n="scatola" /></span>{/if}
  <span class="testo">
    <div class="t1">Scatola {s.numero}{s.scritta ? ` · ${s.scritta}` : ''}</div>
    <div class="t2">{sotto || (n === 1 ? '1 elemento' : n ? `${n} elementi` : 'vuota')}{s.categoria ? ` · ${s.categoria}` : ''}</div>
  </span>
  <span class="chev"><Icona n="avanti" s={20} /></span>
</button>
