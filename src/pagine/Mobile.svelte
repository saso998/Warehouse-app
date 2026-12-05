<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import RigaScatola from '../components/RigaScatola.svelte';
  import RigaOggetto from '../components/RigaOggetto.svelte';
  import Fronte from '../components/Fronte.svelte';
  import Pianta from '../components/Pianta.svelte';
  import { S, mob, mag, vaniDi, scatoleIn, oggettiIn, nomeMobile } from '../lib/store.svelte';
  import { vai, apri } from '../lib/nav.svelte';
  let { id }: { id: string } = $props();
  const m = $derived(mob(id));
  const vani = $derived((S.rev, vaniDi(id)));
  let dietro = $state(false);
</script>

{#if m}
  <Barra titolo={nomeMobile(m)} sotto={[mag(m.magazzinoId)?.nome, m.nome].filter(Boolean).join(' · ')}>
    {#snippet azioni()}
      {#if !S.modalitaSemplice}
        <button class="icona-btn" onclick={() => apri({ k: 'mobile', id })} aria-label="Modifica mobile"><Icona n="modifica" /></button>
      {/if}
    {/snippet}
  </Barra>

  <div class="contenuto">
    <div class="card" style="padding:12px 12px 8px">
      <Fronte mobile={m} raggiX={dietro} onvano={(vid) => vai({ k: 'vano', id: vid })} onscatola={(sid) => vai({ k: 'scatola', id: sid })} />
      <div style="display:flex;align-items:center;gap:10px;padding:8px 4px 0">
        <span style="flex:1;color:var(--ink2);font-size:14px">Tocca un {m.tipo === 'cassettiera' ? 'cassetto' : 'ripiano'} per sistemarlo, o una scatola per aprirla.</span>
        <button class="btn piccolo {dietro ? 'scuro' : ''}" onclick={() => (dietro = !dietro)}>{dietro ? 'Davanti' : 'Vedi dietro'}</button>
      </div>
    </div>
    {#each vani as v (v.id)}
      {@const sc = scatoleIn(v.id)}
      {@const og = oggettiIn({ vanoId: v.id })}
      <div class="card">
        <button class="riga" style="min-height:52px" onclick={() => vai({ k: 'vano', id: v.id })}>
          <span class="ico-tondo"><Icona n={v.tipo === 'cassetto' ? 'cassetto' : 'ripiano'} /></span>
          <span class="testo"><div class="t1" style="font-size:18px">{v.nome}</div>
            <div class="t2">{sc.length || og.length ? [sc.length ? `${sc.length} ${sc.length === 1 ? 'scatola' : 'scatole'}` : '', og.length ? `${og.length} ${og.length === 1 ? 'oggetto' : 'oggetti'}` : ''].filter(Boolean).join(' · ') : 'vuoto'}</div></span>
          <span class="chev"><Icona n="avanti" s={20} /></span>
        </button>
        {#each sc as s (s.id)}<RigaScatola {s} />{/each}
        {#each og as o (o.id)}<RigaOggetto {o} />{/each}
      </div>
    {/each}
    <div class="card">
      <h2>Dove si trova nel magazzino</h2>
      <Pianta magazzinoId={m.magazzinoId} evidMobile={m.id} altezzaMax="30vh" />
      <div style="height:10px"></div>
    </div>
  </div>
{:else}
  <Barra titolo="Mobile eliminato" />
{/if}
