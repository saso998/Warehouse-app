<script lang="ts">
  // − numero + : uguale ovunque (quantità, colonne, ripiani, altezze). Il numero si può anche scrivere.
  let { valore, min = 0, max = 9999, nome, onset, piccolo = false, unita = '' }: { valore: number; min?: number; max?: number; nome: string; onset: (v: number) => void; piccolo?: boolean; unita?: string } = $props();
  const metti = (v: number) => onset(Math.min(max, Math.max(min, v)));
</script>

<span class="contatore" class:piccolo role="group" aria-label={nome}>
  <button type="button" onclick={() => metti(valore - 1)} disabled={valore <= min} aria-label="Meno {nome}">−</button>
  <input type="number" inputmode="numeric" {min} value={valore} aria-label={nome} onchange={(e) => { const el = e.target as HTMLInputElement; metti(Math.round(Number(el.value) || min)); el.value = String(valore); }} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />{#if unita}<small>{unita}</small>{/if}
  <button type="button" onclick={() => metti(valore + 1)} disabled={valore >= max} aria-label="Più {nome}">+</button>
</span>

<style>
  .contatore { flex: none; display: inline-flex; align-items: center; background: var(--fill); border-radius: 999px; }
  button { width: 42px; height: 42px; border: 0; background: none; color: var(--ink); font-size: 22px; line-height: 1; }
  button:disabled { opacity: .3; }
  input { width: 44px; border: 0; background: none; color: var(--ink); text-align: center; font-size: 17px; font-weight: 700; padding: 0; outline: 0; appearance: textfield; -moz-appearance: textfield; }
  input::-webkit-inner-spin-button, input::-webkit-outer-spin-button { appearance: none; margin: 0; }
  small { color: var(--ink2); font-size: 12px; margin-right: 2px; }
  .piccolo button { width: 34px; height: 34px; font-size: 19px; }
  .piccolo input { width: 32px; font-size: 15px; }
</style>
