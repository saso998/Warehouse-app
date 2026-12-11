<script lang="ts">
  import Icona from '../components/Icona.svelte';
  import Foto from '../components/Foto.svelte';
  import Percorso from '../components/Percorso.svelte';
  import RigaOggetto from '../components/RigaOggetto.svelte';
  import Pianta from '../components/Pianta.svelte';
  import { S, magazzinoDi } from '../lib/store.svelte';
  import { caricaEsempi } from '../lib/esempi';
  import { cerca, type Risultato } from '../lib/ricerca';
  import { nav, vai, scheda, apri } from '../lib/nav.svelte';

  const risultati = $derived((S.rev, cerca(nav.q)));
  const primo = $derived(risultati[0]);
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
    else vai({ k: r.tipo === 'oggetto' ? 'oggetto' : r.tipo === 'scatola' ? 'scatola' : 'mobile', id: r.id });
  }
  const icone = { oggetto: 'oggetto', scatola: 'scatola', mobile: 'scaffale', magazzino: 'magazzino' } as const;
</script>

<header class="grande">
  <div class="sopratitolo">{S.magazzini.length === 1 ? '1 magazzino' : `${S.magazzini.length} magazzini`} · {S.scatole.length} scatole</div>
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
    {#if primo}
      <!-- il risultato migliore: un tocco e lo vedi nel 3D -->
      <div class="card">
        <button class="riga" onclick={() => apriRisultato(primo)}>
          {#if primo.fotoId}<Foto id={primo.fotoId} />{:else}<span class="ico-tondo accento"><Icona n={icone[primo.tipo]} /></span>{/if}
          <span class="testo">
            <div class="t1" style="font-size:19px">{primo.titolo}</div>
            {#if primo.nota}<div class="t2" style="color:var(--accent-text)">{primo.nota}</div>{/if}
          </span>
          <span class="vedi"><Icona n="cubo" s={20} /> Vedi</span>
        </button>
      </div>
    {/if}

    {#if risultati.length > 1}
      <div class="card">
        <h2>Altri risultati</h2>
        {#each risultati.slice(1) as r (r.chiave)}
          <button class="riga" onclick={() => apriRisultato(r)}>
            {#if r.fotoId}<Foto id={r.fotoId} />{:else}<span class="ico-tondo" class:accento={r.tipo === 'scatola'}><Icona n={icone[r.tipo]} /></span>{/if}
            <span class="testo">
              <div class="t1">{r.titolo}</div>
              {#if r.nota}<div class="t2" style="color:var(--accent-text)">{r.nota}</div>{/if}
              {#if r.percorso.length}<Percorso parti={r.percorso} />{/if}
            </span>
          </button>
        {/each}
      </div>
    {:else if !primo}
      <div class="card"><div class="vuoto">Niente trovato per "{nav.q}". Prova con un'altra parola.</div></div>
    {/if}
  {:else if !S.magazzini.length}
    <div class="card">
      <div class="vuoto">
        <p style="margin-top:0"><b>Benvenuto!</b> Per iniziare crea il primo magazzino, poi aggiungi mobili, scatole e oggetti.</p>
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

    {#if prestiti.length}
      <div class="card">
        <h2>In prestito</h2>
        {#each prestiti as o (o.id)}<RigaOggetto {o} />{/each}
      </div>
    {/if}

    <div class="sezione">Magazzini</div>
    {#each S.magazzini as g (g.id)}
      {@const nm = S.mobili.filter((x) => x.magazzinoId === g.id).length}
      {@const ns = S.scatole.filter((x) => magazzinoDi(x.id) === g.id).length}
      <button class="card mag" onclick={() => vai({ k: 'magazzino', id: g.id })}>
        <span class="mini-pianta" aria-hidden="true"><Pianta magazzinoId={g.id} altezzaMax="110px" /></span>
        <span class="riga-mag">
          <span class="testo"><span class="t1">{g.nome}</span><span class="t2">{nm} {nm === 1 ? 'mobile' : 'mobili'} · {ns} {ns === 1 ? 'scatola' : 'scatole'}</span></span>
          <span class="chev"><Icona n="avanti" s={20} /></span>
        </span>
      </button>
    {/each}
  {/if}
</div>

<style>
  .grande { padding: calc(28px + env(safe-area-inset-top)) 16px 10px; }
  .grande h1 { font-size: 32px; font-weight: 750; letter-spacing: -0.025em; line-height: 1.1; }
  .sopratitolo { font-size: 13px; font-weight: 600; color: var(--ink2); margin-bottom: 6px; }
  .sezione { font-size: 13px; font-weight: 600; color: var(--ink2); margin: 8px 4px -4px; }
  .mag { display: block; width: 100%; padding: 0; border: 0; text-align: left; color: var(--ink); }
  .mini-pianta { display: block; pointer-events: none; padding: 10px 10px 0; }
  .riga-mag { display: flex; align-items: center; gap: 10px; padding: 12px 16px 14px; }
  .riga-mag .testo { flex: 1; display: flex; flex-direction: column; gap: 2px; }
  .riga-mag .t1 { font-weight: 650; font-size: 17px; }
  .riga-mag .t2 { font-size: 14px; color: var(--ink2); }
  .riga-mag .chev { color: var(--ink3); }
  .vedi { flex: none; display: inline-flex; align-items: center; gap: 4px; background: var(--accent); color: var(--accent-ink); border-radius: 12px; padding: 8px 12px; font-weight: 800; font-size: 15px; }
</style>
