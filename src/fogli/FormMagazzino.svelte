<script lang="ts">
  import Pianta from '../components/Pianta.svelte';
  import type { Lato, Magazzino } from '../lib/types';
  import { mag, uid, salvaMagazzino, eliminaMagazzino, S, DIM_MAGAZZINO } from '../lib/store.svelte';
  import { chiudi, chiudiETorna, avvisa, chiudiEVai, chiedi } from '../lib/nav.svelte';
  let { id }: { id?: string } = $props();
  const esistente = mag(id);
  let nome = $state(esistente?.nome ?? `Magazzino ${S.magazzini.length + 1}`);
  let note = $state(esistente?.note ?? '');
  let errore = $state('');
  const idMag = esistente?.id ?? uid();
  // misure in metri nel modulo, in cm nei dati
  let larghezzaM = $state((esistente?.larghezza ?? DIM_MAGAZZINO.larghezza) / 100);
  let profonditaM = $state((esistente?.profondita ?? DIM_MAGAZZINO.profondita) / 100);
  let lato = $state<Lato>(esistente?.ingresso?.lato ?? 'sotto');
  let posIngresso = $state(Math.round((esistente?.ingresso?.pos ?? 0.5) * 100));
  const cm = (m: number) => Math.round(Math.min(10000, Math.max(100, (Number(m) || 1) * 100)));
  const anteprima = $derived<Magazzino>({
    id: idMag, nome, creato: 0, larghezza: cm(larghezzaM), profondita: cm(profonditaM), ingresso: { lato, pos: posIngresso / 100 },
  });
  const LATI: { k: Lato; t: string }[] = [{ k: 'sotto', t: 'In basso' }, { k: 'sopra', t: 'In alto' }, { k: 'sinistra', t: 'A sinistra' }, { k: 'destra', t: 'A destra' }];

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    if (!nome.trim()) { errore = 'Serve un nome.'; return; }
    try {
      const nuovoId = idMag;
      await salvaMagazzino({ ...anteprima, nome: nome.trim(), note: note.trim() || undefined, creato: esistente?.creato ?? Date.now() });
      if (esistente) chiudi(); else chiudiEVai({ k: 'magazzino', id: nuovoId });
    } catch (err) { errore = (err as Error).message; }
  }
  async function elimina() {
    if (!esistente || !(await chiedi(`Eliminare ${esistente.nome}?`, 'Elimina'))) return;
    try { await eliminaMagazzino(esistente.id); chiudiETorna(); avvisa('Magazzino eliminato'); }
    catch (err) { errore = (err as Error).message; }
  }
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{esistente ? 'Modifica magazzino' : 'Nuovo magazzino'}</h2>
  {#if errore}<div class="errore">{errore}</div>{/if}
  <label class="campo"><span>Nome</span><input bind:value={nome} placeholder="es. Garage, Capannone" /></label>
  <div class="riga-campi">
    <label class="campo"><span>Larghezza (m)</span><input type="number" inputmode="decimal" step="0.5" min="1" bind:value={larghezzaM} /></label>
    <label class="campo"><span>Profondità (m)</span><input type="number" inputmode="decimal" step="0.5" min="1" bind:value={profonditaM} /></label>
  </div>
  <div class="campo"><span>Dove si entra</span>
    <div class="scelte">{#each LATI as l}<button type="button" class:on={lato === l.k} onclick={() => (lato = l.k)}>{l.t}</button>{/each}</div>
    <input type="range" min="5" max="95" bind:value={posIngresso} aria-label="Posizione dell'ingresso lungo il muro" style="width:100%;accent-color:var(--accent)" />
  </div>
  <div class="card" style="padding:6px;margin-bottom:14px"><Pianta magazzinoId={idMag} magazzino={anteprima} altezzaMax="30vh" /></div>
  <label class="campo"><span>Note (facoltative)</span><textarea bind:value={note} placeholder="es. indirizzo, dove sono le chiavi"></textarea></label>
  <div class="azioni">
    <button type="submit" class="btn primario">Salva</button>
    <button type="button" class="btn" onclick={chiudi}>Annulla</button>
  </div>
  {#if esistente}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina magazzino</button>{/if}
</form>
