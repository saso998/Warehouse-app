<script lang="ts">
  import Icona from '../components/Icona.svelte';
  import Percorso from '../components/Percorso.svelte';
  import {
    S, ogg, scat, mag, mob, vano, mobiliDi, vaniDi, scatoleIn, scatoleDentro, nomeMobile, nomeScatola,
    percorsoOggetto, percorsoScatola, contieneScatola, spostaOggetto, spostaScatola,
  } from '../lib/store.svelte';
  import { chiudi, avvisa } from '../lib/nav.svelte';
  import type { Scatola } from '../lib/types';
  let { cosa, id }: { cosa: 'oggetto' | 'scatola'; id: string } = $props();

  const titolo = cosa === 'oggetto' ? `Sposta "${ogg(id)?.nome}"` : `Sposta scatola ${scat(id)?.numero}`;
  const ora = cosa === 'oggetto' ? percorsoOggetto(ogg(id)!) : percorsoScatola(scat(id)!);

  // Si parte dal magazzino attuale, per gli spostamenti "vicini"
  const vanoAttuale = cosa === 'oggetto' ? (ogg(id)?.vanoId ?? scat(ogg(id)?.scatolaId)?.vanoId) : scat(id)?.vanoId;
  let magazzinoId = $state<string | undefined>(mob(vano(vanoAttuale)?.mobileId)?.magazzinoId);
  let mobileId = $state<string | undefined>();
  let vanoId = $state<string | undefined>();
  let numero = $state('');
  let errore = $state('');

  // Una scatola non può finire dentro sé stessa o dentro una sua scatola interna
  const ammessa = (s: Scatola) => cosa === 'oggetto' || !contieneScatola(id, s.id);
  const scatoleVano = $derived(vanoId ? scatoleIn(vanoId).filter(ammessa) : []);
  const perNumero = $derived(numero ? S.scatole.find((s) => s.numero === Number(numero)) : undefined);

  async function metti(dest: { vanoId?: string; scatolaId?: string }) {
    errore = '';
    try {
      if (cosa === 'oggetto') await spostaOggetto(id, dest);
      else await spostaScatola(id, { vanoId: dest.vanoId, dentroScatolaId: dest.scatolaId });
      chiudi();
      avvisa('Spostato');
    } catch (err) { errore = (err as Error).message; }
  }
  const tappe = $derived([mag(magazzinoId)?.nome, mob(mobileId) && nomeMobile(mob(mobileId)!), vano(vanoId)?.nome].filter(Boolean) as string[]);
  function su() { if (vanoId) vanoId = undefined; else if (mobileId) mobileId = undefined; else magazzinoId = undefined; }
</script>

<h2 class="titolo">{titolo}</h2>
{#if errore}<div class="errore">{errore}</div>{/if}
<div style="margin:-4px 0 12px"><span style="color:var(--ink2);font-size:14px">Ora in:</span> <Percorso parti={ora} /></div>

<label class="campo"><span>Veloce: dentro la scatola numero…</span>
  <input type="number" inputmode="numeric" bind:value={numero} placeholder="es. 47" />
</label>
{#if perNumero}
  {#if ammessa(perNumero) && perNumero.id !== id}
    <button class="btn primario largo" style="margin:-4px 0 14px" onclick={() => metti({ scatolaId: perNumero.id })}>
      Metti in {nomeScatola(perNumero)}
    </button>
  {:else}
    <div class="errore">Non si può mettere una scatola dentro sé stessa.</div>
  {/if}
{:else if numero}
  <p style="margin:-6px 0 14px;color:var(--ink2)">Nessuna scatola con il numero {numero}.</p>
{/if}

<div class="card">
  <div class="sezione-titolo" style="display:flex;align-items:center;gap:8px">
    {#if magazzinoId}<button class="icona-btn" style="width:36px;height:36px;margin:-8px 0 -8px -10px" onclick={su} aria-label="Su"><Icona n="indietro" s={22} /></button>{/if}
    <span>{tappe.length ? tappe.join(' › ') : 'Scegli il magazzino'}</span>
  </div>

  {#if !magazzinoId}
    {#each S.magazzini as g (g.id)}
      <button class="riga" onclick={() => (magazzinoId = g.id)}><span class="ico-tondo accento"><Icona n="magazzino" /></span><span class="testo"><div class="t1">{g.nome}</div></span><span class="chev"><Icona n="avanti" s={20} /></span></button>
    {/each}
  {:else if !mobileId}
    {#each mobiliDi(magazzinoId) as m (m.id)}
      <button class="riga" onclick={() => { mobileId = m.id; const vs = vaniDi(m.id); if (vs.length === 1) vanoId = vs[0].id; }}>
        <span class="ico-tondo"><Icona n={m.tipo} /></span><span class="testo"><div class="t1">{nomeMobile(m)}</div>{#if m.nome}<div class="t2">{m.nome}</div>{/if}</span><span class="chev"><Icona n="avanti" s={20} /></span>
      </button>
    {:else}<div class="vuoto">Nessun mobile in questo magazzino.</div>{/each}
  {:else if !vanoId}
    {#each vaniDi(mobileId) as v (v.id)}
      <button class="riga" onclick={() => (vanoId = v.id)}><span class="ico-tondo"><Icona n={v.tipo === 'cassetto' ? 'cassetto' : 'ripiano'} /></span><span class="testo"><div class="t1">{v.nome}</div></span><span class="chev"><Icona n="avanti" s={20} /></span></button>
    {/each}
  {:else}
    <div style="padding:6px 16px 12px">
      <button class="btn primario largo" onclick={() => metti({ vanoId })}><Icona n="check" /> Metti qui, nel {vano(vanoId)?.nome}</button>
    </div>
    {#if scatoleVano.filter((s) => s.id !== id).length}
      <div class="sezione-titolo">Oppure dentro una scatola</div>
      {#each scatoleVano.filter((s) => s.id !== id) as s (s.id)}
        <button class="riga" onclick={() => metti({ scatolaId: s.id })}><span class="ico-tondo accento"><Icona n="scatola" /></span><span class="testo"><div class="t1">{nomeScatola(s)}</div>{#if scatoleDentro(s.id).length}<div class="t2">contiene altre scatole</div>{/if}</span></button>
      {/each}
    {/if}
  {/if}
</div>

<button class="btn largo" style="margin-top:12px" onclick={chiudi}>Annulla</button>
