<script lang="ts">
  import Barra from '../components/Barra.svelte';
  import Icona from '../components/Icona.svelte';
  import RigaScatola from '../components/RigaScatola.svelte';
  import RigaOggetto from '../components/RigaOggetto.svelte';
  import Fronte from '../components/Fronte.svelte';
  import VistaAlto from '../components/VistaAlto.svelte';
  import { S, vano, mob, percorsoVano, scatoleIn, oggettiIn, filaDi } from '../lib/store.svelte';
  import { apri, vai } from '../lib/nav.svelte';
  let { id }: { id: string } = $props();
  const v = $derived(vano(id));
  const sc = $derived((S.rev, scatoleIn(id)));
  const og = $derived((S.rev, oggettiIn({ vanoId: id })));
  // Nei cassetti e sui pannelli di solito si mettono oggetti, sui ripiani scatole
  const oggettiPrima = $derived(v && (v.tipo === 'cassetto' || v.tipo === 'pannello'));
  const fila = $derived((S.rev, filaDi(id)));
  let dietro = $state(false);
  let sistema = $state(false);
</script>

{#if v}
  <Barra titolo={v.nome} sotto={percorsoVano(id).slice(0, 2).join(' › ')} />
  <div class="contenuto">
    {#if mob(v.mobileId)}
      <div class="card" style="padding:12px 12px 8px">
        <Fronte mobile={mob(v.mobileId)!} evidVano={id} raggiX={dietro} onvano={(vid) => vid !== id && vai({ k: 'vano', id: vid })} onscatola={(sid) => vai({ k: 'scatola', id: sid })} altezzaMax="34vh" />
        <div class="scelte" style="margin-top:8px">
          <button class:on={dietro} onclick={() => (dietro = !dietro)}>{dietro ? '✓ ' : ''}Vedi anche dietro</button>
        </div>
      </div>
    {/if}

    {#if fila && v.tipo !== 'pannello' && v.tipo !== 'cassetto'}
      <div class="card" style="padding:0 12px 12px">
        <h2 style="padding-left:4px">Visto dall'alto</h2>
        <VistaAlto vanoId={id} modifica={sistema} onscatola={(sid) => vai({ k: 'scatola', id: sid })} onoggetto={(oid) => vai({ k: 'oggetto', id: oid })} />
        <div style="display:flex;align-items:center;gap:10px;margin-top:8px">
          <span style="flex:1;color:var(--ink2);font-size:14px">
            {#if sistema}Trascina scatole e oggetti dove sono davvero. Lasciane una sopra un'altra per impilarle.
            {:else}Il davanti è in basso.{fila.segmenti.length > 1 ? ' Il ripiano continua nelle colonne accanto.' : ''}{/if}
          </span>
          <button class="btn piccolo {sistema ? 'scuro' : 'primario'}" onclick={() => (sistema = !sistema)}>{sistema ? 'Fatto' : 'Sistema'}</button>
        </div>
      </div>
    {/if}

    <div class="card">
      <h2>Contenuto</h2>
      {#each sc as s (s.id)}
        {#if v.tipo === 'cassetto'}
          <!-- nei cassetti basta l'elenco: ogni scatola con quello che contiene -->
          {@const den = oggettiIn({ scatolaId: s.id })}
          <RigaScatola {s} sotto={den.length ? den.slice(0, 5).map((o) => o.nome).join(', ') + (den.length > 5 ? ` e altri ${den.length - 5}` : '') : 'vuota'} />
        {:else}
          <RigaScatola {s} sotto={s.posizione?.sopraId ? 'impilata' : (s.posizione?.profondita ?? 0) >= 10 ? 'in fila dietro' : ''} />
        {/if}
      {/each}
      {#each og as o (o.id)}<RigaOggetto {o} />{/each}
      {#if !sc.length && !og.length}<div class="vuoto">Vuoto.</div>{/if}
    </div>
    <div class="azioni">
      {#if oggettiPrima}
        <button class="btn primario" onclick={() => apri({ k: 'oggetto', vanoId: id })}><Icona n="piu" /> Oggetto</button>
        <button class="btn" onclick={() => apri({ k: 'scatola', vanoId: id })}><Icona n="piu" /> Scatola</button>
      {:else}
        <button class="btn primario" onclick={() => apri({ k: 'scatola', vanoId: id })}><Icona n="piu" /> Scatola</button>
        <button class="btn" onclick={() => apri({ k: 'oggetto', vanoId: id })}><Icona n="piu" /> Oggetto sciolto</button>
      {/if}
    </div>
  </div>
{:else}
  <Barra titolo="Vano eliminato" />
{/if}
