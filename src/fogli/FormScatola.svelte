<script lang="ts">
  import { onDestroy } from 'svelte';
  import Scheda from '../components/Scheda.svelte';
  import Sezione from '../components/Sezione.svelte';
  import Misure from '../components/Misure.svelte';
  import Contatore from '../components/Contatore.svelte';
  import Scelte from '../components/Scelte.svelte';
  import ListaContenuto from '../components/ListaContenuto.svelte';
  import BarraAggiungi from '../components/BarraAggiungi.svelte';
  import Anteprima3D from '../components/Anteprima3D.svelte';
  import FotoInput from '../components/FotoInput.svelte';
  import Icona from '../components/Icona.svelte';
  import {
    S, scat, vano, uid, salvaScatolaEFigli, eliminaScatola, primoNumeroLibero, eliminaFoto, salvaOggetto, magazzinoDi, doveBreve, oggettiIn, scatoleDentro, DIM_SCATOLA,
  } from '../lib/store.svelte';
  import { chiudiETorna, chiudiTutto, avvisa, chiedi, nav, tagliaPer } from '../lib/nav.svelte';
  import { leggiQuantita } from '../lib/testo';
  import SceltaColore from '../components/SceltaColore.svelte';
  import { MATERIALI_PER_FORMA, NOME_MATERIALE } from '../lib/geometria';
  import type { FormaScatola, MaterialeScatola, PosizioneScatola, Scatola } from '../lib/types';
  let { id, vanoId, dentroScatolaId, posizione, daMondo = false, scritta: scritta0, aggiungi = false }: { id?: string; vanoId?: string; dentroScatolaId?: string; posizione?: PosizioneScatola; daMondo?: boolean; scritta?: string; aggiungi?: boolean } = $props();
  const es = scat(id);
  const genitore = scat(es?.dentroScatolaId ?? dentroScatolaId);

  let numero = $state<number>(es?.numero ?? primoNumeroLibero());
  let scritta = $state(es?.scritta ?? scritta0 ?? '');
  let forma = $state<FormaScatola>(es?.forma === 'sacco' ? 'scatola' : es?.forma ?? 'scatola');
  let sacco = $state(!!es?.sacco || es?.forma === 'sacco');
  let materiale = $state<MaterialeScatola>(es?.materiale ?? 'cartone');
  let colore = $state<string | undefined>(es?.colore && es.colore !== '#c09564' ? es.colore : undefined); // undefined = colore tipico del materiale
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
  const sotto = scat(posizione?.sopraId);
  // dove va, in una riga (il posto vero si vede nel 3D)
  const dove = es ? '' : genitore ? `Dentro la scatola ${genitore.numero}` : sotto ? `Sopra la scatola ${sotto.numero}` : vano(vanoDest)?.tipo === 'cassetto' ? 'Nel cassetto' : daMondo ? 'Dove hai toccato' : '';
  // cosa contiene (solo per una scatola nuova): diventano oggetti quando si crea
  let cose = $state<string[]>([]);
  let bozza = $state(''); // scritto nel campo in basso e non ancora aggiunto
  const FORME: [FormaScatola, string][] = [['scatola', 'Squadrata'], ['cilindro', 'Tonda (cilindro)'], ['cassetta', 'Cassetta'], ['valigetta', 'Valigetta']];
  // i materiali dipendono dalla forma: un sacco è di carta, tela o rafia; una botte è di legno…
  const chiaveMat = $derived(sacco ? 'sacco' : forma);
  const MATERIALI = $derived(MATERIALI_PER_FORMA[chiaveMat] ?? MATERIALI_PER_FORMA.scatola);
  function cambiaForma(f: FormaScatola, sa: boolean) { forma = f; sacco = sa; const l = MATERIALI_PER_FORMA[sa ? 'sacco' : f] ?? MATERIALI_PER_FORMA.scatola; if (!l.includes(materiale)) materiale = l[0]; }
  const categorie = $derived([...new Set(S.scatole.map((s) => s.categoria).filter(Boolean))] as string[]);

  // com'è adesso, per l'anteprima
  const come = $derived<Scatola>({ id: idScatola, numero: Number(numero) || 0, scritta: scritta.trim() || undefined, forma, sacco: sacco || undefined, materiale, colore, larghezza, profondita, altezza, aggiornato: 0 });
  const stato = $derived(JSON.stringify([numero, scritta, forma, sacco, materiale, colore, larghezza, profondita, altezza, categoria, note, fotoId, cose]));
  async function salva() {
    if (!es && bozza.trim()) { cose = [...cose, bozza.trim()]; bozza = ''; } // scritto ma non ancora aggiunto con +
    await salvaScatolaEFigli({
      id: idScatola, numero: Number(numero), scritta: scritta.trim() || undefined,
      vanoId: es ? es.vanoId : genitore ? genitore.vanoId : vanoId,
      dentroScatolaId: es ? es.dentroScatolaId : genitore?.id,
      forma, sacco: sacco || undefined, materiale, colore, larghezza, profondita, altezza,
      categoria: categoria.trim() || undefined, note: note.trim() || undefined, fotoId,
      posizione: es?.posizione ?? posizione, aggiornato: Date.now(),
    });
    // le cose scritte diventano oggetti della scatola ("3 lampadine", "viti x 20" → quantità)
    for (const testo of cose) {
      const { nome, quantita } = leggiQuantita(testo);
      await salvaOggetto({ id: uid(), nome, quantita, scatolaId: idScatola, aggiornato: Date.now() });
    }
    salvato = true;
    if (fotoIniziale && fotoIniziale !== fotoId) await eliminaFoto(fotoIniziale);
  }
  function dopo() { if (!es) { avvisa(`Creata la scatola ${numero}`); if (daMondo) nav.selezione3d = { id: idScatola }; } }
  async function elimina() {
    if (!es || !(await chiedi(`Eliminare la scatola ${es.numero}?`, 'Elimina'))) return;
    await eliminaScatola(es.id); salvato = true;
    if (nav.sotto.length) chiudiETorna(); else chiudiTutto();
    avvisa('Scatola eliminata');
  }
  const n = $derived((S.rev, es ? oggettiIn({ scatolaId: es.id }).length + scatoleDentro(es.id).length : cose.length));
  const gira = () => { const l = larghezza ?? DIM_SCATOLA.l; larghezza = profondita ?? DIM_SCATOLA.p; profondita = l; };
  // due temi, due linguette: cosa c'è dentro, e com'è fatta la scatola
  const PARTI = [['dentro', 'Contenuto e note', 'nota'], ['scatola', 'Modifica scatola', 'modifica']] as const;
  let parte = $state<string>('dentro');
  let apTipo = $state(false), apMisure = $state(true), apAspetto = $state(false), apPos = $state(false), apFoto = $state(false), apCerca = $state(false);
  // Foto scattata ma non salvata: la eliminiamo
  onDestroy(() => { if (!salvato && fotoId && fotoId !== fotoIniziale) eliminaFoto(fotoId); });
</script>

<Scheda etichetta="Scatola" numero={numero || '?'} bind:nome={scritta} segnaposto="Scritta: es. Natale" {stato} nuovo={!es} bind:errore onsalva={salva} {dopo} parti={PARTI} bind:parte onelimina={parte === 'scatola' ? elimina : undefined} nomeElimina="scatola" barra={parte === 'dentro' ? aggiungiCose : undefined}
  sotto={[es ? doveBreve(es.id) : dove, n === 0 ? 'vuota' : n === 1 ? '1 cosa' : `${n} cose`].filter(Boolean).join(' · ')}>
  {#if parte === 'dentro'}
  {#if es}<ListaContenuto scatolaId={es.id} />
  {:else if cose.length}
    <div class="scelte">{#each cose as c, i}<button type="button" class="on" onclick={() => (cose = cose.filter((_, k) => k !== i))} aria-label="Togli {c}">{c} <Icona n="x" s={14} /></button>{/each}</div>
  {:else}<p class="vuota">Scrivi qui sotto cosa contiene, una cosa alla volta.</p>{/if}
  <label class="campo note"><span>Note</span><textarea bind:value={note} placeholder="es. fragile, da controllare a primavera"></textarea></label>
  {:else}
  <Anteprima3D scatola={come} didascalia="{larghezza || DIM_SCATOLA.l} × {profondita || DIM_SCATOLA.p} × {altezza || DIM_SCATOLA.h} cm" />

  <Sezione icona="cubo" titolo="Tipo" riass={(FORME.find((f) => f[0] === forma)?.[1] ?? '') + (sacco ? ', sacco' : '')} bind:aperta={apTipo}>
    <Scelte voci={FORME} valore={forma} onscegli={(f) => cambiaForma(f, sacco)} />
    <label class="interr"><span>È un sacco<small>morbido, di qualunque forma</small></span><input type="checkbox" class="interruttore" checked={sacco} onchange={(e) => cambiaForma(forma, (e.target as HTMLInputElement).checked)} /></label>
  </Sezione>

  <Sezione icona="righello" titolo="Misure" riass="{larghezza || DIM_SCATOLA.l} × {profondita || DIM_SCATOLA.p} × {altezza || DIM_SCATOLA.h} cm" bind:aperta={apMisure}>
    <Misure l={larghezza} p={profondita} h={altezza} tipiche={DIM_SCATOLA} onset={(k, v) => { if (k === 'l') larghezza = v; else if (k === 'p') profondita = v; else altezza = v; }} />
  </Sezione>

  <Sezione icona="pennello" titolo="Aspetto" riass={NOME_MATERIALE[chiaveMat]?.[materiale] ?? materiale} bind:aperta={apAspetto}>
    <Scelte titolo="Materiale" voci={MATERIALI.map((m) => [m, NOME_MATERIALE[chiaveMat]?.[m] ?? m] as const)} valore={materiale} onscegli={(m) => (materiale = m)} />
    <SceltaColore bind:valore={colore} />
  </Sezione>

  <Sezione icona="punto" titolo="Posizione" bind:aperta={apPos}>
    <div class="azioni">
      {#if es}<button type="button" class="btn" onclick={() => tagliaPer('scatola', es.id, magazzinoDi(es.id))}><Icona n="croce" s={18} /> Sposta</button>{/if}
      <button type="button" class="btn" onclick={gira}><Icona n="gira" s={18} /> Gira</button>
    </div>
  </Sezione>

  <Sezione icona="foto" titolo="Foto" riass={fotoId ? 'c\'è' : 'nessuna'} bind:aperta={apFoto}>
    <FotoInput bind:fotoId />
  </Sezione>

  <Sezione icona="cerca" titolo="Ricerca" riass={[`numero ${numero}`, categoria].filter(Boolean).join(' · ')} bind:aperta={apCerca}>
    <div class="riga-c"><span>Numero<small>unico in tutti i magazzini</small></span><Contatore nome="Numero" min={1} valore={numero} onset={(v) => (numero = v)} /></div>
    <label class="campo"><span>Categoria</span><input bind:value={categoria} list="categorie" placeholder="es. Elettrico" /></label>
    <datalist id="categorie">{#each categorie as c}<option value={c}></option>{/each}</datalist>
  </Sezione>
  {/if}
</Scheda>

{#snippet aggiungiCose()}<BarraAggiungi bind:bozza scatolaId={es?.id} subito={aggiungi} ontesto={es ? undefined : (t) => (cose = [...cose, t])} />{/snippet}

<style>
  .vuota { margin: 8px 6px; text-align: center; color: var(--ink2); font-size: 15px; }
  .note { margin: 4px 0 0; }
</style>
