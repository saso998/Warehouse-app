// Dati di esempio (capannone, cantina, garage, soffitta, officina, deposito) per provare l'app senza inserire niente.
// I quattro magazzini aggiunti per il debug si rigenerano con: python3 strumenti/genera_esempi.py
import esempi from './esempi.json';
import { collegaCopie, copie, inAnteprima, recupera } from './copie.svelte';
import { avvisa, chiedi } from './nav.svelte';
import { ripristinaBackup, validaBackup, setImpostazione, S } from './store.svelte';

export async function caricaEsempi() {
  await ripristinaBackup(validaBackup(esempi));
  await setImpostazione('esempi', true);
}

/** REGOLA: all'avvio (e quindi a ogni nuova versione dell'artefatto) l'app non scrive né sostituisce mai i dati da sola.
 *  Gli esempi si caricano solo dal pulsante. Se la memoria è davvero vuota e c'è una copia, si CHIEDE se rimetterla. */
export async function proponiRecupero() {
  if (!inAnteprima || !S.pronto || S.errore || S.magazzini.length) return;
  if (!(await collegaCopie(8000)) || !copie.lista.length || S.magazzini.length) return;
  const si = await chiedi(`Qui non c'è nessun magazzino, ma ho una copia di: ${copie.lista.map((c) => c.nome).join(', ')}.\n\nLa rimetto?`, 'Rimetti', false);
  if (!si || S.magazzini.length) return;
  try { for (const c of copie.lista) await recupera(c); avvisa('Magazzini recuperati'); }
  catch (e) { avvisa('Recupero non riuscito: ' + (e as Error).message); }
}
