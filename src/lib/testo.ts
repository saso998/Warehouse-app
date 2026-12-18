/** "3 lampadine" o "viti x 20" → nome e quantità; "trapano" → solo il nome. */
export function leggiQuantita(testo: string): { nome: string; quantita?: number } {
  const t = testo.trim();
  const a = t.match(/^(\d+)\s+(.+)$/), b = t.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
  if (a) return { nome: a[2].trim(), quantita: +a[1] };
  if (b) return { nome: b[1].trim(), quantita: +b[2] };
  return { nome: t };
}
