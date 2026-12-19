// Geometria condivisa da pianta, vista frontale e vista 3D.
// Tutte le misure sono in cm. Funzioni pure: non leggono lo stato dell'app.
import type { MaterialeScatola,
  Ante, Apertura, Colonna, ElementoColonna, Magazzino, Mobile, TipoApertura, TipoArredo, TipoMobile, TipoVano,
} from './types';

export const A_COLONNE: TipoMobile[] = ['scaffale', 'cassettiera', 'armadio', 'mensola'];
export const aColonne = (m: Pick<Mobile, 'tipo'>) => A_COLONNE.includes(m.tipo);

export const DIM_MAGAZZINO = { larghezza: 1000, profondita: 800, altezza: 300 };

const DIM_TIPO: Record<TipoMobile, { l: number; p: number; h: number }> = {
  scaffale: { l: 120, p: 50, h: 200 },
  cassettiera: { l: 60, p: 50, h: 100 },
  armadio: { l: 120, p: 60, h: 200 },
  mensola: { l: 100, p: 25, h: 30 },
  tavolo: { l: 150, p: 75, h: 80 },
  pannello: { l: 120, p: 10, h: 100 },
  zona: { l: 150, p: 150, h: 60 },
  pavimento: { l: 1000, p: 800, h: 1 },
};

// ---------------------------------------------------------------------------
// Mobili a colonne
// ---------------------------------------------------------------------------
export const spessoreDi = (m: Partial<Mobile>) => m.spessore ?? (m.tipo === 'scaffale' ? 3 : 2);
export const fiancoDi = (m: Partial<Mobile>) => (m.tipo === 'scaffale' ? 4 : 2);
export const zoccoloDi = (m: Partial<Mobile>) => m.zoccolo ?? ({ scaffale: 8, cassettiera: 10, armadio: 8, mensola: 0 } as Record<string, number>)[m.tipo ?? 'scaffale'] ?? 0;

const rip = (n: number, h: number): ElementoColonna[] => Array.from({ length: n }, () => ({ tipo: 'ripiano', altezza: h }));
const cas = (n: number, h: number): ElementoColonna[] => Array.from({ length: n }, () => ({ tipo: 'cassetto', altezza: h }));

/** Struttura per i mobili creati prima dell'editor completo (solo numero di ripiani/cassetti). */
export function strutturaDaVecchio(m: Mobile): Colonna[] {
  const L = (m.larghezza || DIM_TIPO[m.tipo].l) - 2 * fiancoDi(m);
  const H = (m.altezza || DIM_TIPO[m.tipo].h) - zoccoloDi(m) - spessoreDi(m);
  if (m.tipo === 'cassettiera') {
    const n = Math.max(1, m.nCassetti);
    return [{ larghezza: L, ante: 'nessuna', elementi: cas(n, Math.round(H / n)) }];
  }
  if (m.tipo === 'armadio') {
    const nc = m.nCassetti, nr = Math.max(nc ? 0 : 1, m.nRipiani);
    const hc = nc ? 20 : 0;
    const hr = nr ? Math.round((H - nc * hc) / nr) - spessoreDi(m) : 0;
    return [{ larghezza: L, ante: 'battente', elementi: [...cas(nc, hc), ...rip(nr, hr)] }];
  }
  const n = Math.max(1, m.nRipiani);
  return [{ larghezza: L, ante: 'nessuna', elementi: rip(n, Math.round(H / n) - spessoreDi(m)) }];
}

export const colonneDi = (m: Mobile): Colonna[] => (m.colonne?.length ? m.colonne : strutturaDaVecchio(m));

export interface ElementoGeo {
  tipo: 'ripiano' | 'cassetto';
  indice: number; // ripiani contati dal basso, cassetti dall'alto (nella colonna)
  colonna: number; // 1, 2…
  pos: number; // posizione nell'array della colonna (per l'editor)
  y0: number; // cm dalla base del mobile: per un ripiano il piano, per un cassetto il fondo
  y1: number; // cm: cima dello spazio utile / del frontale
  x0: number; x1: number;
}
export interface ColonnaGeo { n: number; x0: number; x1: number; ante: Ante; elementi: ElementoGeo[]; yTop: number }
export interface GeoMobile { l: number; h: number; p: number; colonne: ColonnaGeo[]; sp: number; fianco: number; zoccolo: number }

export function geometriaMobile(m: Mobile): GeoMobile {
  const sp = spessoreDi(m), fianco = fiancoDi(m), zoccolo = zoccoloDi(m);
  const cols = colonneDi(m);
  let x = fianco;
  const colonne: ColonnaGeo[] = cols.map((c, ci) => {
    const x0 = x, x1 = x + c.larghezza;
    x = x1 + fianco;
    let y = zoccolo;
    const nCas = c.elementi.filter((e) => e.tipo === 'cassetto').length;
    let kr = 0, kc = 0;
    const elementi: ElementoGeo[] = c.elementi.map((e, pos) => {
      if (e.tipo === 'ripiano') {
        const g = { tipo: 'ripiano' as const, indice: ++kr, colonna: ci + 1, pos, y0: y + sp, y1: y + sp + e.altezza, x0, x1 };
        y = g.y1;
        return g;
      }
      kc++;
      const g = { tipo: 'cassetto' as const, indice: nCas - kc + 1, colonna: ci + 1, pos, y0: y, y1: y + e.altezza, x0, x1 };
      y = g.y1;
      return g;
    });
    return { n: ci + 1, x0, x1, ante: c.ante, elementi, yTop: y };
  });
  const top = Math.max(zoccolo, ...colonne.map((c) => c.yTop)) + sp;
  return { l: x, h: top, p: m.profondita || DIM_TIPO[m.tipo].p, colonne, sp, fianco, zoccolo };
}

export function dimMobile(m: Mobile) {
  if (aColonne(m)) { const g = geometriaMobile(m); return { l: g.l, p: g.p, h: g.h }; }
  const d = DIM_TIPO[m.tipo];
  return { l: m.larghezza || d.l, p: m.profondita || d.p, h: m.altezza || d.h };
}

/** Vani (ripiani, cassetti, piani…) che il mobile deve avere. */
export function vaniPrevisti(m: Mobile): { tipo: TipoVano; indice: number; colonna?: number; nome: string }[] {
  if (aColonne(m)) {
    const g = geometriaMobile(m);
    const multi = g.colonne.length > 1;
    const vani: { tipo: TipoVano; indice: number; colonna?: number; nome: string }[] = g.colonne.flatMap((c) =>
      c.elementi.map((e) => ({
        tipo: e.tipo, indice: e.indice, colonna: c.n,
        nome: `${multi ? `Colonna ${c.n}, ` : ''}${e.indice}° ${e.tipo}`,
      })),
    );
    // sopra al mobile (armadi, cassettiere, scaffali col cappello) si possono appoggiare scatole fino al soffitto
    if (haCappello(m)) vani.push({ tipo: 'sopra', indice: 1, nome: 'Sopra' });
    return vani;
  }
  switch (m.tipo) {
    case 'tavolo':
      return m.nRipiani >= 2
        ? [{ tipo: 'piano', indice: 1, nome: 'Piano' }, { tipo: 'piano', indice: 2, nome: 'Ripiano sotto' }]
        : [{ tipo: 'piano', indice: 1, nome: 'Piano' }];
    case 'pannello': return [{ tipo: 'pannello', indice: 1, nome: 'Pannello' }];
    case 'pavimento': return [{ tipo: 'zona', indice: 1, nome: 'A terra' }];
    default: return [{ tipo: 'zona', indice: 1, nome: 'Zona' }];
  }
}
/** Il mobile ha un piano in cima (cappello)? Gli scaffali metallici aperti e le mensole no: lì è l'ultimo ripiano ad arrivare fino al soffitto. */
export function haCappello(m: Mobile) {
  if (!aColonne(m) || m.tipo === 'mensola') return false;
  const legno = m.materiale === 'legno' || m.materiale === 'truciolato';
  return !(m.tipo === 'scaffale' && !legno && m.fianchi !== 'chiusi');
}
/** Forme base degli oggetti nel 3D (si sceglie la forma e si danno le misure). */
export const FORME_OGGETTO: Record<string, { nome: string; misure: { l: number; p: number; h: number } }> = {
  cubo: { nome: 'Cubo', misure: { l: 10, p: 10, h: 10 } },
  parallelepipedo: { nome: 'Rettangolare', misure: { l: 30, p: 20, h: 15 } },
  cilindro: { nome: 'Cilindro', misure: { l: 15, p: 15, h: 25 } },
  sfera: { nome: 'Sfera', misure: { l: 20, p: 20, h: 20 } },
  ovale: { nome: 'Ovale', misure: { l: 30, p: 20, h: 18 } },
  cono: { nome: 'Cono', misure: { l: 20, p: 20, h: 30 } },
};
/** Forma e misure di un oggetto: senza indicazioni è un cubetto di 10 cm. */
export function formaOggetto(o: { forma?: string; misure?: { l: number; p: number; h: number } }) {
  const forma = o.forma && FORME_OGGETTO[o.forma] ? o.forma : 'cubo';
  const base = FORME_OGGETTO[forma].misure;
  const mi = o.misure ?? base;
  // la sfera ha una misura sola
  const misure = forma === 'sfera' || forma === 'cubo' ? { l: mi.l, p: mi.l, h: mi.l } : forma === 'cilindro' || forma === 'cono' ? { l: mi.l, p: mi.l, h: mi.h } : mi;
  return { forma, misure, definita: !!(o.forma && FORME_OGGETTO[o.forma]) };
}
/** Ingombro (cm) di un oggetto sciolto com'è appoggiato: tiene conto di come è girato o coricato. */
export function ingombroOggetto(o: { forma?: string; misure?: { l: number; p: number; h: number }; rotazione?: number; rotX?: number; rotZ?: number }) {
  let { l, p, h } = formaOggetto(o).misure;
  if ((o.rotX ?? 0) % 180) [p, h] = [h, p];
  if ((o.rotZ ?? 0) % 180) [l, h] = [h, l];
  if ((o.rotazione ?? 0) % 180) [l, p] = [p, l];
  return { l, p, h };
}
export const chiaveVano = (v: { tipo: TipoVano; indice: number; colonna?: number }) => `${v.tipo}:${v.colonna ?? 1}:${v.indice}`;

/** Modelli pronti: si sceglie il più simile e poi si aggiusta. */
export interface Modello { id: string; nome: string; tipo: TipoMobile; valori: Partial<Mobile> }
export const MODELLI: Modello[] = [
  { id: 'scaffale-metallo', nome: 'Scaffale metallico', tipo: 'scaffale', valori: { materiale: 'metallo', profondita: 40, zoccolo: 8, fianchi: 'aperti', colonne: [{ larghezza: 92, ante: 'nessuna', elementi: rip(5, 36) }] } },
  { id: 'scaffale-2', nome: 'Scaffalatura 2 campate', tipo: 'scaffale', valori: { materiale: 'metallo', profondita: 50, zoccolo: 8, fianchi: 'aperti', colonne: [{ larghezza: 100, ante: 'nessuna', elementi: rip(4, 45) }, { larghezza: 100, ante: 'nessuna', elementi: rip(4, 45) }] } },
  { id: 'libreria', nome: 'Libreria in legno', tipo: 'scaffale', valori: { materiale: 'legno', profondita: 30, zoccolo: 6, spessore: 2, fianchi: 'chiusi', schienale: true, colonne: [{ larghezza: 76, ante: 'nessuna', elementi: rip(5, 33) }] } },
  { id: 'cassettiera', nome: 'Cassettiera', tipo: 'cassettiera', valori: { materiale: 'legno', profondita: 45, zoccolo: 8, fianchi: 'chiusi', colonne: [{ larghezza: 56, ante: 'nessuna', elementi: cas(5, 18) }] } },
  { id: 'carrello-attrezzi', nome: 'Carrello attrezzi', tipo: 'cassettiera', valori: { materiale: 'metallo', colore: '#b8312a', profondita: 45, zoccolo: 14, fianchi: 'chiusi', colonne: [{ larghezza: 66, ante: 'nessuna', elementi: [...cas(4, 8), ...cas(2, 16)] }] } },
  { id: 'armadio-2ante', nome: 'Armadio a 2 ante', tipo: 'armadio', valori: { materiale: 'legno', profondita: 60, zoccolo: 8, fianchi: 'chiusi', schienale: true, colonne: [{ larghezza: 48, ante: 'battente', elementi: rip(4, 42) }, { larghezza: 48, ante: 'battente', elementi: rip(4, 42) }] } },
  { id: 'armadio-cassetti', nome: 'Armadio con cassetti', tipo: 'armadio', valori: { materiale: 'legno', profondita: 60, zoccolo: 8, fianchi: 'chiusi', schienale: true, colonne: [{ larghezza: 86, ante: 'battente', elementi: [...cas(2, 20), ...rip(3, 40)] }] } },
  { id: 'armadio-metallo', nome: 'Armadio metallico', tipo: 'armadio', valori: { materiale: 'metallo', colore: '#8a9099', profondita: 45, zoccolo: 4, fianchi: 'chiusi', schienale: true, colonne: [{ larghezza: 96, ante: 'battente', elementi: rip(4, 42) }] } },
  { id: 'mobile-basso', nome: 'Mobile basso', tipo: 'armadio', valori: { materiale: 'legno', profondita: 45, zoccolo: 8, fianchi: 'chiusi', schienale: true, colonne: [{ larghezza: 86, ante: 'battente', elementi: rip(2, 36) }] } },
  { id: 'pensile', nome: 'Pensile a muro', tipo: 'armadio', valori: { materiale: 'legno', profondita: 35, zoccolo: 0, z: 150, fianchi: 'chiusi', schienale: true, colonne: [{ larghezza: 76, ante: 'battente', elementi: rip(2, 30) }] } },
  { id: 'mensola', nome: 'Mensola a muro', tipo: 'mensola', valori: { materiale: 'legno', profondita: 25, zoccolo: 0, z: 150, fianchi: 'aperti', colonne: [{ larghezza: 100, ante: 'nessuna', elementi: rip(1, 30) }] } },
  { id: 'tavolo', nome: 'Tavolo / banco', tipo: 'tavolo', valori: { nRipiani: 2, larghezza: 150, profondita: 75, altezza: 85 } },
  { id: 'pannello', nome: 'Pannello forato', tipo: 'pannello', valori: { larghezza: 120, profondita: 5, altezza: 100, z: 100 } },
  { id: 'zona', nome: 'Zona a terra', tipo: 'zona', valori: { larghezza: 150, profondita: 150, altezza: 60 } },
];

// ---------------------------------------------------------------------------
// Magazzino e aperture
// ---------------------------------------------------------------------------
export function dimMagazzino(g?: Partial<Magazzino>) {
  return { l: g?.larghezza || DIM_MAGAZZINO.larghezza, p: g?.profondita || DIM_MAGAZZINO.profondita, h: g?.altezza || DIM_MAGAZZINO.altezza };
}
export const lunghezzaMuro = (g: Partial<Magazzino>, lato: Apertura['lato']) => {
  const d = dimMagazzino(g);
  return lato === 'sotto' || lato === 'sopra' ? d.l : d.p;
};

export const TIPI_APERTURA: Record<TipoApertura, { nome: string; porta: boolean; l: number; h: number; quota: number }> = {
  'porta-legno': { nome: 'Porta in legno', porta: true, l: 80, h: 210, quota: 0 },
  'porta-metallo': { nome: 'Porta in metallo', porta: true, l: 90, h: 210, quota: 0 },
  'porta-vetro': { nome: 'Porta a vetri', porta: true, l: 90, h: 210, quota: 0 },
  'porta-scorrevole': { nome: 'Porta scorrevole', porta: true, l: 120, h: 210, quota: 0 },
  saracinesca: { nome: 'Saracinesca', porta: true, l: 300, h: 250, quota: 0 },
  basculante: { nome: 'Basculante', porta: true, l: 240, h: 210, quota: 0 },
  portone: { nome: 'Portone a 2 ante', porta: true, l: 200, h: 250, quota: 0 },
  varco: { nome: 'Varco senza porta', porta: true, l: 100, h: 210, quota: 0 },
  finestra: { nome: 'Finestra', porta: false, l: 100, h: 120, quota: 100 },
  'finestra-vasistas': { nome: 'Finestrella alta', porta: false, l: 80, h: 40, quota: 200 },
};

/** Estremi dell'apertura nella pianta (segmento sul muro). */
export function segmentoApertura(g: Partial<Magazzino>, a: Apertura) {
  const d = dimMagazzino(g);
  const p0 = a.pos, p1 = a.pos + a.larghezza;
  switch (a.lato) {
    case 'sopra': return { x0: p0, y0: 0, x1: p1, y1: 0, nx: 0, ny: 1 };
    case 'sotto': return { x0: p0, y0: d.p, x1: p1, y1: d.p, nx: 0, ny: -1 };
    case 'sinistra': return { x0: 0, y0: p0, x1: 0, y1: p1, nx: 1, ny: 0 };
    default: return { x0: d.l, y0: p0, x1: d.l, y1: p1, nx: -1, ny: 0 };
  }
}

// ---------------------------------------------------------------------------
// Elementi d'arredo (non contengono niente)
// ---------------------------------------------------------------------------
export const TIPI_ARREDO: Record<TipoArredo, { nome: string; l: number; p: number; h: number; z?: number; colore: string; forma: 'box' | 'cilindro' }> = {
  pilastro: { nome: 'Pilastro', l: 30, p: 30, h: 300, colore: '#b9b4ab', forma: 'box' },
  muro: { nome: 'Muro interno', l: 300, p: 15, h: 300, colore: '#cfc9bf', forma: 'box' },
  gradini: { nome: 'Scala / gradini', l: 90, p: 200, h: 150, colore: '#9c958a', forma: 'box' },
  'scala-pioli': { nome: 'Scala a pioli', l: 45, p: 12, h: 200, colore: '#b8bcc2', forma: 'box' },
  caldaia: { nome: 'Caldaia', l: 45, p: 35, h: 75, z: 120, colore: '#f2f2f0', forma: 'box' },
  'quadro-elettrico': { nome: 'Quadro elettrico', l: 40, p: 12, h: 50, z: 150, colore: '#e7e5df', forma: 'box' },
  termosifone: { nome: 'Termosifone', l: 80, p: 10, h: 60, z: 15, colore: '#ecebe7', forma: 'box' },
  lavatrice: { nome: 'Lavatrice', l: 60, p: 60, h: 85, colore: '#f4f4f2', forma: 'box' },
  frigorifero: { nome: 'Frigorifero', l: 60, p: 65, h: 180, colore: '#e9e9e7', forma: 'box' },
  congelatore: { nome: 'Congelatore a pozzo', l: 110, p: 65, h: 85, colore: '#f0f0ee', forma: 'box' },
  lavandino: { nome: 'Lavandino', l: 60, p: 50, h: 85, colore: '#dfe3e6', forma: 'box' },
  tubo: { nome: 'Tubo / impianto', l: 300, p: 10, h: 10, z: 250, colore: '#8a9099', forma: 'cilindro' },
  auto: { nome: 'Auto', l: 180, p: 430, h: 150, colore: '#5a6b80', forma: 'box' },
  moto: { nome: 'Moto / scooter', l: 75, p: 200, h: 115, colore: '#3d4450', forma: 'box' },
  bicicletta: { nome: 'Bicicletta', l: 60, p: 175, h: 105, colore: '#2f8a4c', forma: 'box' },
  botte: { nome: 'Botte', l: 70, p: 90, h: 70, colore: '#8a5a2e', forma: 'cilindro' },
  damigiana: { nome: 'Damigiana', l: 45, p: 45, h: 60, colore: '#5c8f5a', forma: 'cilindro' },
  generico: { nome: 'Altro', l: 60, p: 60, h: 60, colore: '#9aa1a9', forma: 'box' },
};
/** Ingombro reale di un elemento dopo le inclinazioni (es. bici appesa in verticale): l, p in pianta prima della rotazione, h in altezza. */
export function dimArredo(a: { larghezza: number; profondita: number; altezza: number; rotX?: number; rotZ?: number }) {
  const dispari = (r?: number) => r === 90 || r === 270;
  // prima il fianco (asse z: scambia larghezza e altezza), poi il ribaltamento (asse x: scambia altezza e profondità)
  let l = a.larghezza, h = a.altezza, p = a.profondita;
  if (dispari(a.rotZ)) [l, h] = [h, l];
  if (dispari(a.rotX)) [h, p] = [p, h];
  return { l, p, h };
}
export function improntaArredo(a: { larghezza: number; profondita: number; altezza: number; rotazione: number; rotX?: number; rotZ?: number }) {
  const d = dimArredo(a);
  return improntaDi(d.l, d.p, a.rotazione);
}

export function improntaDi(l: number, p: number, r = 0) {
  return r === 90 || r === 270 ? { w: p, h: l } : { w: l, h: p };
}

/** Materiali adatti a ogni forma (per il modulo della scatola). */
export const MATERIALI_PER_FORMA: Record<string, MaterialeScatola[]> = {
  scatola: ['cartone', 'plastica', 'plastica trasparente', 'legno', 'metallo'],
  cassetta: ['plastica', 'legno', 'metallo', 'cartone'],
  cilindro: ['cartone', 'plastica', 'plastica trasparente', 'metallo', 'legno'],
  valigetta: ['plastica', 'metallo', 'legno'],
  sacco: ['tela', 'plastica'],
};
export const NOME_MATERIALE: Record<string, Partial<Record<MaterialeScatola, string>>> = {
  scatola: { cartone: 'Cartone', plastica: 'Plastica con coperchio', 'plastica trasparente': 'Plastica trasparente', legno: 'Legno', metallo: 'Metallo' },
  cassetta: { plastica: 'Plastica (a griglia)', legno: 'Legno (a listelli)', metallo: 'Rete metallica', cartone: 'Cartone (vassoio)' },
  cilindro: { cartone: 'Fusto di cartone', plastica: 'Secchio / bidone', 'plastica trasparente': 'Barattolo trasparente', metallo: 'Fusto di metallo', legno: 'Botte di legno' },
  valigetta: { plastica: 'Plastica rigida', metallo: 'Alluminio', legno: 'Legno' },
  sacco: { tela: 'Tela', plastica: 'Plastica' },
};


/** La tavolozza dei colori, la stessa per scatole, oggetti, mobili ed elementi. */
export const COLORI = ['#c23a2b', '#d4572a', '#e0a81f', '#3a8a4c', '#2a8a8a', '#2b6cb0', '#6b4bb0', '#8a5a3a', '#b58350', '#9aa1a9', '#3a3d44', '#e8e6e0'];
/** Colori di ripiego per gli oggetti senza colore scelto (sempre lo stesso per quell'oggetto). */
export const COLORI_OGGETTO = ['#c23a2b', '#2b6cb0', '#e0a81f', '#3a8a4c', '#6b4bb0', '#d4572a', '#2a8a8a', '#3a3d44'];
