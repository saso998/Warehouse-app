<script lang="ts">
  // Percorso cliccabile: Magazzino › Mobile › Vano › Scatola…
  import { scat, vano, mob, mag, nomeMobile } from '../lib/store.svelte';
  import { vai, type Vista } from '../lib/nav.svelte';
  let { vanoId, scatolaId }: { vanoId?: string; scatolaId?: string } = $props();

  const tappe = $derived.by(() => {
    const out: { t: string; v: Vista }[] = [];
    const catena: string[] = [];
    let s = scat(scatolaId), guard = 0;
    while (s && guard++ < 20) { catena.unshift(s.id); s = scat(s.dentroScatolaId); }
    const primo = scat(catena[0]);
    const vId = primo ? primo.vanoId : vanoId;
    const v = vano(vId), m = mob(v?.mobileId), g = mag(m?.magazzinoId);
    if (g) out.push({ t: g.nome, v: { k: 'magazzino', id: g.id } });
    if (m) out.push({ t: nomeMobile(m), v: { k: 'mobile', id: m.id } });
    if (v) out.push({ t: v.nome, v: { k: 'vano', id: v.id } });
    for (const id of catena) out.push({ t: `Scatola ${scat(id)!.numero}`, v: { k: 'scatola', id } });
    return out;
  });
</script>

{#if tappe.length}
  <div class="chips">
    {#each tappe as p, i}
      {#if i > 0}<span style="align-self:center;color:var(--ink2)">›</span>{/if}
      <button class="chip" onclick={() => vai(p.v)}>{p.t}</button>
    {/each}
  </div>
{:else}
  <div class="chips"><span class="chip" style="color:var(--danger)">Senza posto</span></div>
{/if}
