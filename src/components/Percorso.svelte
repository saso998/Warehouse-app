<script lang="ts">
  let { parti }: { parti: string[] } = $props();
</script>

<div class="percorso">
  {#each parti as p, i}
    {#if i > 0}<span aria-hidden="true">›</span>{/if}
    {#if i === parti.length - 1}<b>{p}</b>{:else}<span>{p}</span>{/if}
  {/each}
</div>
