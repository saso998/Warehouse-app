import MiniSearch from 'minisearch';
import { S, nomeMobile, nomeScatola, doveBreve, mag } from './store.svelte';
import { CATALOGO, inRicerca } from './catalogo';
import type { ID } from './types';

export type TipoRisultato = 'oggetto' | 'scatola' | 'mobile' | 'magazzino';

export interface Risultato {
  chiave: string;
  tipo: TipoRisultato;
  id: ID;
  titolo: string;
  /** dove si trova, in breve (es. "Capannone · nella scatola 12") */
  dove: string;
  fotoId?: ID;
  nota?: string; // es. "Prestato a Marco"
}

interface Doc { id: string; tipo: TipoRisultato; rid: ID; titolo: string; testo: string }

// minuscole e senza accenti: "perché" trova "perche" e viceversa
const normalizza = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

let indice: MiniSearch<Doc> | null = null;
let indiceRev = -1;

function costruisci() {
  const ms = new MiniSearch<Doc>({
    fields: ['titolo', 'testo'],
    storeFields: ['tipo', 'rid'],
    processTerm: (t) => normalizza(t),
    searchOptions: { boost: { titolo: 3 }, fuzzy: 0.2, prefix: true, combineWith: 'AND' },
  });
  const docs: Doc[] = [];
  // le cose che non servono nella ricerca (caldaia, pilastri, muri…) restano fuori; il tipo del catalogo aiuta a trovare
  // (es. "tosaerba" trova anche "Honda HRX")
  for (const o of S.oggetti.filter(inRicerca)) {
    const mod = o.modello ? CATALOGO[o.modello] : undefined;
    docs.push({ id: 'o:' + o.id, tipo: 'oggetto', rid: o.id, titolo: o.nome, testo: [o.paroleChiave, o.note, o.prestito?.a, mod?.nome, mod?.parole].filter(Boolean).join(' ') });
  }
  for (const s of S.scatole)
    docs.push({ id: 's:' + s.id, tipo: 'scatola', rid: s.id, titolo: `scatola ${s.numero} ${s.scritta ?? ''}`, testo: [s.categoria, s.note].filter(Boolean).join(' ') });
  for (const m of S.mobili.filter((x) => x.tipo !== 'pavimento'))
    docs.push({ id: 'm:' + m.id, tipo: 'mobile', rid: m.id, titolo: nomeMobile(m), testo: [m.nome, m.note].filter(Boolean).join(' ') });
  for (const g of S.magazzini)
    docs.push({ id: 'g:' + g.id, tipo: 'magazzino', rid: g.id, titolo: g.nome, testo: g.note ?? '' });
  ms.addAll(docs);
  return ms;
}

const ORDINE: Record<TipoRisultato, number> = { oggetto: 0, scatola: 1, mobile: 2, magazzino: 3 };

export function cerca(q: string, max = 60): Risultato[] {
  q = q.trim();
  if (!q) return [];
  if (!indice || indiceRev !== S.rev) { indice = costruisci(); indiceRev = S.rev; }

  // Solo un numero → la scatola con quel numero per prima
  const out: Risultato[] = [];
  const visti = new Set<string>();
  if (/^\d+$/.test(q)) {
    const s = S.scatole.find((x) => x.numero === Number(q));
    if (s) { out.push(daScatola(s.id)!); visti.add('s:' + s.id); }
  }

  let hits = indice.search(q);
  if (!hits.length) hits = indice.search(q, { combineWith: 'OR' });
  hits.sort((a, b) => b.score - a.score || ORDINE[a.tipo as TipoRisultato] - ORDINE[b.tipo as TipoRisultato]);
  for (const h of hits) {
    if (visti.has(h.id)) continue;
    const r = h.tipo === 'oggetto' ? daOggetto(h.rid) : h.tipo === 'scatola' ? daScatola(h.rid)
      : h.tipo === 'mobile' ? daMobile(h.rid) : daMagazzino(h.rid);
    if (r) out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

function daOggetto(id: ID): Risultato | undefined {
  const o = S.oggetti.find((x) => x.id === id); if (!o) return;
  return {
    chiave: 'o:' + id, tipo: 'oggetto', id, titolo: o.quantita ? `${o.nome} (${o.quantita})` : o.nome,
    dove: doveBreve(id), fotoId: o.fotoId, nota: o.prestito ? `Prestato a ${o.prestito.a}` : undefined,
  };
}
function daScatola(id: ID): Risultato | undefined {
  const s = S.scatole.find((x) => x.id === id); if (!s) return;
  return { chiave: 's:' + id, tipo: 'scatola', id, titolo: nomeScatola(s), dove: doveBreve(id), fotoId: s.fotoId };
}
function daMobile(id: ID): Risultato | undefined {
  const m = S.mobili.find((x) => x.id === id); if (!m) return;
  return { chiave: 'm:' + id, tipo: 'mobile', id, titolo: nomeMobile(m), dove: mag(m.magazzinoId)?.nome ?? '' };
}
function daMagazzino(id: ID): Risultato | undefined {
  const g = S.magazzini.find((x) => x.id === id); if (!g) return;
  return { chiave: 'g:' + id, tipo: 'magazzino', id, titolo: g.nome, dove: 'Magazzino' };
}
