<script lang="ts">
  import { onDestroy } from 'svelte';
  import FotoInput from '../components/FotoInput.svelte';
  import Percorso from '../components/Percorso.svelte';
  import Fronte from '../components/Fronte.svelte';
  import {
    S, scat, mob, vano, uid, salvaScatolaEFigli, eliminaScatola, primoNumeroLibero, percorsoVano, percorsoScatola, eliminaFoto,
  } from '../lib/store.svelte';
  import { chiudi, chiudiETorna, chiudiEVai, avvisa, chiedi, nav } from '../lib/nav.svelte';
  import type { FormaScatola, MaterialeScatola, Scatola } from '../lib/types';
  let { id, vanoId, dentroScatolaId, posizione, daMondo = false }: { id?: string; vanoId?: string; dentroScatolaId?: string; posizione?: { x: number; profondita: number }; daMondo?: boolean } = $props();
  const es = scat(id);
  const genitore = scat(es?.dentroScatolaId ?? dentroScatolaId);

  let numero = $state<number>(es?.numero ?? primoNumeroLibero());
  let scritta = $state(es?.scritta ?? '');
  let forma = $state<FormaScatola>(es?.forma ?? 'scatola');
  let materiale = $state<MaterialeScatola>(es?.materiale ?? 'cartone');
  let colore = $state(es?.colore ?? '#c09564');
  let larghezza = $state<number | undefined>(es?.larghezza);
  let profondita = $state<number | undefined>(es?.profondita);
  let altezza = $state<number | undefined>(es?.altezza);
  let categoria = $state(es?.categoria ?? '');
  let note = $state(es?.note ?? '');
  let fotoId = $state<string | undefined>(es?.fotoId);
  let errore = $state('');
  const fotoIniziale = es?.fotoId;
  let salvato = false;

  const idScatola = es?.id ?? uid();
  const vanoDest = es ? es.vanoId : genitore ? genitore.vanoId : vanoId;
  const mobileDest = mob(vano(vanoDest)?.mobileId);
  // scatola più esterna (se la nuova va dentro un'altra scatola)
  const esterna = (() => { let x = genitore, g = 0; while (x?.dentroScatolaId && g++ < 20) x = scat(x.dentroScatolaId); return x; })();
  const anteprima = $derived<Scatola | undefined>(
    genitore || es?.dentroScatolaId ? undefined : {
      id: idScatola, numero: Number(numero) || 0, scritta: scritta || undefined, vanoId: vanoDest, forma, materiale, colore,
      larghezza: larghezza || undefined, profondita: profondita || undefined, altezza: altezza || undefined,
      posizione: es?.posizione ?? posizione, aggiornato: 0,
    },
  );
  const dove = es ? percorsoScatola(es) : genitore ? [...percorsoScatola(genitore), `Scatola ${genitore.numero}`] : percorsoVano(vanoId);
  const FORME: FormaScatola[] = ['scatola', 'cassetta', 'cilindro', 'sacco', 'valigetta'];
  const MATERIALI: MaterialeScatola[] = ['cartone', 'plastica', 'plastica trasparente', 'legno', 'metallo'];
  const categorie = $derived([...new Set(S.scatole.map((s) => s.categoria).filter(Boolean))] as string[]);

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    try {
      const nuovoId = idScatola;
      await salvaScatolaEFigli({
        id: nuovoId, numero: Number(numero), scritta: scritta.trim() || undefined,
        vanoId: es ? es.vanoId : genitore ? genitore.vanoId : vanoId,
        dentroScatolaId: es ? es.dentroScatolaId : genitore?.id,
        forma, materiale, colore, larghezza, profondita, altezza,
        categoria: categoria.trim() || undefined, note: note.trim() || undefined, fotoId,
        posizione: es?.posizione ?? posizione, aggiornato: Date.now(),
      });
      salvato = true;
      if (fotoIniziale && fotoIniziale !== fotoId) await eliminaFoto(fotoIniziale);
      if (es || daMondo) { chiudi(); if (daMondo) nav.selezione3d = { id: nuovoId }; } else chiudiEVai({ k: 'scatola', id: nuovoId });
    } catch (err) { errore = (err as Error).message; }
  }
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare la scatola ${es.numero}?`, 'Elimina'))) return;
    try { await eliminaScatola(es.id); salvato = true; chiudiETorna(); avvisa('Scatola eliminata'); }
    catch (err) { errore = (err as Error).message; }
  }
  // Foto scattata ma non salvata: la eliminiamo
  onDestroy(() => { if (!salvato && fotoId && fotoId !== fotoIniziale) eliminaFoto(fotoId); });
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{es ? `Modifica scatola ${es.numero}` : 'Nuova scatola'}</h2>
  {#if errore}<div class="errore">{errore}</div>{/if}
  <div style="margin:-4px 0 10px"><Percorso parti={dove} /></div>
  {#if mobileDest}
    <div class="card" style="padding:10px;margin-bottom:14px">
      <Fronte mobile={mobileDest} evidVano={vanoDest} {anteprima} evidScatola={esterna?.id ?? es?.id} altezzaMax="30vh" />
    </div>
  {/if}

  <div class="riga-campi">
    <label class="campo" style="flex:0 0 110px"><span>Numero</span><input type="number" inputmode="numeric" min="1" bind:value={numero} /></label>
    <label class="campo"><span>Scritta sopra</span><input bind:value={scritta} placeholder="es. Natale, Cavi" /></label>
  </div>

  <FotoInput bind:fotoId />

  <div class="campo"><span>Forma</span>
    <div class="scelte">{#each FORME as f}<button type="button" class:on={forma === f} onclick={() => (forma = f)}>{f}</button>{/each}</div>
  </div>
  <div class="campo"><span>Materiale</span>
    <div class="scelte">{#each MATERIALI as m}<button type="button" class:on={materiale === m} onclick={() => (materiale = m)}>{m}</button>{/each}</div>
  </div>

  <details class="extra">
    <summary>Misure, colore, categoria, note</summary>
    <div class="riga-campi">
      <label class="campo"><span>Largh. cm</span><input type="number" inputmode="numeric" bind:value={larghezza} /></label>
      <label class="campo"><span>Prof. cm</span><input type="number" inputmode="numeric" bind:value={profondita} /></label>
      <label class="campo"><span>Alt. cm</span><input type="number" inputmode="numeric" bind:value={altezza} /></label>
    </div>
    <div class="riga-campi">
      <label class="campo"><span>Categoria</span><input bind:value={categoria} list="categorie" placeholder="es. Elettrico" /></label>
      <label class="campo" style="flex:0 0 96px"><span>Colore</span><input type="color" bind:value={colore} style="height:50px;padding:4px" /></label>
    </div>
    <datalist id="categorie">{#each categorie as c}<option value={c}></option>{/each}</datalist>
    <label class="campo"><span>Note</span><textarea bind:value={note}></textarea></label>
  </details>

  <div class="azioni">
    <button type="submit" class="btn primario">Salva</button>
    <button type="button" class="btn" onclick={chiudi}>Annulla</button>
  </div>
  {#if es}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina scatola</button>{/if}
</form>
