<script lang="ts">
  // Elementi che non contengono niente ma servono a riconoscere il posto:
  // pilastri, muri interni, caldaia, auto, botti…
  import Pianta from '../components/Pianta.svelte';
  import Vista3D from '../components/Vista3DPigra.svelte';
  import { arredo, uid, salvaArredo, eliminaArredo, posizioneLibera } from '../lib/store.svelte';
  import { TIPI_ARREDO, improntaArredo } from '../lib/geometria';
  import { chiudi, avvisa, chiedi, nav } from '../lib/nav.svelte';
  import type { Arredo, TipoArredo } from '../lib/types';
  let { id, magazzinoId, daMondo = false }: { id?: string; magazzinoId?: string; daMondo?: boolean } = $props();
  const es = arredo(id);
  const magId = es?.magazzinoId ?? magazzinoId!;

  let tipo = $state<TipoArredo>(es?.tipo ?? 'pilastro');
  let nome = $state(es?.nome ?? '');
  let larghezza = $state(es?.larghezza ?? TIPI_ARREDO.pilastro.l);
  let profondita = $state(es?.profondita ?? TIPI_ARREDO.pilastro.p);
  let altezza = $state(es?.altezza ?? TIPI_ARREDO.pilastro.h);
  let z = $state(es?.z ?? 0);
  let rotazione = $state<0 | 90 | 180 | 270>(es?.rotazione ?? 0);
  let rotX = $state<0 | 90 | 180 | 270>(es?.rotX ?? 0);
  let rotZ = $state<0 | 90 | 180 | 270>(es?.rotZ ?? 0);
  const piu90 = (r: number) => ((r + 90) % 360) as 0 | 90 | 180 | 270;
  let colore = $state(es?.colore ?? TIPI_ARREDO.pilastro.colore);
  let note = $state(es?.note ?? '');
  let x = $state<number | undefined>(es?.x);
  let y = $state<number | undefined>(es?.y);
  let vista = $state<'pianta' | '3d'>('pianta');
  let errore = $state('');
  const idA = es?.id ?? uid();
  const TIPI = Object.keys(TIPI_ARREDO) as TipoArredo[];

  function scegli(t: TipoArredo) {
    tipo = t;
    const d = TIPI_ARREDO[t];
    larghezza = d.l; profondita = d.p; altezza = d.h; z = d.z ?? 0; colore = d.colore;
  }

  const anteprima = $derived.by((): Arredo => {
    const a: Arredo = {
      id: idA, magazzinoId: magId, tipo, nome: nome.trim() || undefined, larghezza: Number(larghezza) || 10, profondita: Number(profondita) || 10,
      altezza: Number(altezza) || 10, z: Number(z) || 0, rotazione, rotX: rotX || undefined, rotZ: rotZ || undefined, colore, note: note.trim() || undefined, x: x ?? 0, y: y ?? 0, creato: es?.creato ?? Date.now(),
    };
    if (x == null || y == null) Object.assign(a, posizioneLibera(magId, { id: idA, ...improntaArredo({ ...a, rotazione }) }));
    return a;
  });

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    try { await salvaArredo(anteprima); chiudi(); if (daMondo) nav.selezione3d = { id: anteprima.id }; avvisa(es ? 'Salvato' : `Aggiunto: ${nome.trim() || TIPI_ARREDO[tipo].nome}`); }
    catch (err) { errore = (err as Error).message; }
  }
  async function elimina() {
    if (!es || !(await chiedi(`Togliere "${es.nome || TIPI_ARREDO[es.tipo].nome}" dal magazzino?`, 'Togli'))) return;
    await eliminaArredo(es.id); chiudi(); avvisa('Elemento tolto');
  }
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{es ? 'Modifica elemento' : 'Nuovo elemento'}</h2>
  <p style="margin:-6px 0 12px;color:var(--ink2);font-size:15px">Cose che non contengono niente ma aiutano a riconoscere il posto.</p>
  {#if errore}<div class="errore">{errore}</div>{/if}

  <div class="campo"><span>Che cos'è</span>
    <div class="scelte scorri">{#each TIPI as t}<button type="button" class:on={tipo === t} onclick={() => scegli(t)}>{TIPI_ARREDO[t].nome}</button>{/each}</div>
  </div>
  <label class="campo"><span>Nome (facoltativo)</span><input bind:value={nome} placeholder={TIPI_ARREDO[tipo].nome} /></label>
  <div class="riga-campi">
    <label class="campo"><span>Largh. cm</span><input type="number" inputmode="numeric" bind:value={larghezza} /></label>
    <label class="campo"><span>Prof. cm</span><input type="number" inputmode="numeric" bind:value={profondita} /></label>
    <label class="campo"><span>Alt. cm</span><input type="number" inputmode="numeric" bind:value={altezza} /></label>
  </div>
  <div class="riga-campi">
    <label class="campo"><span>Da terra cm</span><input type="number" inputmode="numeric" bind:value={z} /></label>
    <label class="campo" style="flex:0 0 96px"><span>Colore</span><input type="color" bind:value={colore} style="height:50px;padding:4px" /></label>
  </div>

  <div class="campo">
    <span>Dove si trova (trascinalo)</span>
    <div class="scelte">
      <button type="button" class:on={vista === 'pianta'} onclick={() => (vista = 'pianta')}>Pianta</button>
      <button type="button" class:on={vista === '3d'} onclick={() => (vista = '3d')}>Controlla in 3D</button>
    </div>
    <div class="scelte" style="margin-top:6px">
      <button type="button" onclick={() => (rotazione = piu90(rotazione))}>↻ Gira</button>
      <button type="button" class:on={rotX !== 0} onclick={() => (rotX = piu90(rotX))}>⤵ Ribalta</button>
      <button type="button" class:on={rotZ !== 0} onclick={() => (rotZ = piu90(rotZ))}>⟲ Sul fianco</button>
      {#if rotX || rotZ}<button type="button" onclick={() => { rotX = 0; rotZ = 0; }}>Dritto</button>{/if}
    </div>
    <div class="card" style="padding:6px">
      {#if vista === '3d'}<Vista3D magazzinoId={magId} anteprimaArredo={anteprima} altezza="38vh" />
      {:else}<Pianta magazzinoId={magId} anteprimaArredo={anteprima} onspostaArredo={(_: string, nx: number, ny: number) => { x = nx; y = ny; }} altezzaMax="36vh" />{/if}
    </div>
  </div>
  <label class="campo"><span>Note</span><textarea bind:value={note}></textarea></label>
  <div class="azioni">
    <button type="submit" class="btn primario">Salva</button>
    <button type="button" class="btn" onclick={chiudi}>Annulla</button>
  </div>
  {#if es}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Togli elemento</button>{/if}
</form>
