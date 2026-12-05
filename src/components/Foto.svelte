<script lang="ts">
  import { leggiFoto } from '../lib/store.svelte';
  let { id, grande = false, alt = '' }: { id?: string; grande?: boolean; alt?: string } = $props();
  let src = $state<string | undefined>();
  $effect(() => {
    const cur = id;
    src = undefined;
    if (cur) leggiFoto(cur).then((d) => { if (cur === id) src = d; });
  });
</script>

{#if src}
  <img {src} {alt} class={grande ? 'foto-grande' : 'miniatura'} loading="lazy" />
{/if}
