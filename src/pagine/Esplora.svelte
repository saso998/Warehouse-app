<script lang="ts">
  import Icona from '../components/Icona.svelte';
  import { S, mobiliDi, senzaPosto } from '../lib/store.svelte';
  import { vai, apri } from '../lib/nav.svelte';

  function conteggi(id: string) {
    const mobili = mobiliDi(id);
    const mIds = new Set(mobili.map((m) => m.id));
    const vIds = new Set(S.vani.filter((v) => mIds.has(v.mobileId)).map((v) => v.id));
    const scatole = S.scatole.filter((s) => s.vanoId && vIds.has(s.vanoId));
    const sIds = new Set(scatole.map((s) => s.id));
    const oggetti = S.oggetti.filter((o) => (o.scatolaId ? sIds.has(o.scatolaId) : o.vanoId && vIds.has(o.vanoId)));
    return `${mobili.length} mobili · ${scatole.length} scatole · ${oggetti.length} oggetti`;
  }
  const sp = $derived(senzaPosto());
</script>

<header class="barra">
  <div class="titoli"><h1>Magazzini</h1></div>
  {#if !S.modalitaSemplice}
    <button class="icona-btn" onclick={() => apri({ k: 'magazzino' })} aria-label="Nuovo magazzino"><Icona n="piu" s={28} /></button>
  {/if}
</header>

<div class="contenuto">
  <div class="card">
    {#each S.magazzini as g (g.id)}
      <button class="riga" onclick={() => vai({ k: 'magazzino', id: g.id })}>
        <span class="ico-tondo accento"><Icona n="magazzino" /></span>
        <span class="testo"><div class="t1">{g.nome}</div><div class="t2">{conteggi(g.id)}</div></span>
        <span class="chev"><Icona n="avanti" s={20} /></span>
      </button>
    {:else}
      <div class="vuoto">Nessun magazzino. Tocca + in alto per crearne uno.</div>
    {/each}
  </div>

  {#if sp.scatole.length || sp.oggetti.length}
    <div class="card">
      <button class="riga" onclick={() => vai({ k: 'senzaPosto' })}>
        <span class="ico-tondo"><Icona n="avviso" /></span>
        <span class="testo"><div class="t1">Senza posto</div><div class="t2">{sp.scatole.length} scatole · {sp.oggetti.length} oggetti da sistemare</div></span>
        <span class="chev"><Icona n="avanti" s={20} /></span>
      </button>
    </div>
  {/if}

  {#if !S.modalitaSemplice}
    <button class="btn largo" onclick={() => apri({ k: 'magazzino' })}><Icona n="piu" /> Nuovo magazzino</button>
  {/if}
</div>
