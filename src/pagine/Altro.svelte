<script lang="ts">
  import Icona from '../components/Icona.svelte';
  import { S, creaBackup, validaBackup, ripristinaBackup, setImpostazione } from '../lib/store.svelte';
  import { avvisa, chiedi } from '../lib/nav.svelte';
  import { caricaEsempi } from '../lib/esempi';
  import { claude, collegaCopie, copie, inAnteprima, recupera, type Copia } from '../lib/copie.svelte';

  let lavoro = $state('');
  let errore = $state('');
  let fileInput: HTMLInputElement;
  if (inAnteprima && copie.stato !== 'pronto') void collegaCopie();
  const quando = (t: number) => new Date(t).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
  async function rimetti(c: Copia, quale: 'ora' | 'prima') {
    if (S.magazzini.some((g) => g.id === c.id) && !(await chiedi(`Rimettere "${c.nome}" com'era il ${quando(c[quale]!.ts)}?\n\nQuello attuale verrà sostituito, gli altri magazzini restano.`, 'Rimetti'))) return;
    try { await recupera(c, quale); avvisa(`${c.nome} recuperato`); } catch (e) { avvisa('Non riuscito: ' + (e as Error).message); }
  }

  /** Siamo dentro l'app Android (Capacitor) e non nel browser? */
  async function nativa() {
    try { return (await import('@capacitor/core')).Capacitor.isNativePlatform(); } catch { return false; }
  }
  const nomeFile = () => `magazzini-backup-${new Date().toISOString().slice(0, 10)}.json`;

  async function backup(modo: 'condividi' | 'scarica') {
    errore = ''; lavoro = 'Preparo il backup…';
    try {
      const b = await creaBackup();
      const blob = new Blob([JSON.stringify(b)], { type: 'application/json' });
      const file = new File([blob], nomeFile(), { type: 'application/json' });
      const scarica = inAnteprima ? ((await claude()?.use('downloads')) as { save(o: { filename: string; data: Blob }): Promise<unknown> } | null | undefined) : null;
      if (scarica) await scarica.save({ filename: nomeFile(), data: blob });
      else if (await nativa()) {
        // dentro l'app Android il browser non scarica file: lo salviamo e lo passiamo al menu "Condividi" (Drive, WhatsApp…)
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        const { uri } = await Filesystem.writeFile({ path: nomeFile(), data: JSON.stringify(b), directory: Directory.Cache, encoding: Encoding.UTF8 });
        await Share.share({ title: 'Backup magazzini', files: [uri], dialogTitle: 'Salva il backup' });
      } else if (modo === 'condividi' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Backup magazzini' });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = nomeFile();
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
      await setImpostazione('ultimoBackup', Date.now());
      avvisa('Backup creato');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') errore = 'Backup non riuscito: ' + (e as Error).message;
    } finally { lavoro = ''; }
  }

  async function ripristina(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    fileInput.value = '';
    if (!f) return;
    errore = '';
    try {
      const b = validaBackup(JSON.parse(await f.text()));
      const ok = await chiedi(`Ripristinare il backup del ${new Date(b.creato).toLocaleString('it-IT')}?\n\n` +
        `Contiene ${b.magazzini.length} magazzini, ${b.scatole.length} scatole e ${b.oggetti.length} oggetti.\n` +
        `I dati attuali su questo telefono verranno SOSTITUITI.`, 'Ripristina');
      if (!ok) return;
      lavoro = 'Ripristino…';
      await ripristinaBackup(b);
      avvisa('Backup ripristinato');
    } catch (err) {
      errore = (err as Error).message.startsWith('Unexpected') ? 'Il file non è leggibile.' : (err as Error).message;
    } finally { lavoro = ''; }
  }

  const stima = $derived(`${S.magazzini.length} magazzini · ${S.mobili.filter((m) => m.tipo !== 'pavimento').length} mobili · ${S.scatole.length} scatole · ${S.oggetti.length} oggetti`);
</script>

<header class="barra"><div class="titoli"><h1>Altro</h1></div></header>

<div class="contenuto">
  <div class="card">
    <h2>Backup</h2>
    <div style="padding:0 16px 16px">
      <p style="margin:4px 0 12px;color:var(--ink2)">
        I dati stanno solo su questo telefono. Il backup crea un file (con le foto) da salvare su Google Drive, mail o computer.
        Lo stesso file serve per spostare i dati su un altro telefono.
      </p>
      <p style="margin:0 0 12px"><b>Ultimo backup:</b> {S.ultimoBackup ? new Date(S.ultimoBackup).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : 'mai'}</p>
      {#if errore}<div class="errore">{errore}</div>{/if}
      <div class="azioni">
        <button class="btn primario" disabled={!!lavoro} onclick={() => backup('condividi')}><Icona n="backup" /> {lavoro || 'Crea backup'}</button>
        <button class="btn" disabled={!!lavoro} onclick={() => backup('scarica')}>Scarica file</button>
      </div>
      <button class="btn largo" style="margin-top:10px" disabled={!!lavoro} onclick={() => fileInput.click()}><Icona n="ripristina" /> Ripristina da file</button>
      <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={ripristina} />
    </div>
  </div>

  {#if inAnteprima}
    <div class="card">
      <h2>Copie automatiche</h2>
      <div style="padding:0 16px 16px">
        <p style="margin:4px 0 12px;color:var(--ink2)">
          {copie.stato === 'pronto' ? 'Attive: ogni modifica ai tuoi magazzini viene copiata nel tuo account Claude (foto ed esempi esclusi).'
            : copie.stato === 'attesa' ? 'Mi collego…' : 'Non disponibili ora: fai un backup a mano.'}
          {#if copie.ultima}<br />Ultimo controllo: {quando(copie.ultima)}{/if}
        </p>
        {#each copie.lista as c (c.id)}
          <div class="copia"><b>{c.nome}</b>
            {#each ['ora', 'prima'] as const as q}{@const x = c[q]}{#if x}
              <div class="copia-v"><span>{quando(x.ts)} · {x.mobili} mobili, {x.scatole} scatole, {x.oggetti} oggetti</span>
                <button class="btn piccolo" onclick={() => rimetti(c, q)}>Rimetti</button></div>
            {/if}{/each}
          </div>
        {/each}
      </div>
    </div>
  {/if}

  <div class="card">
    <h2>Uso</h2>
    <label class="riga" style="cursor:pointer">
      <span class="testo"><div class="t1">Modalità semplice</div><div class="t2" style="white-space:normal">Nasconde la creazione e modifica di magazzini e mobili</div></span>
      <input type="checkbox" class="interruttore" checked={S.modalitaSemplice} onchange={(e) => setImpostazione('modalitaSemplice', (e.target as HTMLInputElement).checked)} />
    </label>
    <div class="riga">
      <span class="testo"><div class="t1">Aspetto</div><div class="t2">Automatico segue il telefono</div></span>
    </div>
    <div class="segmenti" role="radiogroup" aria-label="Aspetto">
      {#each [['auto', 'Automatico'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']] as [v, l]}
        <button role="radio" aria-checked={S.tema === v} class:on={S.tema === v} onclick={() => setImpostazione('tema', v)}>{l}</button>
      {/each}
    </div>
    <label class="riga" style="cursor:pointer">
      <span class="testo"><div class="t1">Rotazione 3D al contrario (destra/sinistra)</div><div class="t2" style="white-space:normal">Verso in cui gira la scena trascinando il dito di lato</div></span>
      <input type="checkbox" class="interruttore" checked={S.rotazioneInvertita} onchange={(e) => setImpostazione('rotazioneInvertita', (e.target as HTMLInputElement).checked)} />
    </label>
      <label class="riga" style="cursor:pointer">
      <span class="testo"><div class="t1">Rotazione 3D al contrario (su/giù)</div><div class="t2" style="white-space:normal">Verso in cui si inclina la scena trascinando il dito in su o in giù</div></span>
      <input type="checkbox" class="interruttore" checked={S.verticaleInvertita} onchange={(e) => setImpostazione('verticaleInvertita', (e.target as HTMLInputElement).checked)} />
    </label>
  </div>

  <div class="card">
    <h2>Esempi</h2>
    <div style="padding:0 16px 16px">
      <p style="margin:4px 0 12px;color:var(--ink2)">Un capannone e una cantina già pronti, per vedere come funziona.</p>
      <button class="btn largo" onclick={async () => { if (!S.magazzini.length || (await chiedi('Caricare gli esempi?\nI dati attuali su questo telefono verranno SOSTITUITI.', 'Carica'))) { await caricaEsempi(); avvisa('Esempi caricati'); } }}>Carica gli esempi</button>
    </div>
  </div>

  <div class="card">
    <h2>Informazioni</h2>
    <dl class="info">
      <dt>Contenuto</dt><dd>{stima}</dd>
      <dt>Archivio</dt><dd>{S.persistente ? 'protetto (il telefono non lo cancella)' : 'normale: fai backup regolari'}</dd>
    </dl>
    <div style="padding:0 16px 16px;color:var(--ink2);font-size:15px">
      Per installarla: apri il menu del browser e scegli <b>Aggiungi a schermata Home</b> (Android) oppure
      <b>Condividi › Aggiungi alla schermata Home</b> (iPhone).
    </div>
  </div>
</div>

<style>
  .copia { padding: 10px 0; border-top: 1px solid var(--line); }
  .copia-v { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 6px; font-size: 14px; color: var(--ink2); }
</style>
