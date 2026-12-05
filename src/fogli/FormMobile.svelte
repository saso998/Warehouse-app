<script lang="ts">
  import Icona from '../components/Icona.svelte';
  import Stepper from '../components/Stepper.svelte';
  import Fronte from '../components/Fronte.svelte';
  import Pianta from '../components/Pianta.svelte';
  import { mob, uid, salvaMobile, eliminaMobile, prossimoCodice, posizioneLibera, ETICHETTA_TIPO } from '../lib/store.svelte';
  import { chiudi, chiudiETorna, avvisa, chiudiEVai, chiedi } from '../lib/nav.svelte';
  import type { Mobile, TipoMobile } from '../lib/types';
  let { id, magazzinoId }: { id?: string; magazzinoId?: string } = $props();
  const es = mob(id);
  const magId = es?.magazzinoId ?? magazzinoId!;

  let tipo = $state<TipoMobile>(es?.tipo ?? 'scaffale');
  let codice = $state(es?.codice ?? prossimoCodice(magId));
  let nome = $state(es?.nome ?? '');
  let nRipiani = $state(es?.nRipiani ?? 4);
  let nCassetti = $state(es?.nCassetti ?? 5);
  let larghezza = $state<number | undefined>(es?.larghezza);
  let profondita = $state<number | undefined>(es?.profondita);
  let altezza = $state<number | undefined>(es?.altezza);
  let materiale = $state(es?.materiale ?? '');
  let colore = $state(es?.colore ?? '#8a8f98');
  let note = $state(es?.note ?? '');
  const idAnteprima = es?.id ?? uid();
  let rotazione = $state<0 | 90 | 180 | 270>(es?.rotazione ?? 0);
  let x = $state<number | undefined>(es?.x);
  let y = $state<number | undefined>(es?.y);
  let errore = $state('');

  const TIPI = Object.keys(ETICHETTA_TIPO) as TipoMobile[];

  // mobile "come sarà", per i disegni di anteprima
  const anteprima = $derived.by((): Mobile => {
    const m: Mobile = {
      id: idAnteprima, magazzinoId: magId, tipo, codice: (codice || '?').toUpperCase(), nRipiani, nCassetti,
      larghezza: larghezza || undefined, profondita: profondita || undefined, altezza: altezza || undefined,
      rotazione, x, y, creato: 0,
    };
    if (m.x == null || m.y == null) Object.assign(m, posizioneLibera(magId, m));
    return m;
  });
  const ruota = () => { rotazione = ((rotazione + 90) % 360) as 0 | 90 | 180 | 270; };
  const servonoRipiani = $derived(tipo === 'scaffale' || tipo === 'armadio');
  const servonoCassetti = $derived(tipo === 'cassettiera' || tipo === 'armadio');

  function cambiaTipo(t: TipoMobile) {
    tipo = t;
    if (!es) {
      if (t === 'armadio') { nRipiani = 3; nCassetti = 0; }
      if (t === 'scaffale') nRipiani = 4;
      if (t === 'cassettiera') nCassetti = 5;
      if (t === 'tavolo') nRipiani = 1;
    }
  }

  async function salva(e: SubmitEvent) {
    e.preventDefault();
    if (!codice.trim()) { errore = 'Serve un codice (es. A, B, C).'; return; }
    try {
      const nuovoId = idAnteprima;
      await salvaMobile({
        x: anteprima.x, y: anteprima.y, rotazione,
        id: nuovoId, magazzinoId: magId, tipo, codice: codice.trim().toUpperCase(), nome: nome.trim() || undefined,
        nRipiani: tipo === 'tavolo' ? nRipiani : servonoRipiani ? nRipiani : 0,
        nCassetti: servonoCassetti ? nCassetti : 0,
        larghezza, profondita, altezza, materiale: materiale || undefined, colore, note: note.trim() || undefined,
        creato: es?.creato ?? Date.now(),
      });
      if (es) chiudi(); else chiudiEVai({ k: 'mobile', id: nuovoId });
    } catch (err) { errore = (err as Error).message; }
  }
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare ${ETICHETTA_TIPO[es.tipo]} ${es.codice}?`, 'Elimina'))) return;
    try { await eliminaMobile(es.id); chiudiETorna(); avvisa('Mobile eliminato'); }
    catch (err) { errore = (err as Error).message; }
  }
</script>

<form onsubmit={salva}>
  <h2 class="titolo">{es ? 'Modifica mobile' : 'Nuovo mobile'}</h2>
  {#if errore}<div class="errore">{errore}</div>{/if}

  <div class="campo"><span>Tipo</span>
    <div class="scelte">
      {#each TIPI as t}
        <button type="button" class:on={tipo === t} onclick={() => cambiaTipo(t)}><Icona n={t} s={20} /> {ETICHETTA_TIPO[t]}</button>
      {/each}
    </div>
  </div>

  <div class="riga-campi">
    <label class="campo" style="flex:0 0 96px"><span>Codice</span><input bind:value={codice} maxlength="4" style="text-transform:uppercase" /></label>
    <label class="campo"><span>Descrizione (facoltativa)</span><input bind:value={nome} placeholder="es. vicino alla porta" /></label>
  </div>

  <div class="card" style="padding:10px;margin-bottom:14px">
    <Fronte mobile={anteprima} altezzaMax="30vh" />
  </div>

  {#if servonoRipiani}
    <div class="campo"><span>Numero di ripiani</span><Stepper bind:valore={nRipiani} min={tipo === 'armadio' ? 0 : 1} max={20} etichetta="Ripiani" /></div>
  {/if}
  {#if servonoCassetti}
    <div class="campo"><span>Numero di cassetti</span><Stepper bind:valore={nCassetti} min={tipo === 'armadio' ? 0 : 1} max={30} etichetta="Cassetti" /></div>
  {/if}
  {#if tipo === 'tavolo'}
    <div class="campo"><span>Ripiani</span>
      <div class="scelte">
        <button type="button" class:on={nRipiani < 2} onclick={() => (nRipiani = 1)}>Solo piano</button>
        <button type="button" class:on={nRipiani >= 2} onclick={() => (nRipiani = 2)}>Piano + ripiano sotto</button>
      </div>
    </div>
  {/if}

  <div class="campo">
    <span>Dove si trova nel magazzino (trascinalo; il bordo scuro è il davanti)</span>
    <div class="card" style="padding:6px">
      <Pianta magazzinoId={magId} anteprima={anteprima} onsposta={(_, nx, ny) => { x = nx; y = ny; }} altezzaMax="34vh" />
    </div>
    <button type="button" class="btn piccolo" style="align-self:flex-start" onclick={ruota}>↻ Ruota di 90°</button>
  </div>

  <details class="extra">
    <summary>Misure e aspetto</summary>
    <div class="riga-campi">
      <label class="campo"><span>Largh. cm</span><input type="number" inputmode="numeric" bind:value={larghezza} /></label>
      <label class="campo"><span>Prof. cm</span><input type="number" inputmode="numeric" bind:value={profondita} /></label>
      <label class="campo"><span>Alt. cm</span><input type="number" inputmode="numeric" bind:value={altezza} /></label>
    </div>
    <div class="riga-campi">
      <label class="campo"><span>Materiale</span>
        <select bind:value={materiale}>
          <option value="">—</option><option>metallo</option><option>legno</option><option>truciolato</option><option>plastica</option>
        </select>
      </label>
      <label class="campo" style="flex:0 0 96px"><span>Colore</span><input type="color" bind:value={colore} style="height:50px;padding:4px" /></label>
    </div>
    <label class="campo"><span>Note</span><textarea bind:value={note}></textarea></label>
  </details>

  <div class="azioni">
    <button type="submit" class="btn primario">Salva</button>
    <button type="button" class="btn" onclick={chiudi}>Annulla</button>
  </div>
  {#if es}<button type="button" class="btn pericolo largo" style="margin-top:8px" onclick={elimina}>Elimina mobile</button>{/if}
</form>
