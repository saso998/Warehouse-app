// Dati di esempio (capannone, cantina, garage, soffitta, officina, deposito) per provare l'app senza inserire niente.
// I quattro magazzini aggiunti per il debug si rigenerano con: python3 strumenti/genera_esempi.py
import esempi from './esempi.json';
import { ripristinaBackup, validaBackup, setImpostazione, S } from './store.svelte';

export async function caricaEsempi() {
  await ripristinaBackup(validaBackup(esempi));
  await setImpostazione('esempi', true);
}

/** Nell'anteprima pubblicata gli esempi si caricano da soli la prima volta. */
export async function esempiAlPrimoAvvio() {
  if (import.meta.env.MODE !== 'anteprima') return;
  if (S.magazzini.length || S.esempi) return;
  await caricaEsempi();
}
