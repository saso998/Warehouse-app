<script lang="ts">
  import Icona from '../components/Icona.svelte';
  import Foto from '../components/Foto.svelte';
  import Percorso from '../components/Percorso.svelte';
  import RigaOggetto from '../components/RigaOggetto.svelte';
  import DoveGrafico from '../components/DoveGrafico.svelte';
  import Pianta from '../components/Pianta.svelte';
  import { S, ogg, scat, mob } from '../lib/store.svelte';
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

  function apriRisultato(r: Risultato) {
    vai({ k: r.tipo === 'oggetto' ? 'oggetto' : r.tipo === 'scatola' ? 'scatola' : r.tipo === 'mobile' ? 'mobile' : 'magazzino', id: r.id });
  }
  const icone = { oggetto: 'oggetto', scatola: 'scatola', mobile: 'scaffale', magazzino: 'magazzino' } as const;
</script>

<header class="barra"><div class="titoli"><h1>Dove si trova?</h1></div></header>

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
      <!-- il risultato migliore, con i disegni per arrivarci -->
      <div class="card">
        <button class="riga" onclick={() => apriRisultato(primo)}>
          {#if primo.fotoId}<Foto id={primo.fotoId} />{:else}<span class="ico-tondo accento"><Icona n={icone[primo.tipo]} /></span>{/if}
          <span class="testo">
            <div class="t1" style="font-size:19px">{primo.titolo}</div>
            {#if primo.nota}<div class="t2" style="color:#9a5a00">{primo.nota}</div>{/if}
          </span>
          <span class="chev"><Icona n="avanti" s={20} /></span>
        </button>
        {#if primo.tipo === 'oggetto'}
          {@const o = ogg(primo.id)}
          {#if o}<DoveGrafico vanoId={o.vanoId} scatolaId={o.scatolaId} compatto />{/if}
        {:else if primo.tipo === 'scatola'}
          {@const s = scat(primo.id)}
          {#if s}<DoveGrafico vanoId={s.vanoId} scatolaId={s.id} compatto />{/if}
        {:else if primo.tipo === 'mobile'}
          {@const m = mob(primo.id)}
          {#if m}<Pianta magazzinoId={m.magazzinoId} evidMobile={m.id} onmobile={(id) => vai({ k: 'mobile', id })} altezzaMax="34vh" />{/if}
        {/if}
        <div style="height:10px"></div>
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
              {#if r.nota}<div class="t2" style="color:#9a5a00">{r.nota}</div>{/if}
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

    <!-- esplorare guardando: tocca un mobile per vederlo di fronte -->
    {#each S.magazzini as g (g.id)}
      <div class="card">
        <button class="riga" onclick={() => vai({ k: 'magazzino', id: g.id })}>
          <span class="testo"><div class="t1">{g.nome}</div><div class="t2">Tocca un mobile per vederlo di fronte</div></span>
          <span class="chev"><Icona n="avanti" s={20} /></span>
        </button>
        <Pianta magazzinoId={g.id} onmobile={(id) => vai({ k: 'mobile', id })} altezzaMax="34vh" />
        <div style="height:10px"></div>
      </div>
    {/each}
  {/if}
</div>
