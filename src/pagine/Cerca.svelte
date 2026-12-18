<script lang="ts">
  // Cerca: si scrive (o si dice) cosa si cerca e con un tocco lo si vede nel 3D, dove si trova.
  import Icona from '../components/Icona.svelte';
  import Foto from '../components/Foto.svelte';
  import { S, magazzinoDi } from '../lib/store.svelte';
  import { caricaEsempi } from '../lib/esempi';
  import { cerca, type Risultato } from '../lib/ricerca';
  import { nav, vai, scheda, apri } from '../lib/nav.svelte';

  const risultati = $derived((S.rev, cerca(nav.q)));
  const prestiti = $derived(S.oggetti.filter((o) => o.prestito));
  const backupVecchio = $derived(import.meta.env.MODE !== 'anteprima' && S.scatole.length + S.oggetti.length > 0 && Date.now() - S.ultimoBackup > 7 * 864e5);

  // Ricerca vocale (Chrome su Android la supporta)
  const SR = (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition;
  let ascolto = $state(false);
  function ascolta() {
    if (!SR || ascolto) return;
    const r = new SR();
    r.lang = 'it-IT'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e: any) => {
      nav.q = String(e.results[0][0].transcript)
        .replace(/[?!.]+$/g, '')
        .replace(/^(dov['’]?è|dove sono|dove si trova(no)?|dove ho messo|cerca|trova)\s+/i, '')
        .replace(/^(il|lo|la|i|gli|le|l['’]|un|una|uno|dei|delle|degli)\s*/i, '')
        .trim();
    };
    r.onend = () => (ascolto = false);
    r.onerror = () => (ascolto = false);
    ascolto = true;
    r.start();
  }

  // un risultato porta dritto al 3D, già inquadrato; se non ha un posto si apre la sua scheda
  function apriRisultato(r: Risultato) {
    if (r.tipo === 'magazzino') { vai({ k: 'magazzino', id: r.id }); return; }
    const magId = magazzinoDi(r.id);
    if (magId) vai({ k: 'magazzino', id: magId, focus: r.id });
    else if (r.tipo === 'oggetto') apri({ k: 'oggetto', id: r.id });
    else if (r.tipo === 'scatola') apri({ k: 'contenuto', id: r.id });
  }
  const icone = { oggetto: 'oggetto', scatola: 'scatola', mobile: 'scaffale', magazzino: 'magazzino' } as const;
</script>

<header class="grande">
  <div class="sopratitolo">{S.scatole.length} scatole · {S.oggetti.length} oggetti</div>
  <h1>Cosa stai cercando?</h1>
</header>

<div class="contenuto">
  <div class="cerca">
    <Icona n="cerca" />
    <input type="search" placeholder="Scrivi cosa cerchi…" bind:value={nav.q} enterkeyhint="search" autocomplete="off" aria-label="Cerca" />
    {#if nav.q}
      <button class="icona-btn" onclick={() => (nav.q = '')} aria-label="Cancella"><Icona n="x" /></button>
    {/if}
    {#if SR}
      <button class="mic" class:attivo={ascolto} onclick={ascolta} aria-label="Cerca a voce"><Icona n="mic" /></button>
    {/if}
  </div>

  {#if nav.q.trim()}
    {#if risultati.length}
      <div class="card">
        {#each risultati as r, i (r.chiave)}
          <button class="riga" class:primo={i === 0} onclick={() => apriRisultato(r)}>
            {#if r.fotoId}<Foto id={r.fotoId} />{:else}<span class="ico-tondo" class:accento={r.tipo === 'scatola' || i === 0}><Icona n={icone[r.tipo]} /></span>{/if}
            <span class="testo">
              <div class="t1">{r.titolo}</div>
              {#if r.nota}<div class="t2" style="color:var(--accent-text)">{r.nota}</div>{/if}
              <div class="t2">{r.dove}</div>
            </span>
            <span class="vedi"><Icona n="cubo" s={18} /> Vedi</span>
          </button>
        {/each}
      </div>
    {:else}
      <div class="card"><div class="vuoto">Niente trovato per "{nav.q}". Prova con un'altra parola.</div></div>
    {/if}
  {:else if !S.magazzini.length}
    <div class="card">
      <div class="vuoto">
        <p style="margin-top:0"><b>Benvenuto!</b> Crea il primo magazzino: poi, dentro la mappa 3D, aggiungi mobili, scatole e oggetti.</p>
        <button class="btn primario largo" onclick={() => { scheda('esplora'); apri({ k: 'magazzino' }); }}>
          <Icona n="piu" /> Crea il primo magazzino
        </button>
        <button class="btn largo" style="margin-top:10px" onclick={() => caricaEsempi()}>Prova con un esempio</button>
      </div>
    </div>
  {:else}
    {#if backupVecchio}
      <div class="banner">
        <Icona n="avviso" />
        <div class="testo">
          {S.ultimoBackup ? "L'ultimo backup ha più di una settimana." : 'Non hai ancora fatto un backup.'}
          Se il telefono si rompe, i dati si perdono.
        </div>
        <button class="btn piccolo scuro" onclick={() => scheda('altro')}>Backup</button>
      </div>
    {/if}

    <!-- accesso rapido ai magazzini -->
    <div class="rapidi">
      {#each S.magazzini as g (g.id)}
        <button onclick={() => vai({ k: 'magazzino', id: g.id })}><Icona n="cubo" s={18} /> {g.nome}</button>
      {/each}
    </div>

    {#if prestiti.length}
      <div class="card">
        <h2>In prestito</h2>
        {#each prestiti as o (o.id)}
          <button class="riga" onclick={() => apri({ k: 'oggetto', id: o.id })}>
            {#if o.fotoId}<Foto id={o.fotoId} />{:else}<span class="ico-tondo"><Icona n="prestito" /></span>{/if}
            <span class="testo"><div class="t1">{o.nome}</div><div class="t2" style="color:var(--accent-text)">a {o.prestito?.a} · dal {new Date(o.prestito?.data ?? '').toLocaleDateString('it-IT')}</div></span>
            <span class="chev"><Icona n="avanti" s={20} /></span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .grande { padding: calc(28px + env(safe-area-inset-top)) 16px 10px; }
  .grande h1 { font-size: 32px; font-weight: 750; letter-spacing: -0.025em; line-height: 1.1; }
  .sopratitolo { font-size: 13px; font-weight: 600; color: var(--ink2); margin-bottom: 6px; }
  .riga.primo .t1 { font-size: 19px; }
  .vedi { flex: none; display: inline-flex; align-items: center; gap: 4px; background: var(--fill); color: var(--ink); border-radius: 12px; padding: 7px 11px; font-weight: 700; font-size: 14px; }
  .riga.primo .vedi { background: var(--accent); color: var(--accent-ink); }
  .rapidi { display: flex; flex-wrap: wrap; gap: 8px; }
  .rapidi button { display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 999px; padding: 10px 16px; background: var(--card); box-shadow: var(--shadow); color: var(--ink); font-weight: 650; font-size: 15px; }
</style>
