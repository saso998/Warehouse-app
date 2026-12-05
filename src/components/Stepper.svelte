<script lang="ts">
  let { valore = $bindable(1), min = 0, max = 99, etichetta = '' }: { valore?: number; min?: number; max?: number; etichetta?: string } = $props();
</script>

<div class="stepper" role="group" aria-label={etichetta}>
  <button type="button" onclick={() => (valore = Math.max(min, valore - 1))} aria-label="Meno">−</button>
  <output>{valore}</output>
  <button type="button" onclick={() => (valore = Math.min(max, valore + 1))} aria-label="Più">+</button>
</div>
