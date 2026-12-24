<script lang="ts">
  // La scheda: UNA sola struttura per magazzino, mobile, scatola, oggetto e cassetto, sia per crearli sia per modificarli.
  // In alto cos'è, il nome e dove sta; poi le sezioni (sempre con gli stessi nomi e nello stesso ordine:
  // Contenuto · Tipo · Misure · Ripiani/Porte · Aspetto · Posizione · Foto e note · Ricerca); in fondo Elimina.
  // Il pulsante in basso è sempre uno: "Aggiungi" per le cose nuove, "Salva" appena si cambia qualcosa.
  import { onMount, type Snippet } from 'svelte';
  import Icona from './Icona.svelte';
  import { chiudi, chiedi, guardia } from '../lib/nav.svelte';
  let { etichetta, icona = 'oggetto', numero, tessera, nome = $bindable(), segnaposto = 'Nome', sotto = '', nuovo = false, stato = '', pronta = true,
    errore = $bindable(''), onsalva, dopo, onelimina, nomeElimina = '', barra, parti, parte = $bindable(), children }: {
    etichetta: string; icona?: string; numero?: number | string; tessera?: Snippet; nome?: string; segnaposto?: string; sotto?: string; nuovo?: boolean;
    /** tutto ciò che si può cambiare, in una stringa: serve a capire se c'è qualcosa da salvare */
    stato?: string; pronta?: boolean; errore?: string;
    onsalva?: () => Promise<void>; dopo?: () => void; onelimina?: () => Promise<void>; nomeElimina?: string; barra?: Snippet;
    /** due schede distinte nella stessa finestra: linguette sotto il nome */ parti?: readonly (readonly [string, string, string])[]; parte?: string; children: Snippet;
  } = $props();
  // svelte-ignore state_referenced_locally
  const iniziale = stato;
  let salvata = $state<string | null>(null);
  let lavora = $state(false);
  const cambiata = $derived(!!onsalva && stato !== (salvata ?? iniziale));

  async function salva(): Promise<boolean> {
    if (!onsalva) return true;
    if (lavora || !pronta) return false;
    lavora = true; errore = '';
    try { await onsalva(); salvata = stato; return true; }
    catch (e) { errore = (e as Error).message; return false; }
    finally { lavora = false; }
  }
  async function invia(e: SubmitEvent) {
    e.preventDefault();
    if (await salva()) { chiudi(); dopo?.(); }
  }
  async function elimina() {
    errore = '';
    try { await onelimina!(); } catch (e) { errore = (e as Error).message; }
  }
  onMount(() => {
    // chiudendo con qualcosa di non salvato lo si chiede, sempre allo stesso modo
    const g = {
      sporca: () => cambiata,
      salva: async () => { const ok = await salva(); if (ok && nuovo) dopo?.(); return ok; },
      chiedi: async () => {
        if (!cambiata) return true;
        if (!pronta) return chiedi('Chiudere senza aggiungere niente?', 'Chiudi', false, 'Resta qui');
        if (await chiedi(nuovo ? 'Vuoi aggiungerlo prima di chiudere?' : 'Vuoi salvare le modifiche?', nuovo ? 'Aggiungi' : 'Salva', false, nuovo ? 'Lascia perdere' : 'Non salvare')) return g.salva();
        return true;
      },
    };
    guardia.attuale = g;
    return () => { if (guardia.attuale === g) guardia.attuale = null; };
  });
  // un errore si deve vedere anche se si è in fondo alla scheda
  let boxErrore = $state<HTMLDivElement>();
  $effect(() => { if (errore) boxErrore?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
</script>

<form class="scheda" onsubmit={invia}>
  <header>
    {#if tessera}{@render tessera()}{:else}<span class="tessera" class:num={numero != null}>{#if numero != null}{numero}{:else}<Icona n={icona} s={26} />{/if}</span>{/if}
    <div class="tit">
      <div class="etichetta">{etichetta}</div>
      {#if nome !== undefined}<input class="nome" bind:value={nome} placeholder={segnaposto} aria-label="Nome" autocapitalize="sentences" />{/if}
      {#if sotto}<div class="sotto">{sotto}</div>{/if}
    </div>
    <button type="button" class="x" onclick={() => chiudi()} aria-label="Chiudi"><Icona n="x" s={20} /></button>
  </header>
  {#if parti}
    <div class="parti" role="tablist">
      {#each parti as [k, t, ic] (k)}<button type="button" role="tab" aria-selected={parte === k} class:on={parte === k} onclick={() => (parte = k)}><Icona n={ic} s={18} /> {t}</button>{/each}
    </div>
  {/if}
  {#if errore}<div class="errore" bind:this={boxErrore}>{errore}</div>{/if}
  {@render children()}
  {#if onelimina && !nuovo}
    <button type="button" class="elimina" onclick={elimina}><Icona n="elimina" s={20} /> Elimina {nomeElimina}</button>
  {/if}
  {#if barra || nuovo || cambiata}
    <footer>
      {#if barra}{@render barra()}{/if}
      {#if nuovo || cambiata}<button type="submit" class="btn primario largo" disabled={!pronta || lavora}>{nuovo ? 'Aggiungi' : 'Salva'}</button>{/if}
    </footer>
  {/if}
</form>

<style>
  .scheda { display: flex; flex-direction: column; gap: 10px; }
  header { display: flex; align-items: center; gap: 12px; margin-bottom: 2px; }
  .tessera { flex: none; min-width: 52px; height: 52px; box-sizing: border-box; padding: 0 6px; border-radius: 15px; background: var(--accent-soft); color: var(--accent-text); display: grid; place-items: center; }
  .tessera.num { background: var(--accent); color: var(--accent-ink); font-size: 24px; font-weight: 850; }
  .tit { flex: 1; min-width: 0; }
  .etichetta { font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--ink2); }
  .nome { display: block; width: 100%; border: 0; border-bottom: 1.5px solid var(--line); background: transparent; color: var(--ink); font-size: 21px; font-weight: 750; letter-spacing: -.01em; padding: 3px 0 4px; outline: 0; border-radius: 0; }
  .nome::placeholder { color: var(--ink3); font-weight: 550; }
  .nome:focus { border-color: var(--accent); }
  .sotto { font-size: 14px; color: var(--ink2); margin-top: 3px; }
  .x { flex: none; align-self: flex-start; width: 40px; height: 40px; border-radius: 50%; border: 0; background: var(--fill); display: grid; place-items: center; }
  .parti { display: flex; gap: 3px; padding: 3px; border-radius: 15px; background: var(--fill); }
  .parti button { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 6px; border: 0; border-radius: 12px; background: none; color: var(--ink2); padding: 11px 6px; font-size: 15.5px; font-weight: 650; }
  .parti button.on { background: var(--card); color: var(--ink); box-shadow: 0 1px 4px #00000024; }
  .parti button.on :global(svg) { color: var(--accent-text); }
  .errore { margin: 0; }
  .elimina { display: flex; align-items: center; justify-content: center; gap: 8px; border: 0; background: none; color: var(--danger); font-weight: 650; font-size: 16px; padding: 14px; }
  footer { position: sticky; bottom: calc(-20px - env(safe-area-inset-bottom)); z-index: 3; margin: 0 -16px; padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); background: var(--bg); display: flex; flex-direction: column; gap: 10px; box-shadow: 0 -1px 0 var(--line); }
  .btn:disabled { opacity: .45; }
</style>
