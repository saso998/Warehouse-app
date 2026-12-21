// Dati di esempio (capannone, cantina, garage, soffitta, officina, deposito) per provare l'app senza inserire niente.
// I quattro magazzini aggiunti per il debug si rigenerano con: python3 strumenti/genera_esempi.py
import esempi from './esempi.json';
import { collegaCopie, copie, recupera } from './copie.svelte';
import { avvisa, chiedi } from './nav.svelte';
import { creaBackup, ripristinaBackup, validaBackup, setImpostazione, S } from './store.svelte';

export async function caricaEsempi() {
  await ripristinaBackup(validaBackup(esempi));
  await setImpostazione('esempi', true);
}

/** Nell'anteprima pubblicata gli esempi si caricano da soli la prima volta. */
export async function esempiAlPrimoAvvio() {
  if (import.meta.env.MODE !== 'anteprima') return;
  // Se la lettura dei dati è fallita NON si tocca niente: "sembra vuoto" non vuol dire "è vuoto"
  // (prima gli esempi venivano scritti sopra i magazzini veri).
  if (!S.pronto || S.errore) return;
  if (S.magazzini.length || S.esempi) return;
  // ricontrollo direttamente nel database, prima di scrivere
  try { if ((await creaBackup()).magazzini.length) return; } catch { return; }
  // memoria vuota ma ci sono copie: si propone di rimettere i propri magazzini invece degli esempi
  if ((await collegaCopie(8000)) && copie.lista.length && !S.magazzini.length) {
    const si = await chiedi(`La memoria di questa pagina è vuota, ma ho una copia di: ${copie.lista.map((c) => c.nome).join(', ')}.\n\nLa rimetto?`, 'Rimetti', false);
    if (si) {
      try { for (const c of copie.lista) await recupera(c); await setImpostazione('esempi', true); avvisa('Magazzini recuperati'); }
      catch (e) { avvisa('Recupero non riuscito: ' + (e as Error).message); }
      return;
    }
  }
  if (S.magazzini.length) return;
  await caricaEsempi();
}
