// Attrezzi per costruire i modelli dettagliati degli oggetti (misure in cm; x = destra, y = su, z = davanti).
// Ogni modello è una funzione che aggiunge pezzi a un Kit; alla fine i pezzi con lo stesso materiale diventano
// una mesh sola (poche chiamate di disegno anche con centinaia di pezzi) e la geometria si riusa per tutte le copie.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ETICHETTE } from './etichette';

type V3 = [number, number, number];
type Asse = 'x' | 'y' | 'z';
export interface Rot { rx?: number; ry?: number; rz?: number }
const RAD = Math.PI / 180;

// ---- materiali -----------------------------------------------------------------------------------------------
/** c: colore ('P' = quello dell'oggetto, 'P2' = più scuro); r ruvidità; m metallo; op opacità; t trama; env riflessi */
interface Mat { c: string; r: number; m?: number; op?: number; t?: Trama; env?: number; em?: string }
type Trama = 'legno' | 'corteccia' | 'paglia' | 'vimini' | 'tela' | 'foglie' | 'cotto' | 'rete' | 'zinco' | 'ceppo';
const MATERIALI: Record<string, Mat> = {
  P: { c: 'P', r: 0.34, env: 0.7 }, Pm: { c: 'P', r: 0.62 }, P2: { c: 'P2', r: 0.5 }, Pmet: { c: 'P', r: 0.24, m: 0.35, env: 1 },
  Pw: { c: 'P', r: 0.72, t: 'legno' }, Pc: { c: 'P', r: 0.95, t: 'corteccia' }, Pt: { c: 'P', r: 0.92, t: 'tela' }, Pp: { c: 'P', r: 0.95, t: 'paglia' },
  Pv: { c: 'P', r: 0.85, t: 'vimini' }, Pk: { c: 'P', r: 0.9, t: 'cotto' }, Pr: { c: 'P', r: 0.6, t: 'rete' }, PT: { c: 'P', r: 0.08, op: 0.55, env: 1.2 },
  Pfoglia: { c: 'P', r: 0.85, t: 'foglie' }, strisceP: { c: 'P', r: 0.92, t: 'tela' }, azzurro: { c: '#9cc3dc', r: 0.8, t: 'tela' },
  Pi: { c: 'P', r: 0.36, m: 0.45, env: 1.5 },
  legno: { c: '#b98a58', r: 0.68, t: 'legno' }, legnos: { c: '#7d5835', r: 0.75, t: 'legno' }, legnoc: { c: '#dcb988', r: 0.7, t: 'legno' }, ceppo: { c: '#d9b27c', r: 0.85, t: 'ceppo' },
  vinaccia: { c: '#4a1626', r: 0.5 }, uva: { c: '#3d2148', r: 0.35 }, rossov: { c: '#5e1420', r: 0.3 }, sughero: { c: '#b98a5c', r: 0.9, t: 'cotto' }, biancot: { c: '#eef0ec', r: 0.4, op: 0.9 }, Pv2: { c: '#b88f52', r: 0.85, t: 'vimini' },
  corteccia: { c: '#7a5a3e', r: 0.95, t: 'corteccia' }, vimini: { c: '#c09a5e', r: 0.85, t: 'vimini' }, paglia: { c: '#d9c27c', r: 0.95, t: 'paglia' },
  cromo: { c: '#e2e5e8', r: 0.12, m: 1, env: 1.5 }, acciaio: { c: '#bfc4c9', r: 0.3, m: 0.9, env: 1.3 }, alu: { c: '#c9cdd1', r: 0.45, m: 0.8, env: 1.2 },
  ferro: { c: '#6c7178', r: 0.42, m: 0.75, env: 1.1 }, ferros: { c: '#43474d', r: 0.5, m: 0.6 }, zinco: { c: '#aab1b6', r: 0.45, m: 0.6, t: 'zinco', env: 1.1 }, ottone: { c: '#c79b3b', r: 0.3, m: 0.9, env: 1.3 }, rame: { c: '#bb6f42', r: 0.3, m: 0.9, env: 1.3 },
  nero: { c: '#202124', r: 0.5 }, nerol: { c: '#15161a', r: 0.18, env: 1 }, plastica: { c: '#2b2d31', r: 0.68 }, gomma: { c: '#1f2022', r: 0.92 }, grigio: { c: '#8f959c', r: 0.55 }, grigioc: { c: '#c9cccf', r: 0.5 }, grigios: { c: '#4b4f55', r: 0.6 },
  bianco: { c: '#f3f3f0', r: 0.35, env: 0.7 }, biancom: { c: '#eceae4', r: 0.75 }, panna: { c: '#e6ddc6', r: 0.7 }, rosso: { c: '#c52f24', r: 0.38 }, verde: { c: '#2f8a4a', r: 0.45 }, giallo: { c: '#e9b11f', r: 0.42 }, arancio: { c: '#e0621f', r: 0.42 }, blu: { c: '#2566b3', r: 0.4 },
  marrone: { c: '#5b3d28', r: 0.7 }, terra: { c: '#4a3626', r: 1, t: 'cotto' }, pelle: { c: '#1d1c1e', r: 0.55 }, tela: { c: '#c9b994', r: 0.95, t: 'tela' }, cotto: { c: '#c0673a', r: 0.9, t: 'cotto' }, jeans: { c: '#4a6d98', r: 0.95, t: 'tela' }, cartone: { c: '#b98f5e', r: 0.92, t: 'cotto' }, foglia: { c: '#4d7d3b', r: 0.85, t: 'foglie' }, fogliac: { c: '#6d9c4a', r: 0.8, t: 'foglie' },
  vetro: { c: '#cfe0e6', r: 0.05, op: 0.36, env: 1.6 }, vetros: { c: '#1b2329', r: 0.06, env: 1.4 }, vetrov: { c: '#2f5a36', r: 0.08, op: 0.8, env: 1.4 }, bottiglia: { c: '#25301f', r: 0.1, env: 1.3 }, birra: { c: '#5c3413', r: 0.1, env: 1.2 }, pet: { c: '#bfe0ee', r: 0.08, op: 0.42, env: 1.4 }, film: { c: '#eef4f6', r: 0.12, op: 0.32, env: 1.4 },
  acqua: { c: '#7fb0c4', r: 0.06, env: 1.4 }, specchio: { c: '#dfe7ea', r: 0.03, m: 1, env: 1.5 }, faro: { c: '#f4f6f4', r: 0.08, m: 0.4, env: 1.6 }, stop: { c: '#b5161a', r: 0.15, env: 1 }, freccia: { c: '#ec8a1c', r: 0.18, env: 1 }, led: { c: '#7de08a', r: 0.4, em: '#3fae52' }, fuoco: { c: '#f08a2c', r: 0.5, em: '#d8641a' }, cemento: { c: '#b4aea4', r: 0.95, t: 'cotto' },
};

const trame = new Map<Trama, THREE.Texture>();
function caso(s: number) { let x = s % 2147483647 || 7; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }
/** Trame in scala di grigi (il colore lo dà il materiale), ripetibili. */
function trama(t: Trama) {
  let x = trame.get(t);
  if (x) return x;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d')!, rnd = caso(t.length * 7919 + t.charCodeAt(0));
  const riga = (x0: number, y0: number, x1: number, y1: number, col: string, a: number, w: number) => { g.strokeStyle = col; g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  g.fillStyle = t === 'rete' ? 'rgba(0,0,0,0)' : '#e9e9e9'; g.fillRect(0, 0, N, N);
  if (t === 'legno') {
    for (let i = 0; i < 90; i++) {
      const x0 = rnd() * N, f = 1 + Math.floor(rnd() * 2), a = 1 + rnd() * 4, ph = rnd() * 6;
      for (const dx of [-N, 0, N]) { g.strokeStyle = rnd() > 0.35 ? '#7a7a7a' : '#ffffff'; g.globalAlpha = 0.1 + rnd() * 0.28; g.lineWidth = 0.6 + rnd() * 2.4; g.beginPath(); for (let y = 0; y <= N; y += 8) g.lineTo(x0 + dx + Math.sin((y / N) * Math.PI * 2 * f + ph) * a, y); g.stroke(); }
    }
    for (let i = 0; i < 2; i++) { const x0 = 40 + rnd() * 170, y0 = 40 + rnd() * 170; for (let r = 9; r > 1; r -= 2) { g.globalAlpha = 0.25; g.strokeStyle = '#4c4c4c'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x0, y0, r * 0.7, r * 1.6, 0, 0, 7); g.stroke(); } }
  } else if (t === 'corteccia') {
    g.fillStyle = '#b5b5b5'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 420; i++) { const x0 = rnd() * N, y0 = rnd() * N, l = 12 + rnd() * 46; riga(x0, y0, x0 + (rnd() - 0.5) * 12, y0 + l, rnd() > 0.45 ? '#3a3a3a' : '#f4f4f4', 0.18 + rnd() * 0.4, 1 + rnd() * 4); }
  } else if (t === 'paglia') {
    g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 1500; i++) { const x0 = rnd() * N, y0 = rnd() * N, a = (rnd() - 0.5) * 1.3, l = 14 + rnd() * 34; riga(x0, y0, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l, rnd() > 0.45 ? '#ffffff' : '#5c5c5c', 0.25 + rnd() * 0.45, 0.8 + rnd() * 1.6); }
  } else if (t === 'vimini') {
    g.fillStyle = '#6f6f6f'; g.fillRect(0, 0, N, N);
    const R = 16; for (let j = 0; j < N / R; j++) for (let i = 0; i < N / 32; i++) { const x0 = i * 32 + (j % 2) * 16; for (const dx of [0, -N]) { const gr = g.createLinearGradient(0, j * R, 0, j * R + R); gr.addColorStop(0, '#8f8f8f'); gr.addColorStop(0.45, '#ffffff'); gr.addColorStop(1, '#6a6a6a'); g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.ellipse(x0 + 16 + dx, j * R + R / 2, 15.5, 7, 0, 0, 7); g.fill(); } }
  } else if (t === 'tela') {
    for (let i = 0; i < N; i += 4) { riga(i, 0, i, N, i % 8 ? '#9a9a9a' : '#ffffff', 0.32, 2); riga(0, i, N, i, i % 8 ? '#ffffff' : '#9a9a9a', 0.32, 2); }
  } else if (t === 'foglie') {
    g.fillStyle = '#6d6d6d'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 700; i++) { const v = 110 + Math.floor(rnd() * 145); g.globalAlpha = 0.9; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(rnd() * N, rnd() * N, 3 + rnd() * 4, 8 + rnd() * 7, rnd() * 6.3, 0, 7); g.fill(); }
  } else if (t === 'cotto') {
    for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.18 * rnd(); g.fillStyle = rnd() > 0.5 ? '#000' : '#fff'; g.beginPath(); g.arc(rnd() * N, rnd() * N, 0.5 + rnd() * 2, 0, 7); g.fill(); }
  } else if (t === 'zinco') {
    for (let i = 0; i < 160; i++) { const v = 190 + Math.floor(rnd() * 65); g.globalAlpha = 0.55; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); const x0 = rnd() * N, y0 = rnd() * N; for (let k = 0; k < 6; k++) g.lineTo(x0 + (rnd() - 0.5) * 60, y0 + (rnd() - 0.5) * 60); g.fill(); }
  } else if (t === 'ceppo') {
    g.fillStyle = '#dedede'; g.fillRect(0, 0, N, N);
    for (let r = 4; r < 180; r += 5 + rnd() * 3) { g.globalAlpha = 0.22 + rnd() * 0.25; g.strokeStyle = '#6a6a6a'; g.lineWidth = 1 + rnd() * 1.6; g.beginPath(); g.ellipse(128 + rnd() * 2, 128, r, r * (0.95 + rnd() * 0.08), 0, 0, 7); g.stroke(); }
    for (let i = 0; i < 7; i++) { const a = rnd() * 6.3; riga(128, 128, 128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120, '#4a4a4a', 0.4, 1.4); }
  } else if (t === 'rete') {
    g.clearRect(0, 0, N, N);
    for (let i = 0; i <= N; i += 32) { riga(i, 0, i, N, '#ffffff', 1, 5); riga(0, i, N, i, '#ffffff', 1, 5); }
  }
  g.globalAlpha = 1;
  x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4;
  trame.set(t, x);
  return x;
}
/** Quanti cm copre una ripetizione della trama. */
const PASSO: Record<Trama, number> = { legno: 22, corteccia: 26, paglia: 34, vimini: 22, tela: 14, foglie: 34, cotto: 40, rete: 16, zinco: 45, ceppo: 0 };

/** Riflessi: una stanza chiara con finestre, disegnata a mano (nessun file da scaricare). */
let ambiente: THREE.Texture | undefined;
export function riflessi() {
  if (ambiente) return ambiente;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!, v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, '#f2f3f4'); v.addColorStop(0.42, '#b9bbbd'); v.addColorStop(0.5, '#8b8882'); v.addColorStop(0.56, '#6f6a62'); v.addColorStop(1, '#4d4942');
  g.fillStyle = v; g.fillRect(0, 0, 512, 256);
  g.filter = 'blur(3px)'; g.fillStyle = '#ffffff';
  for (const x0 of [30, 160, 290, 420]) { g.fillRect(x0, 52, 58, 46); g.fillStyle = '#55555560'; g.fillRect(x0 + 27, 52, 3, 46); g.fillStyle = '#ffffff'; }
  g.fillRect(90, 6, 120, 16); g.fillRect(330, 6, 120, 16);
  g.fillStyle = '#3c3a3680'; g.fillRect(100, 100, 40, 30); g.fillRect(236, 88, 34, 42); g.fillRect(366, 104, 38, 26);
  ambiente = new THREE.CanvasTexture(c); ambiente.colorSpace = THREE.SRGBColorSpace; ambiente.mapping = THREE.EquirectangularReflectionMapping;
  return ambiente;
}
const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function materiale(k: string, colore: string): THREE.MeshStandardMaterial {
  const et = k.startsWith('@') ? k.slice(1) : undefined;
  const d: Mat = et ? { c: '#ffffff', r: 0.45 } : MATERIALI[k] ?? { c: k.startsWith('#') ? k : '#999999', r: 0.5 };
  const suo = d.c === 'P' || d.c === 'P2';
  const kk = suo || et ? `${k}|${colore}` : k;
  let x = matCache.get(kk);
  if (x) return x;
  const col = new THREE.Color(suo ? colore : d.c); if (d.c === 'P2') col.multiplyScalar(0.5);
  const op = d.op ?? 1;
  x = new THREE.MeshStandardMaterial({ color: col, roughness: d.r, metalness: d.m ?? 0, transparent: op < 1, opacity: op, depthWrite: op >= 1, envMap: riflessi(), envMapIntensity: (d.env ?? 0.5) * 0.75 });
  if (d.em) { x.emissive = new THREE.Color(d.em); x.emissiveIntensity = 0.6; }
  if (d.t) { x.map = trama(d.t); if (d.t !== 'rete' && d.t !== 'zinco') { x.bumpMap = x.map; x.bumpScale = d.t === 'corteccia' || d.t === 'foglie' || d.t === 'vimini' ? 3 : d.t === 'cotto' ? 0.25 : 1; } if (d.t === 'rete') { x.alphaTest = 0.4; x.side = THREE.DoubleSide; } }
  if (et) {
    const e = ETICHETTE[et], c = document.createElement('canvas'); c.width = e.w; c.height = e.h; e.disegna(c.getContext('2d')!, e.w, e.h, colore);
    x.map = new THREE.CanvasTexture(c); x.map.colorSpace = THREE.SRGBColorSpace; x.map.anisotropy = 4; x.roughness = e.r ?? 0.45;
    if (e.buchi) { x.alphaTest = 0.5; }
    x.polygonOffset = true; x.polygonOffsetFactor = -1; x.polygonOffsetUnits = -1;
  }
  matCache.set(kk, x);
  return x;
}

// ---- profili ---------------------------------------------------------------------------------------------------
/** Sagoma da una stringa tipo SVG (M L Q C Z, coordinate assolute, y verso l'alto). */
export function sagoma(d: string, buchi: string[] = []) {
  const s = new THREE.Shape(); traccia(s, d);
  for (const b of buchi) { const p = new THREE.Path(); traccia(p, b); s.holes.push(p); }
  return s;
}
function traccia(p: THREE.Path, d: string) {
  for (const [, c, a] of d.matchAll(/([MLQCZO])([^MLQCZO]*)/g)) {
    const n = a.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (c === 'M') p.moveTo(n[0], n[1]);
    else if (c === 'L') for (let i = 0; i < n.length; i += 2) p.lineTo(n[i], n[i + 1]);
    else if (c === 'Q') for (let i = 0; i < n.length; i += 4) p.quadraticCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3]);
    else if (c === 'C') for (let i = 0; i < n.length; i += 6) p.bezierCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3], n[i + 4], n[i + 5]);
    else if (c === 'O') p.absarc(n[0], n[1], n[2], 0, Math.PI * 2, true); // cerchio
    else p.closePath();
  }
}
/** Sezione di un corpo sfumato: posizione lungo l'asse, larghezza, altezza, centro (x, y), squadratura (2 = ovale, 6 = quasi rettangolo). */
export type Sez = [pos: number, w: number, h: number, cy?: number, e?: number, cx?: number];

export class Kit {
  private pezzi = new Map<string, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();

  /** Aggiunge un gruppo di pezzi spostato e girato. */
  in(x: number, y: number, z: number, r: Rot & { s?: number; sx?: number }, f: () => void) {
    const prima = this.m.clone();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r.rx ?? 0) * RAD, (r.ry ?? 0) * RAD, (r.rz ?? 0) * RAD));
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3((r.sx ?? 1) * (r.s ?? 1), r.s ?? 1, r.s ?? 1)));
    f(); this.m = prima;
  }
  /** Ripete a specchio (sinistra e destra). */
  spec(f: (s: 1 | -1) => void) { f(-1); f(1); }

  geo(g: THREE.BufferGeometry, mat: string, x = 0, y = 0, z = 0, r: Rot = {}) {
    const t = MATERIALI[mat]?.t;
    if (t) g = this.uv(g, t);
    else if (!g.index) { const n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)); }
    if (t && !g.index) { const n = g.attributes.position.count; g.setIndex(Array.from({ length: n }, (_, i) => i)); }
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r.rx ?? 0) * RAD, (r.ry ?? 0) * RAD, (r.rz ?? 0) * RAD));
    g.applyMatrix4(this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1))));
    if (this.m.determinant() < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, a); } }
    g.morphAttributes = {}; for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    g.clearGroups();
    const l = this.pezzi.get(mat); if (l) l.push(g); else this.pezzi.set(mat, [g]);
  }
  /** Coordinate della trama in cm, faccia per faccia; il legno segue sempre la lunghezza del pezzo. */
  private uv(g0: THREE.BufferGeometry, t: Trama) {
    const g = g0.index ? g0.toNonIndexed() : g0; g.computeBoundingBox();
    const d = g.boundingBox!.getSize(new THREE.Vector3()), c = g.boundingBox!.getCenter(new THREE.Vector3());
    const lungo = d.x >= d.y && d.x >= d.z ? 0 : d.y >= d.z ? 1 : 2;
    const p = g.attributes.position, u = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), e = new THREE.Vector3(), n = new THREE.Vector3();
    const pp = PASSO[t], sf = ((d.x * 13 + d.y * 7 + d.z * 3) % 97) / 97;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); e.fromBufferAttribute(p, i + 2);
      n.copy(b).sub(a).cross(e.clone().sub(a));
      const nx = Math.abs(n.x), ny = Math.abs(n.y), nz = Math.abs(n.z), asse = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
      const [q, w] = asse === 0 ? [2, 1] : asse === 1 ? [0, 2] : [0, 1];
      const scambia = (t === 'legno' || t === 'corteccia') && q === lungo;
      [a, b, e].forEach((v, j) => {
        let U: number, W: number;
        if (t === 'ceppo') { U = 0.5 + (v.getComponent(q) - c.getComponent(q)) / d.getComponent(q); W = 0.5 + (v.getComponent(w) - c.getComponent(w)) / d.getComponent(w); }
        else { U = v.getComponent(q) / pp + sf; W = v.getComponent(w) / pp / (t === 'legno' ? 3 : 1) + sf; if (scambia) { const k = v.getComponent(q) / pp / (t === 'legno' ? 3 : 1); U = v.getComponent(w) / pp + sf; W = k + sf; } }
        u[(i + j) * 2] = U; u[(i + j) * 2 + 1] = W;
      });
    }
    g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    return g;
  }

  /** Blocco con spigoli smussati (r = raggio, 0 = vivo). */
  b(w: number, h: number, d: number, x: number, y: number, z: number, mat = 'P', o: Rot & { r?: number; s?: number } = {}) {
    const mn = Math.min(w, h, d), r = Math.min(o.r ?? Math.min(mn * 0.12, 1.2), mn / 2 - 0.001);
    this.geo(r < 0.12 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, o.s ?? (r > 3 ? 4 : r > 0.8 ? 2 : 1), r), mat, x, y, z, o);
  }
  /** Solido di rotazione: profilo [raggio, altezza]; gli spigoli netti restano netti. */
  giro(prof: [number, number][], mat = 'P', x = 0, y = 0, z = 0, o: Rot & { ax?: Asse; n?: number; dz?: number; arco?: number } = {}) {
    const N = o.n ?? 28, arco = (o.arco ?? 360) * RAD, tratti: [number, number][][] = [[prof[0]]];
    for (let i = 1; i < prof.length; i++) {
      tratti[tratti.length - 1].push(prof[i]);
      if (i < prof.length - 1) {
        const a = Math.atan2(prof[i][1] - prof[i - 1][1], prof[i][0] - prof[i - 1][0]), b = Math.atan2(prof[i + 1][1] - prof[i][1], prof[i + 1][0] - prof[i][0]);
        let df = Math.abs(a - b); if (df > Math.PI) df = 2 * Math.PI - df;
        if (df > 0.62) tratti.push([prof[i]]);
      }
    }
    for (const t of tratti) {
      if (t.length < 2) continue;
      const g = new THREE.LatheGeometry(t.map(([a, b]) => new THREE.Vector2(Math.max(0, a), b)), N, 0, arco);
      if (o.dz) g.scale(1, 1, o.dz);
      if (o.ax === 'x') g.rotateZ(-Math.PI / 2); else if (o.ax === 'z') g.rotateX(Math.PI / 2);
      this.geo(g, mat, x, y, z, o);
    }
  }
  /** Cilindro (centrato), bordi leggermente smussati; r2 = raggio in alto. */
  c(r: number, h: number, x: number, y: number, z: number, mat = 'P', o: Rot & { ax?: Asse; r2?: number; n?: number; sm?: number; dz?: number } = {}) {
    const r2 = o.r2 ?? r, s = o.sm ?? (r < 0.9 ? 0 : Math.min(r * 0.08, h * 0.15, 0.6));
    const n = o.n ?? (r < 0.6 ? 6 : r < 2 ? 10 : r < 5 ? 16 : r < 14 ? 24 : 36);
    this.giro(s ? [[0, -h / 2], [r - s, -h / 2], [r, -h / 2 + s], [r2, h / 2 - s], [r2 - s, h / 2], [0, h / 2]] : [[0, -h / 2], [r, -h / 2], [r2, h / 2], [0, h / 2]], mat, x, y, z, { ...o, n });
  }
  /** Ellissoide. */
  s(w: number, h: number, d: number, x: number, y: number, z: number, mat = 'P', o: Rot & { n?: number } = {}) {
    const n = o.n ?? (Math.max(w, h, d) < 5 ? 10 : 24); this.geo(new THREE.SphereGeometry(0.5, n, Math.round(n * 0.7)).scale(w, h, d), mat, x, y, z, o);
  }
  /** Anello (R al centro del tubo). ax = asse attorno a cui gira. */
  o(R: number, r: number, x: number, y: number, z: number, mat = 'nero', ax: Asse = 'z', o: Rot & { arco?: number; n?: number; m?: number } = {}) {
    const g = new THREE.TorusGeometry(R, r, o.m ?? (r < 0.8 ? 5 : 8), o.n ?? (R < 5 ? 16 : 36), (o.arco ?? 360) * RAD);
    if (ax === 'x') g.rotateY(Math.PI / 2); else if (ax === 'y') g.rotateX(Math.PI / 2);
    this.geo(g, mat, x, y, z, o);
  }
  /** Tubo che segue dei punti: ang = raggio delle pieghe (0 = curva morbida che passa per i punti). */
  t(pts: V3[], r: number, mat = 'ferro', o: { ang?: number; chiuso?: boolean; n?: number; r2?: number; piatto?: number } = {}) {
    let P = pts.map((p) => new THREE.Vector3(...p));
    if (o.ang) {
      const q: THREE.Vector3[] = [], n = P.length;
      for (let i = 0; i < n; i++) {
        if (!o.chiuso && (i === 0 || i === n - 1)) { q.push(P[i]); continue; }
        const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n];
        const u = a.clone().sub(b), v = c.clone().sub(b), k = Math.min(o.ang, u.length() / 2.05, v.length() / 2.05);
        const A = b.clone().addScaledVector(u.normalize(), k), C = b.clone().addScaledVector(v.normalize(), k);
        for (let j = 0; j <= 5; j++) { const s = j / 5; q.push(A.clone().multiplyScalar((1 - s) ** 2).addScaledVector(b, 2 * s * (1 - s)).addScaledVector(C, s * s)); }
      }
      P = q; if (o.chiuso) P.push(P[0].clone());
    } else if (P.length > 2) { const cu = new THREE.CatmullRomCurve3(P, o.chiuso, 'centripetal'); P = cu.getPoints((P.length - (o.chiuso ? 0 : 1)) * 7); }
    const M = o.n ?? (r < 0.5 ? 5 : r < 1.2 ? 7 : r < 3 ? 10 : 16), pos: number[] = [], nor: number[] = [], ix: number[] = [];
    const T = P.map((_, i) => P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
    let N = Math.abs(T[0].y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    P.forEach((p, i) => {
      N = N.clone().addScaledVector(T[i], -N.dot(T[i])); if (N.lengthSq() < 1e-6) N.set(1, 0, 0.01); N.normalize();
      const B = T[i].clone().cross(N), rr = o.r2 !== undefined ? r + (o.r2 - r) * (i / (P.length - 1)) : r;
      for (let j = 0; j < M; j++) { const a = (j / M) * Math.PI * 2, d = N.clone().multiplyScalar(Math.cos(a) * (o.piatto ?? 1)).addScaledVector(B, Math.sin(a)); pos.push(p.x + d.x * rr, p.y + d.y * rr, p.z + d.z * rr); d.normalize(); nor.push(d.x, d.y, d.z); }
      if (i) for (let j = 0; j < M; j++) { const a = (i - 1) * M + j, b = (i - 1) * M + ((j + 1) % M); ix.push(a, b, a + M, b, b + M, a + M); }
    });
    if (!o.chiuso) for (const [i, s] of [[0, -1], [P.length - 1, 1]] as const) {
      const c = pos.length / 3; pos.push(P[i].x, P[i].y, P[i].z); nor.push(T[i].x * s, T[i].y * s, T[i].z * s);
      for (let j = 0; j < M; j++) { const k = (i * M + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); nor.push(T[i].x * s, T[i].y * s, T[i].z * s); }
      for (let j = 0; j < M; j++) { const a = c + 1 + j, b = c + 1 + ((j + 1) % M); if (s > 0) ix.push(c, a, b); else ix.push(c, b, a); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix);
    this.geo(g, mat);
  }
  /** Lamiera/pezzo sagomato: profilo estruso di «sp» cm, centrato. ax 'z' = visto di fronte (x,y); 'x' = visto di fianco (z,y); 'y' = visto da sopra (x,z). */
  e(d: string, sp: number, x: number, y: number, z: number, mat = 'P', o: Rot & { ax?: Asse; sm?: number; buchi?: string[]; n?: number; liscio?: boolean } = {}) {
    const sm = Math.min(o.sm ?? Math.min(sp * 0.2, 0.5), sp / 2 - 0.01), con = sm > 0.05;
    const g = new THREE.ExtrudeGeometry(sagoma(d, o.buchi), { depth: sp - (con ? sm * 2 : 0), bevelEnabled: con, bevelSize: sm, bevelThickness: sm, bevelOffset: -sm, bevelSegments: sm > 1.5 ? 4 : sm > 0.5 ? 2 : 1, curveSegments: o.n ?? 10 });
    g.translate(0, 0, -(sp - (con ? sm * 2 : 0)) / 2);
    if (o.ax === 'x') g.rotateY(-Math.PI / 2); else if (o.ax === 'y') g.rotateX(Math.PI / 2);
    this.geo(/[QCO]/.test(d + (o.buchi ?? '')) || sm > 0.8 || o.liscio ? liscia(g) : g, mat, x, y, z, o);
  }
  /** Corpo sfumato tra più sezioni (serbatoi, carrozzerie, selle, impugnature). ax: asse lungo cui stanno le sezioni. */
  l(sez: Sez[], mat = 'P', x = 0, y = 0, z = 0, o: Rot & { ax?: Asse; n?: number; sub?: number; ret?: boolean; /** senza coperchio in cima */ aperto?: boolean; /** solo l'interno (pareti viste da dentro e fondo) */ dentro?: boolean } = {}) {
    const N = o.n ?? 28, S = o.ret ? 1 : o.sub ?? 5, R: number[][] = [];
    const f = sez.map(([p, w, h, cy = 0, e = 3, cx = 0]) => [p, w, h, o.ax === 'y' ? -cy : cy, e, o.ax === 'x' ? -cx : cx]);
    for (let i = 0; i < f.length - 1; i++) for (let j = 0; j < S; j++) {
      const s = j / S, a = f[Math.max(0, i - 1)], b = f[i], c = f[i + 1], d = f[Math.min(f.length - 1, i + 2)];
      // interpolazione monotona: morbida ma senza sbordare
      R.push(b.map((_, k) => { const m = (u: number, v: number, w: number) => ((v - u) * (w - v) <= 0 ? 0 : (w - u) / 2); const m0 = m(a[k], b[k], c[k]), m1 = m(b[k], c[k], d[k]), s2 = s * s, s3 = s2 * s; return b[k] * (2 * s3 - 3 * s2 + 1) + m0 * (s3 - 2 * s2 + s) + c[k] * (3 * s2 - 2 * s3) + m1 * (s3 - s2); }));
    }
    R.push(f[f.length - 1]);
    const pos: number[] = [], ix: number[] = [];
    R.forEach(([p, w, h, cy, e, cx], i) => {
      for (let j = 0; j < N; j++) { const a = (j / N) * Math.PI * 2 + Math.PI / N, C = Math.cos(a), D = Math.sin(a); pos.push(cx + Math.sign(C) * Math.abs(C) ** (2 / e) * w / 2, cy + Math.sign(D) * Math.abs(D) ** (2 / e) * h / 2, p); }
      if (i) for (let j = 0; j < N; j++) { const a = (i - 1) * N + j, b = (i - 1) * N + ((j + 1) % N); ix.push(a, b, a + N, b, b + N, a + N); }
    });
    for (const [i, s] of o.aperto || o.dentro ? [[0, -1]] : [[0, -1], [R.length - 1, 1]]) { const c = pos.length / 3, q = R[i]; pos.push(q[5], q[3], q[0]); for (let j = 0; j < N; j++) { const k = (i * N + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); } for (let j = 0; j < N; j++) { const a = c + 1 + j, b = c + 1 + ((j + 1) % N); if (s > 0) ix.push(c, a, b); else ix.push(c, b, a); } }
    if (o.dentro) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 2]] = [ix[i + 2], ix[i]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(ix);
    if (o.ax === 'x') g.rotateY(Math.PI / 2); else if (o.ax === 'y') g.rotateX(-Math.PI / 2);
    g.computeVertexNormals(); this.geo(g, mat, x, y, z, o);
  }
  /** Etichetta / pannello disegnato (vedi etichette.ts), rivolta in avanti (+z) salvo rotazioni. */
  et(nome: string, w: number, h: number, x: number, y: number, z: number, o: Rot = {}) { this.geo(new THREE.PlaneGeometry(w, h), '@' + nome, x, y, z, o); }
  /** Etichetta avvolta su un cilindro in piedi (centro davanti), per «gradi» gradi. */
  etc(nome: string, R: number, h: number, x: number, y: number, z: number, gradi = 150, o: Rot = {}) { const a = gradi * RAD; this.geo(new THREE.CylinderGeometry(R, R, h, 24, 1, true, -a / 2, a), '@' + nome, x, y, z, o); }
  /** Viti a testa tonda lungo l'asse. */
  viti(p: V3[], ax: Asse = 'z', r = 0.7, mat = 'acciaio') { for (const [x, y, z] of p) this.c(r, 0.6, x, y, z, mat, { ax, n: 6, sm: 0 }); }

  /** Pneumatico + cerchio che rotola avanti/indietro (asse x). tipo: auto, moto, plastica, razze, trattore, raggi */
  ruota(x: number, y: number, z: number, D: number, w: number, tipo: 'auto' | 'moto' | 'plastica' | 'trattore' | 'raggi' | 'lamiera' = 'plastica', cer = 'grigioc', vert: 'x' | 'y' = 'x') {
    const R = D / 2, h = w / 2, fi = { auto: 0.66, moto: 0.74, plastica: 0.66, trattore: 0.58, raggi: 0.9, lamiera: 0.6 }[tipo], ri = R * fi, o = { ax: vert, n: D > 30 ? 40 : 26 } as const;
    this.in(x, y, z, {}, () => {
      const sc = Math.min((R - ri) * 0.35, h * 0.5);
      const batt: [number, number][] = tipo === 'auto' ? [[-0.62, 0], [-0.4, 0], [-0.36, 1], [-0.3, 1], [-0.26, 0], [-0.05, 0], [-0.03, 1], [0.03, 1], [0.05, 0], [0.26, 0], [0.3, 1], [0.36, 1], [0.4, 0], [0.62, 0]].map(([a, b]) => [R - b * Math.min(0.9, R * 0.03) - Math.abs(a) * sc * 0.3, a * w / 1.25]) : [[R - sc * 0.45, -h * 0.72], [R - sc * 0.08, -h * 0.38], [R, 0], [R - sc * 0.08, h * 0.38], [R - sc * 0.45, h * 0.72]];
      this.giro([[ri, -h * 0.7], [ri + (R - ri) * 0.18, -h * 0.92], [ri + (R - ri) * 0.5, -h], [R - sc, -h * 0.93], ...batt, [R - sc, h * 0.93], [ri + (R - ri) * 0.5, h], [ri + (R - ri) * 0.18, h * 0.92], [ri, h * 0.7]], 'gomma', 0, 0, 0, o);
      if (tipo === 'trattore') { const n = Math.round(9 + D / 13); for (let i = 0; i < n; i++) for (const s of [-1, 1]) this.in(0, 0, 0, { rx: ((i + (s > 0 ? 0.5 : 0)) / n) * 360 }, () => this.b(h * 1.05, R * 0.07, R * 0.08, s * h * 0.48, R * 0.975, 0, 'gomma', { ry: s * 35, r: 0 })); }
      const lato = (f: (s: 1 | -1) => void) => (vert === 'x' ? this.in(0, 0, 0, {}, () => { f(1); f(-1); }) : this.in(0, 0, 0, { rz: 90 }, () => { f(1); f(-1); }));
      if (tipo === 'raggi') {
        lato((s) => { if (s < 0) return; this.o(ri * 1.0, Math.max(0.5, w * 0.36), 0, 0, 0, cer, 'x', { m: 6 }); });
        this.c(Math.max(1, R * 0.05), w * 2.4, 0, 0, 0, 'acciaio', { ax: 'x' });
        const n = R > 26 ? 28 : 18; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, s = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? 0.35 : -0.35), hr = R * 0.05; this.t([[s * w, Math.cos(b) * hr, Math.sin(b) * hr], [0, Math.cos(a) * ri, Math.sin(a) * ri]], 0.11, 'cromo', { n: 3 }); }
      } else {
        this.giro([[ri * 0.93, -h * 0.72], [ri, -h * 0.76], [ri, -h * 0.66], [ri * 0.9, -h * 0.5], [ri * 0.9, h * 0.5], [ri, h * 0.66], [ri, h * 0.76], [ri * 0.93, h * 0.72], [ri * 0.86, h * 0.45], [ri * 0.86, -h * 0.45], [ri * 0.93, -h * 0.72]], cer, 0, 0, 0, o);
        if (tipo === 'lamiera' || tipo === 'trattore') lato((s) => {
          const f = s * h, verso = <T,>(q: T[]) => (s > 0 ? q.reverse() : q); this.giro(verso([[0, f * 0.25], [ri * 0.3, f * 0.28], [ri * 0.42, f * 0.5], [ri * 0.62, f * 0.5], [ri * 0.75, f * 0.2], [ri * 0.9, f * 0.2]] as [number, number][]), cer, 0, 0, 0, { ax: 'x', n: 28 });
          this.c(ri * 0.17, h * 0.7, f * 0.45, 0, 0, 'ferros', { ax: 'x' }); for (let i = 0; i < 5; i++) { const a = i * 1.2566; this.c(ri * 0.045, 1, f * 0.52, Math.cos(a) * ri * 0.5, Math.sin(a) * ri * 0.5, 'acciaio', { ax: 'x', n: 6 }); }
        });
        else lato((s) => {
          const n = tipo === 'moto' ? 6 : 5, f = s * h;
          for (let i = 0; i < n; i++) this.in(0, 0, 0, { rx: (i / n) * 360 }, () => this.e(tipo === 'plastica' ? `M${-ri * 0.13} 0L${-ri * 0.2} ${ri * 0.9}L${ri * 0.2} ${ri * 0.9}L${ri * 0.13} 0Z` : `M${-ri * 0.1} 0L${-ri * 0.24} ${ri * 0.9}L${-ri * 0.07} ${ri * 0.9}L0 ${ri * 0.35}L${ri * 0.07} ${ri * 0.9}L${ri * 0.24} ${ri * 0.9}L${ri * 0.1} 0Z`, Math.max(0.5, h * 0.22), f * 0.5, 0, 0, cer, { ax: 'x' }));
          this.c(ri * 0.26, h * 0.5, f * 0.52, 0, 0, cer, { ax: 'x' }); this.c(ri * 0.15, h * 0.3, f * 0.72, 0, 0, tipo === 'plastica' ? 'grigios' : 'ferro', { ax: 'x' });
        });
        if (tipo === 'auto') this.c(ri * 0.62, w * 0.22, 0, 0, 0, 'ferro', { ax: vert });
        if (tipo === 'plastica') this.c(ri * 0.88, w * 0.3, 0, 0, 0, 'grigios', { ax: vert });
      }
    });
  }
  /** Pallone con la sua mappa (l'unico pezzo che usa le coordinate della sfera). */
  pallone(D: number) { this.geo(new THREE.SphereGeometry(D / 2, 40, 28), '@pallone'); }
  /** Rotellina girevole da mobile/carrello. */
  rotella(x: number, z: number, D = 8, y = 0) { this.c(D / 2, D * 0.35, x, y + D / 2, z, 'gomma', { ax: 'x' }); this.c(D * 0.28, D * 0.4, x, y + D / 2, z, 'grigioc', { ax: 'x' }); this.e(`M${-D * 0.2} ${D * 0.45}L${-D * 0.35} ${D * 1.12}L${D * 0.35} ${D * 1.12}L${D * 0.2} ${D * 0.45}Z`, D * 0.55, x, y, z, 'acciaio', { ax: 'x' }); }
  /** Maniglia ad arco su due appoggi, nel piano x-y (o z-y con ax 'x'). */
  man(L: number, H: number, x: number, y: number, z: number, r = 1, mat = 'nero', ax: 'z' | 'x' | 'fronte' = 'z') {
    const q: V3[] = [[-L / 2, 0, 0], [-L / 2, H, 0], [L / 2, H, 0], [L / 2, 0, 0]];
    this.t(q.map(([a, b]) => (ax === 'x' ? [x, y + b, z + a] : ax === 'fronte' ? [x + a, y, z + b] : [x + a, y + b, z]) as V3), r, mat, { ang: Math.min(H, L / 2) * 0.8 });
  }
  /** Manico tornito di legno (o altro) da y0 a y1. */
  manico(y0: number, y1: number, r = 1.7, mat = 'legno', x = 0, z = 0) { const L = y1 - y0; this.giro([[0, 0], [r * 0.8, 0], [r * 0.95, L * 0.02], [r, L * 0.2], [r * 0.92, L * 0.6], [r * 1.02, L * 0.94], [r * 0.85, L * 0.99], [0, L]], mat, x, y0, z, { n: 14 }); }
  /** Griglia di fessure di aerazione. */
  fessure(w: number, h: number, n: number, x: number, y: number, z: number, mat = 'nero', o: Rot & { vert?: boolean } = {}) {
    this.in(x, y, z, o, () => { for (let i = 0; i < n; i++) { const p = ((i + 0.5) / n - 0.5); if (o.vert) this.b(w / n * 0.5, h, 0.5, p * w, 0, 0, mat, { r: 0 }); else this.b(w, h / n * 0.5, 0.5, 0, p * h, 0, mat, { r: 0 }); } });
  }
  /** Motorino a scoppio: cilindro alettato, serbatoio, avviamento a strappo, marmitta, filtro. */
  motore(x: number, y: number, z: number, s = 1, col = 'P') {
    this.in(x, y, z, { s }, () => {
      this.b(26, 12, 26, 0, 6, 0, 'ferros', { r: 2 }); this.c(10.5, 7, 0, 15, 0, 'plastica');
      for (let i = 0; i < 6; i++) this.b(13, 0.8, 13, 0, 12 + i * 1.7, 12, 'alu', { r: 0.2 }); this.b(10, 11, 10, 0, 16, 11, 'ferro');
      this.c(0.8, 5, 0, 23, 15, 'bianco'); this.t([[0, 25, 15], [4, 27, 14], [9, 22, 8]], 0.4, 'nero');
      this.l([[-12, 18, 8, 0, 3], [-7, 23, 11, 0, 3.4], [5, 23, 11, 0, 3.4], [10, 18, 8, 0, 3]], col, 0, 24, -4); this.c(2.6, 2.2, 5, 31, -5, 'nero', { n: 14 });
this.c(11, 6, 0, 14, -15, 'plastica', { ax: 'z' }); this.c(8, 1, 0, 14, -18.4, col, { ax: 'z' }); for (let i = 0; i < 8; i++) this.in(0, 14, -19, { rz: i * 45 }, () => this.b(1, 4.5, 0.5, 0, 5, 0, 'nero', { r: 0 })); this.c(2, 1.4, 0, 14, -19, 'nero', { ax: 'z' });
      this.b(9, 9, 13, 16, 17, 5, 'acciaio', { r: 2 }); this.fessure(7, 6, 4, 20.7, 17, 5, 'nero', { ry: 90 }); this.b(8, 9, 11, -16, 18, 5, 'plastica', { r: 2 });
      this.et('motore', 9, 4.5, 0, 24, 6.9 + 0.2, {});
    });
  }
  /** Manubrio a stegole: due tubi che salgono all'indietro, con manopole. */
  stegole(w: number, y0: number, z0: number, y1: number, z1: number, r = 1.3, mat = 'ferros', unito = false) {
    if (unito) { this.t([[-w / 2, y0, z0], [-w / 2, y1, z1], [w / 2, y1, z1], [w / 2, y0, z0]], r, mat, { ang: 7 }); this.c(r * 1.5, w * 0.66, 0, y1, z1, 'gomma', { ax: 'x' }); }
    else this.spec((s) => { this.t([[s * w * 0.3, y0, z0], [s * w / 2, y1 - 3, z1 + 14], [s * w / 2, y1, z1]], r, mat, { ang: 12 }); this.t([[s * w / 2, y1, z1 + 1], [s * w / 2, y1 + 0.2, z1 - 11]], r * 1.45, 'gomma'); this.t([[s * w / 2, y1 - 2, z1 + 2], [s * w / 2, y1 - 5, z1 - 9]], 0.5, 'nero'); });
  }

  /** Un pezzo di geometria per ogni materiale. */
  finito() {
    const out: [string, THREE.BufferGeometry][] = [];
    for (const [k, l] of this.pezzi) { const g = mergeGeometries(l); if (!g) throw new Error('pezzi non unibili: ' + k); g.computeBoundingBox(); g.computeBoundingSphere(); out.push([k, g]); }
    return out;
  }
}
/** Normali morbide sugli smussi grandi delle sagome. */
function liscia(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, m = new Map<string, THREE.Vector3[]>();
  const kk = (i: number) => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
  for (let i = 0; i < p.count; i++) { const k = kk(i), v = new THREE.Vector3().fromBufferAttribute(n, i); const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }
  const cp = n.clone();
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(n, i), s = new THREE.Vector3(); for (const u of m.get(kk(i))!) if (u.dot(v) > 0.7) s.add(u); s.normalize(); cp.setXYZ(i, s.x, s.y, s.z); }
  g.setAttribute('normal', cp); return g;
}
