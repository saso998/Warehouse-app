// Contenitori e oggetti nel 3D: ogni forma con il suo materiale "giusto", almeno a grandi linee.
//  - scatola: cartone (nastro, stencil), plastica con coperchio, plastica trasparente, legno a tavole, metallo verniciato
//  - cassetta: aperta, a listelli (legno), a griglia (plastica), a rete (metallo), vassoio di cartone
//  - cilindro: fusto di cartone, secchio/bidone di plastica, fusto di metallo con nervature, botte di legno, barattolo trasparente
//  - valigetta: cassetta degli attrezzi / valigia rigida con maniglia, chiusure e giunto
//  - sacco (con qualunque forma): carta, tela (juta) o rafia di plastica; il numero è su un cartellino davanti
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { formaOggetto, ingombroOggetto, COLORI_OGGETTO } from './geometria';
import { CATALOGO, COLORI_PEZZI, type Modello, type Parte } from './catalogo';
import { dettagliato } from './modelli/indice';
import type { MaterialeScatola, Oggetto, Scatola } from './types';

const ACCENTO = '#e8951c';
const matEvid = new THREE.MeshStandardMaterial({ color: ACCENTO, roughness: 0.5, emissive: new THREE.Color(ACCENTO), emissiveIntensity: 0.35 });
const cache = new Map<string, THREE.MeshStandardMaterial>();
/** Materiale semplice condiviso (colore, ruvidità, metallo, opacità). */
function M(colore: string, r = 0.6, met = 0, op = 1) {
  const k = `${colore}|${r}|${met}|${op}`;
  let x = cache.get(k);
  if (!x) { x = new THREE.MeshStandardMaterial({ color: colore, roughness: r, metalness: met, transparent: op < 1, opacity: op, depthWrite: op >= 1 }); cache.set(k, x); }
  return x;
}
/** Materiale con una texture (non condiviso: si libera con la scena). */
function MT(map: THREE.Texture, r = 0.7, met = 0, extra: THREE.MeshStandardMaterialParameters = {}) {
  const mt = new THREE.MeshStandardMaterial({ map, roughness: r, metalness: met, ...extra });
  mt.userData.temp = true;
  return mt;
}
function pezzo(geo: THREE.BufferGeometry, mt: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const me = new THREE.Mesh(geo, mt);
  me.position.set(x, y, z);
  me.castShadow = true; me.receiveShadow = true;
  return me;
}
const cubo = (w: number, h: number, d: number, mt: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => pezzo(new THREE.BoxGeometry(w, h, d), mt, x, y, z);
function tela(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; }
function tex(c: HTMLCanvasElement, ripeti = false) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (ripeti) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const scuro = (hex: string, f: number) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); };
const lum = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };

// ---- scatole realistiche: cartone con fibre, bordi consumati, nastro, scritte a stencil ----------------
const FONT_STENCIL = '"Allerta Stencil", "Arial Black", sans-serif';
function casuale(seme: number) { let x = (seme * 9301 + 49297) % 233280 || 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }
function puntini(g: CanvasRenderingContext2D, w: number, h: number, n: number, colori: string[], r0: number, r1: number, a: number, rnd: () => number) {
  for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.fillStyle = colori[Math.floor(rnd() * colori.length)]; g.beginPath(); g.arc(rnd() * w, rnd() * h, r0 + rnd() * (r1 - r0), 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
}
/** Superficie di cartone (o del materiale della scatola), con eventuale nastro e scritta a stencil. */
function facciaScatola(w: number, h: number, base: string, rnd: () => number, cartone: boolean, opz: { nastroGiu?: boolean; nastroOriz?: boolean; numero?: number; scritta?: string; piccolo?: boolean }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  if (cartone) {
    puntini(g, w, h, Math.round(w * h / 22), ['#7a5128', '#b98a55', '#8c5f33', '#a8794a'], 0.4, 1.4, 0.35, rnd);
    for (let i = 0; i < w / 2; i++) { g.strokeStyle = rnd() > 0.5 ? '#6b4524' : '#d2a874'; g.globalAlpha = 0.06 + rnd() * 0.08; g.lineWidth = 0.6; const y = rnd() * h; g.beginPath(); g.moveTo(rnd() * w, y); g.lineTo(rnd() * w, y + (rnd() - 0.5) * 3); g.stroke(); }
    g.globalAlpha = 1;
    puntini(g, w, h, 6, ['#5e3c1f'], w * 0.02, w * 0.07, 0.1, rnd);
  } else puntini(g, w, h, Math.round(w * h / 40), ['#00000020', '#ffffff20'], 0.4, 1.2, 0.6, rnd);
  // bordi consumati
  const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#00000030'); v.addColorStop(0.07, '#0000'); v.addColorStop(0.93, '#0000'); v.addColorStop(1, '#00000038');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  const o = g.createLinearGradient(0, 0, w, 0); o.addColorStop(0, '#00000028'); o.addColorStop(0.05, '#0000'); o.addColorStop(0.95, '#0000'); o.addColorStop(1, '#00000028');
  g.fillStyle = o; g.fillRect(0, 0, w, h);
  if (cartone && opz.nastroGiu) {
    g.fillStyle = '#d8b27a'; g.globalAlpha = 0.92; g.beginPath(); g.moveTo(w * 0.42, 0); g.lineTo(w * 0.58, 0); g.lineTo(w * 0.575, h * 0.19); g.lineTo(w * 0.59, h * 0.22); g.lineTo(w * 0.43, h * 0.215); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.globalAlpha = 0.2; g.fillRect(w * 0.435, 0, w * 0.02, h * 0.2); g.globalAlpha = 1;
  }
  if (opz.nastroOriz) {
    g.fillStyle = '#3d2612'; g.globalAlpha = 0.7; g.fillRect(0, h * 0.497, w, Math.max(2, h * 0.008));
    if (cartone) { g.fillStyle = '#d8b27a'; g.globalAlpha = 0.9; g.fillRect(0, h * 0.42, w, h * 0.16); g.fillStyle = '#fff'; g.globalAlpha = 0.2; g.fillRect(0, h * 0.43, w, h * 0.022); }
    g.globalAlpha = 1;
  }
  if (opz.numero != null) {
    // vernice spray con mascherina: bordi appena sfumati e qualche spruzzo
    const chiaro = !cartone && (() => { const n = parseInt(base.slice(1, 7), 16); return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 110; })();
    const ink = chiaro ? '#f2f2ee' : '#141416';
    g.save(); g.translate(w / 2, h / 2); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = ink; g.shadowColor = ink; g.shadowBlur = Math.max(1, w / 180); g.globalAlpha = 0.9;
    const sc = opz.piccolo ? 0.6 : 1;
    const testo = (opz.scritta ?? '').toUpperCase().slice(0, 20);
    const fn = Math.min(h * 0.42 * sc, w * 0.5);
    g.font = `${Math.round(fn)}px ${FONT_STENCIL}`;
    g.fillText(String(opz.numero), 0, testo && !opz.piccolo ? -h * 0.12 : 0);
    if (testo && !opz.piccolo) {
      let fs = Math.round(h * 0.15);
      g.font = `${fs}px ${FONT_STENCIL}`;
      while (g.measureText(testo).width > w * 0.86 && fs > 8) { fs--; g.font = `${fs}px ${FONT_STENCIL}`; }
      g.fillText(testo, 0, h * 0.24);
    }
    g.restore();
    puntini(g, w, h, Math.round(w / 3), [ink], 0.3, 1, 0.22, rnd);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let ruvidita: THREE.Texture | null = null;
function ruviditaCartone() {
  if (ruvidita) return ruvidita;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 128, 128);
  puntini(g, 128, 128, 1500, ['#ffffff', '#9a9a9a'], 0.5, 1.4, 0.5, casuale(3));
  ruvidita = new THREE.CanvasTexture(c);
  return ruvidita;
}
/** I sei materiali di una scatola (ordine di BoxGeometry: +x, -x, +y, -y, +z davanti, -z). */
function materialiScatola(s: Scatola, w: number, h: number, d: number, tondo = false): THREE.Material[] {
  const cartone = true;
  const base = s.colore && s.colore !== '#c09564' ? s.colore : ['#9a6a3c', '#a37445', '#8e6033', '#9d6e40'][s.numero % 4];
  const rnd = casuale(s.numero * 7 + 1);
  const px = (lato: number) => Math.max(64, Math.min(384, Math.round(lato * 560)));
  const nastro = cartone && s.numero % 3 !== 0;
  const fr = facciaScatola(px(w), px(h), base, rnd, cartone, { nastroGiu: nastro });
  const la = facciaScatola(px(d), px(h), base, rnd, cartone, {});
  const so = facciaScatola(px(w), px(d), base, rnd, cartone, { nastroOriz: true });
  const trasp = false;
  const mk = (map: THREE.Texture) => {
    const mt = new THREE.MeshStandardMaterial({ map, roughness: cartone ? 0.9 : 0.5, roughnessMap: cartone ? ruviditaCartone() : null, bumpMap: cartone ? ruviditaCartone() : null, bumpScale: 1, transparent: trasp, opacity: trasp ? 0.7 : 1 });
    mt.userData.temp = true;
    return mt;
  };
  if (tondo) {
    // fianco unico che gira tutto intorno, con la scritta davanti (u = 0 sul davanti)
    const giro = facciaScatola(px(Math.PI * (w + d) / 2), px(h), base, rnd, cartone, {});
    giro.wrapS = THREE.RepeatWrapping; giro.offset.x = 0.5;
    const coperchio = facciaScatola(px(w), px(d), base, rnd, cartone, {});
    return [mk(giro), mk(coperchio), mk(coperchio)];
  }
  const mLato = mk(la), mSopra = mk(so), mFronte = mk(fr);
  return [mLato, mLato, mSopra, mSopra, mFronte, mLato];
}

// ---- etichette ----------------------------------------------------------------------------------------
/** Etichetta col numero: 'carta' = cartellino color crema con occhiello; 'adesivo' = etichetta bianca bordata. */
function targa(numero: number, scritta: string | undefined, lw: number, stile: 'carta' | 'carta') {
  const lh = lw * 0.66;
  const [c, g] = tela(300, 198);
  g.fillStyle = stile === 'carta' ? '#f1ecdf' : '#fbfbf8'; g.fillRect(0, 0, 300, 198);
  g.strokeStyle = stile === 'carta' ? '#00000022' : '#1d1f2344'; g.lineWidth = stile === 'carta' ? 6 : 4; g.strokeRect(6, 6, 288, 186);
  if (stile === 'carta') { g.fillStyle = '#b9b2a2'; g.beginPath(); g.arc(150, 22, 9, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#18181a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const testo = (scritta ?? '').toUpperCase().slice(0, 16);
  g.font = `${testo ? 96 : 120}px ${FONT_STENCIL}`; g.fillText(String(numero), 150, testo ? 88 : 108);
  if (testo) { let fs = 32; g.font = `${fs}px ${FONT_STENCIL}`; while (g.measureText(testo).width > 266 && fs > 12) { fs--; g.font = `${fs}px ${FONT_STENCIL}`; } g.fillText(testo, 150, 160); }
  const fronte = MT(tex(c), 0.85);
  const bordo = M(stile === 'carta' ? '#e6e0d2' : '#f4f4f0', 0.9);
  const me = pezzo(new THREE.BoxGeometry(lw, lh, 0.002), [bordo, bordo, bordo, bordo, fronte, bordo]);
  me.userData.etichetta = true;
  return me;
}
/** Numero (e scritta) "dipinto" con mascherina su una superficie qualsiasi. */
function stencil(g: CanvasRenderingContext2D, w: number, h: number, numero: number, scritta: string | undefined, ink: string, scala = 1) {
  g.save(); g.translate(w / 2, h / 2); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = ink; g.globalAlpha = 0.88;
  const testo = (scritta ?? '').toUpperCase().slice(0, 20);
  g.font = `${Math.round(Math.min(h * 0.42, w * 0.5) * scala)}px ${FONT_STENCIL}`;
  g.fillText(String(numero), 0, testo ? -h * 0.12 : 0);
  if (testo) {
    let fs = Math.round(h * 0.15 * scala); g.font = `${fs}px ${FONT_STENCIL}`;
    while (g.measureText(testo).width > w * 0.86 && fs > 8) { fs--; g.font = `${fs}px ${FONT_STENCIL}`; }
    g.fillText(testo, 0, h * 0.24);
  }
  g.restore();
}
const px = (lato: number) => Math.max(64, Math.min(512, Math.round(lato * 600)));

// ---- legno ---------------------------------------------------------------------------------------------
/** Tavole di legno (orizzontali o verticali) con venature e fessure; facoltativo il numero a stencil. */
function tavole(w: number, h: number, base: string, n: number, verticali: boolean, seme: number, numero?: number, scritta?: string) {
  const [c, g] = tela(w, h); const rnd = casuale(seme);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const L = verticali ? w : h, passo = L / n;
  for (let i = 0; i < n; i++) {
    // ogni tavola un po' diversa di tono
    g.fillStyle = scuro(base, 0.88 + rnd() * 0.22); g.globalAlpha = 0.6;
    if (verticali) g.fillRect(i * passo, 0, passo, h); else g.fillRect(0, i * passo, w, passo);
    g.globalAlpha = 0.18; g.strokeStyle = scuro(base, 0.55); g.lineWidth = 1;
    for (let k = 0; k < 7; k++) { // venature
      g.beginPath();
      const o = i * passo + rnd() * passo;
      if (verticali) { g.moveTo(o, 0); for (let y = 0; y <= h; y += 12) g.lineTo(o + Math.sin(y / 30 + k) * 2, y); }
      else { g.moveTo(0, o); for (let x = 0; x <= w; x += 12) g.lineTo(x, o + Math.sin(x / 30 + k) * 2); }
      g.stroke();
    }
    g.globalAlpha = 0.75; g.fillStyle = scuro(base, 0.35); // fessura tra le tavole
    if (verticali) g.fillRect(i * passo, 0, Math.max(1.5, w / 160), h); else g.fillRect(0, i * passo, w, Math.max(1.5, h / 160));
  }
  g.globalAlpha = 1;
  puntini(g, w, h, Math.round(w * h / 900), [scuro(base, 0.5)], 0.6, 1.8, 0.35, rnd); // nodi e chiodi
  if (numero != null) stencil(g, w, h, numero, scritta, '#1b1a18');
  return tex(c);
}
const LEGNO = '#b58350';

// ---- plastica e metallo --------------------------------------------------------------------------------
const PLASTICHE = ['#3b6fb6', '#c23a2b', '#2f7d4a', '#e0a81f', '#4a4d55', '#e8e6e0'];
const METALLI = ['#55624f', '#8d949b', '#a8382b', '#2f4f7a'];
const colorePlastica = (s: Scatola) => (s.colore && s.colore !== '#c09564' ? s.colore : PLASTICHE[s.numero % PLASTICHE.length]);
const coloreMetallo = (s: Scatola) => (s.colore && s.colore !== '#c09564' ? s.colore : METALLI[s.numero % METALLI.length]);
/** Superficie verniciata (metallo): graffi leggeri e numero a stencil. */
function verniciata(w: number, h: number, base: string, seme: number, numero?: number, scritta?: string) {
  const [c, g] = tela(w, h); const rnd = casuale(seme);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w / 4; i++) { g.strokeStyle = rnd() > 0.5 ? '#ffffff' : '#000000'; g.globalAlpha = 0.05 + rnd() * 0.07; g.lineWidth = 0.7; const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 8); g.stroke(); }
  g.globalAlpha = 1;
  if (numero != null) stencil(g, w, h, numero, scritta, lum(base) < 120 ? '#eeeeea' : '#18181a');
  return tex(c);
}
/** Parete con buchi (cassette di plastica e di rete): mappa di trasparenza. */
function grata(w: number, h: number, tipo: 'plastica' | 'rete', maniglia: boolean) {
  const [c, g] = tela(256, 128);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#000';
  if (tipo === 'rete') {
    for (let x = 8; x < 256; x += 16) for (let y = 8; y < 120; y += 16) g.fillRect(x - 6, y - 6, 12, 12);
  } else {
    const nx = Math.max(3, Math.round(w / 0.05)), ny = 3;
    const bw = 256 / nx, bh = 70 / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      g.beginPath(); g.roundRect(i * bw + bw * 0.2, 40 + j * bh + bh * 0.2, bw * 0.6, bh * 0.6, 4); g.fill();
    }
  }
  if (maniglia) { g.beginPath(); g.roundRect(96, 12, 64, 16, 8); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  void h;
  return t;
}

// ---- geometrie di supporto -----------------------------------------------------------------------------
/** Tronco di piramide a base rettangolare (vaschette di plastica): più stretto sotto. */
function tronco(w: number, h: number, d: number, sotto = 0.93) {
  const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * sotto, 1, 4, 1).toNonIndexed();
  g.rotateY(Math.PI / 4); g.scale(w, h, d); g.computeVertexNormals();
  return g;
}
/** Anello orizzontale (bordi, nervature, cerchi delle botti) attorno a un cilindro largo w × d. */
function anello(w: number, d: number, spessore: number, y: number, mt: THREE.Material) {
  const g = new THREE.TorusGeometry(0.5, spessore, 6, 40); g.rotateX(Math.PI / 2); g.scale(w, 1, d);
  return pezzo(g, mt, 0, y, 0);
}
/** Maniglia ad arco (secchi, valigette). */
function maniglia(larghezza: number, altezza: number, spessore: number, mt: THREE.Material) {
  const g = new THREE.TorusGeometry(0.5, spessore, 6, 20, Math.PI); g.scale(larghezza, altezza * 2, larghezza);
  return pezzo(g, mt);
}

// ---- scatola (chiusa) ----------------------------------------------------------------------------------
function scatolaPlastica(s: Scatola, w: number, h: number, d: number, trasparente: boolean) {
  const g = new THREE.Group();
  const col = colorePlastica(s);
  const hl = Math.min(0.035, h * 0.14), hb = h - hl;
  const corpo = trasparente ? M('#dcebf2', 0.08, 0, 0.35) : M(col, 0.38);
  g.add(pezzo(tronco(w * 0.97, hb, d * 0.97), corpo, 0, -h / 2 + hb / 2, 0));
  if (trasparente) g.add(cubo(w * 0.8, hb * 0.55, d * 0.8, M('#7a6a58', 0.9, 0, 0.55), 0, -h / 2 + hb * 0.3, 0)); // la roba dentro, intravista
  // coperchio, un po' più largo, con il bordo
  const tinta = trasparente ? (s.colore && s.colore !== '#c09564' ? s.colore : '#3b6fb6') : scuro(col, 0.82);
  g.add(pezzo(new RoundedBoxGeometry(w, hl, d, 2, Math.min(0.008, hl / 3)), M(tinta, 0.4), 0, h / 2 - hl / 2, 0));
  // incavi delle maniglie sui fianchi
  for (const sx of [-1, 1]) g.add(cubo(0.006, hl * 0.9, d * 0.36, M(scuro(tinta, 0.6), 0.5), sx * (w * 0.485), h / 2 - hl - hl * 0.6, 0));
  const et = targa(s.numero, s.scritta, Math.min(0.15, w * 0.5), 'carta');
  et.position.set(0, -h / 2 + hb * 0.5, d * 0.485 + 0.004); et.rotation.x = -0.03;
  g.add(et);
  return g;
}
function scatolaLegno(s: Scatola, w: number, h: number, d: number) {
  const g = new THREE.Group();
  const base = s.colore && s.colore !== '#c09564' ? s.colore : LEGNO;
  const n = Math.max(2, Math.round(h / 0.09));
  const fr = MT(tavole(px(w), px(h), base, n, false, s.numero), 0.85);
  const la = MT(tavole(px(d), px(h), base, n, false, s.numero + 1), 0.85);
  const so = MT(tavole(px(w), px(d), base, Math.max(2, Math.round(d / 0.1)), true, s.numero + 2), 0.85);
  g.add(pezzo(new THREE.BoxGeometry(w * 0.98, h, d * 0.98), [la, la, so, so, fr, la]));
  // listelli d'angolo, più scuri
  const li = M(scuro(base, 0.72), 0.85), t = Math.min(0.025, w * 0.08);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cubo(t, h, t, li, sx * (w / 2 - t / 2), 0, sz * (d / 2 - t / 2)));
  cartellinoDavanti(g, s, w, h, d);
  return g;
}
function scatolaMetallo(s: Scatola, w: number, h: number, d: number) {
  const g = new THREE.Group();
  const col = coloreMetallo(s);
  const fr = MT(verniciata(px(w), px(h), col, s.numero), 0.45, 0.45);
  const la = MT(verniciata(px(d), px(h), col, s.numero + 1), 0.45, 0.45);
  const so = MT(verniciata(px(w), px(d), col, s.numero + 2), 0.45, 0.45);
  g.add(pezzo(new RoundedBoxGeometry(w * 0.98, h * 0.98, d * 0.98, 2, 0.008), [la, la, so, so, fr, la]));
  // angolari e maniglie laterali
  const ferro = M('#2b2d30', 0.4, 0.7), k = Math.min(0.03, Math.min(w, h, d) * 0.15);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) g.add(cubo(k, k, k, ferro, sx * (w / 2 - k / 2), sy * (h / 2 - k / 2), sz * (d / 2 - k / 2)));
  for (const sx of [-1, 1]) g.add(cubo(0.012, 0.016, Math.min(0.12, d * 0.4), ferro, sx * (w / 2 - 0.006), h * 0.25, 0));
  cartellinoDavanti(g, s, w, h, d);
  return g;
}

// ---- cassetta (aperta sopra) ---------------------------------------------------------------------------
function cassetta(s: Scatola, w: number, h: number, d: number) {
  const g = new THREE.Group();
  const mat = s.materiale;
  const t = 0.012;
  const fondo = (mt: THREE.Material) => g.add(cubo(w, t, d, mt, 0, -h / 2 + t / 2, 0));
  if (mat === 'legno') {
    const base = s.colore && s.colore !== '#c09564' ? s.colore : '#c99a62';
    const listello = MT(tavole(256, 64, base, 1, false, s.numero), 0.9);
    const n = 3, sh = (h * 0.8) / n, gap = (h - n * sh) / (n - 1 || 1);
    for (let i = 0; i < n; i++) {
      const y = -h / 2 + sh / 2 + i * (sh + gap);
      for (const sz of [-1, 1]) g.add(cubo(w, sh, t, listello, 0, y, sz * (d / 2 - t / 2)));
      for (const sx of [-1, 1]) g.add(cubo(t, sh, d - 2 * t, listello, sx * (w / 2 - t / 2), y, 0));
    }
    const palo = M(scuro(base, 0.75), 0.9), pt = 0.025;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cubo(pt, h, pt, palo, sx * (w / 2 - pt / 2 - t), 0, sz * (d / 2 - pt / 2 - t)));
    fondo(listello);
  } else if (mat === 'cartone') {
    // vassoio di cartone (come quelli della frutta)
    const mr = materialiScatola(s, w, h, d);
    for (const sz of [-1, 1]) g.add(cubo(w, h, t, mr[4], 0, 0, sz * (d / 2 - t / 2)));
    for (const sx of [-1, 1]) g.add(cubo(t, h, d - 2 * t, mr[0], sx * (w / 2 - t / 2), 0, 0));
    fondo(mr[2]);
  } else {
    // plastica a griglia o rete metallica: pareti con i buchi
    const rete = mat === 'metallo';
    const col = rete ? '#9aa1a8' : colorePlastica(s);
    const parete = (lungo: number, man: boolean) => {
      const mt = new THREE.MeshStandardMaterial({ color: col, roughness: rete ? 0.35 : 0.45, metalness: rete ? 0.7 : 0, alphaMap: grata(lungo, h, rete ? 'rete' : 'plastica', man), alphaTest: 0.5, side: THREE.DoubleSide });
      mt.userData.temp = true;
      return mt;
    };
    const pl = parete(w, false), pc = parete(d, !rete);
    for (const sz of [-1, 1]) g.add(cubo(w, h, t * 0.6, pl, 0, 0, sz * (d / 2 - t / 2)));
    for (const sx of [-1, 1]) g.add(cubo(t * 0.6, h, d - 2 * t, pc, sx * (w / 2 - t / 2), 0, 0));
    // bordo pieno in alto e in basso
    const bordo = M(rete ? '#7d848b' : scuro(col, 0.9), 0.45, rete ? 0.7 : 0);
    for (const y of [h / 2 - 0.008, -h / 2 + 0.008]) {
      for (const sz of [-1, 1]) g.add(cubo(w, 0.016, t, bordo, 0, y, sz * (d / 2 - t / 2)));
      for (const sx of [-1, 1]) g.add(cubo(t, 0.016, d, bordo, sx * (w / 2 - t / 2), y, 0));
    }
    fondo(bordo);
  }
  // l'interno è in ombra
  g.add(cubo(w - 2 * t - 0.004, 0.002, d - 2 * t - 0.004, M('#2a2622', 1), 0, -h / 2 + t + 0.002, 0));
  // cartellino agganciato al bordo davanti
  const et = targa(s.numero, s.scritta, Math.min(0.13, w * 0.42), 'carta');
  et.position.set(0, h * 0.12, d / 2 + 0.004);
  g.add(et);
  return g;
}

// ---- cilindro: fusto, secchio, bidone, botte, barattolo -------------------------------------------------
function cilindro(s: Scatola, w: number, h: number, d: number) {
  const g = new THREE.Group();
  const mat = s.materiale;
  const giroTex = (fn: (wp: number, hp: number) => THREE.Texture) => { const t = fn(px(Math.PI * (w + d) / 2), px(h)); t.wrapS = THREE.RepeatWrapping; t.offset.x = 0.25; return t; };
  if (mat === 'legno') {
    // botte: doghe verticali e cerchi di ferro
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) { const y = -0.5 + i / 16; pts.push(new THREE.Vector2(0.43 + 0.07 * Math.cos(Math.PI * y), y)); }
    const geo = new THREE.LatheGeometry(pts, 40); geo.scale(w, h, d);
    const base = s.colore && s.colore !== '#c09564' ? s.colore : '#9b6a3a';
    g.add(pezzo(geo, MT(giroTex((a, b) => tavole(a, b, base, 18, true, s.numero)), 0.85)));
    const fondo = new THREE.CircleGeometry(0.43, 40); fondo.rotateX(-Math.PI / 2); fondo.scale(w, 1, d);
    g.add(pezzo(fondo, M(scuro(base, 0.8), 0.9), 0, h / 2 - 0.002, 0));
    const ferro = M('#33302c', 0.5, 0.6);
    for (const y of [-0.42, -0.22, 0.22, 0.42]) { const r = 0.43 + 0.07 * Math.cos(Math.PI * y); g.add(anello(w * r * 2, d * r * 2, 0.006, y * h, ferro)); }
    cartellinoDavanti(g, s, w, h, d);
    return g;
  }
  if (mat === 'metallo') {
    // fusto: nervature e bordi
    const col = coloreMetallo(s);
    g.add(pezzo(new THREE.CylinderGeometry(0.5, 0.5, 1, 40).scale(w, h, d), [MT(giroTex((a, b) => verniciata(a, b, col, s.numero)), 0.45, 0.45), M(scuro(col, 0.85), 0.5, 0.5), M(scuro(col, 0.7), 0.5, 0.5)]));
    const bordo = M(scuro(col, 0.8), 0.4, 0.6);
    for (const y of [-h / 2 + 0.005, h / 2 - 0.005, -h / 6, h / 6]) g.add(anello(w, d, 0.008, y, bordo));
    cartellinoDavanti(g, s, w, h, d);
    return g;
  }
  if (mat === 'plastica' || mat === 'plastica trasparente') {
    const trasp = mat === 'plastica trasparente';
    const col = colorePlastica(s);
    const secchio = h < 0.45 && !trasp;
    const hl = trasp ? h * 0.12 : Math.min(0.03, h * 0.08);
    const corpo = new THREE.CylinderGeometry(0.5, secchio ? 0.42 : 0.47, 1, 40).scale(w, h - hl, d);
    g.add(pezzo(corpo, trasp ? M('#dcebf2', 0.08, 0, 0.35) : M(col, 0.4), 0, -hl / 2, 0));
    if (trasp) g.add(pezzo(new THREE.CylinderGeometry(0.4, 0.38, 1, 24).scale(w, (h - hl) * 0.6, d), M('#7a6a58', 0.9, 0, 0.55), 0, -h / 2 + (h - hl) * 0.3, 0));
    const tappo = trasp ? (s.colore && s.colore !== '#c09564' ? s.colore : '#c23a2b') : scuro(col, 0.85);
    g.add(pezzo(new THREE.CylinderGeometry(0.515, 0.515, 1, 40).scale(w, hl, d), M(tappo, 0.45), 0, h / 2 - hl / 2, 0));
    if (secchio) for (const sx of [-1, 1]) g.add(cubo(0.012, 0.025, 0.02, M(scuro(col, 0.7), 0.5), sx * (w * 0.47), h / 2 - hl - 0.02, 0)); // attacchi del manico
    const et = targa(s.numero, s.scritta, Math.min(0.14, w * 0.5), 'carta');
    et.position.set(0, -h * 0.05, d / 2 + 0.006);
    g.add(et);
    return g;
  }
  // cartone: fusto di cartone pressato con bordi di metallo
  const mr = materialiScatola(s, w, h, d, true);
  g.add(pezzo(new THREE.CylinderGeometry(0.5, 0.5, 1, 40).scale(w, h, d), mr.slice(0, 3)));
  const ferro = M('#6d7177', 0.4, 0.7);
  for (const y of [-h / 2 + 0.01, h / 2 - 0.01]) g.add(anello(w, d, 0.01, y, ferro));
  cartellinoDavanti(g, s, w, h, d);
  return g;
}

// ---- valigetta (cassetta attrezzi / valigia rigida) ----------------------------------------------------
function valigetta(s: Scatola, w: number, h: number, d: number) {
  const g = new THREE.Group();
  const mat = s.materiale;
  const col = mat === 'metallo' ? '#c3c8cd' : mat === 'legno' ? LEGNO : colorePlastica(s);
  let corpo: THREE.Material;
  if (mat === 'metallo') {
    const [c, gg] = tela(256, 256); gg.fillStyle = col; gg.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 8) { gg.fillStyle = x % 16 ? '#ffffff30' : '#00000025'; gg.fillRect(x, 0, 3, 256); } // alluminio a righe
    corpo = MT(tex(c, true), 0.35, 0.7);
  } else if (mat === 'legno') corpo = MT(tavole(256, 256, col, 3, false, s.numero), 0.8);
  else corpo = M(col, 0.5);
  const r = Math.min(w, h, d) * 0.12;
  // la maniglia sta dentro l'altezza dichiarata: il corpo è un po' più basso
  const hm = Math.min(0.04, h * 0.18), hb = h - hm, yb = -h / 2 + hb / 2;
  g.add(pezzo(new RoundedBoxGeometry(w, hb, d, 3, r), corpo, 0, yb, 0));
  // giunto tra fondo e coperchio, chiusure e maniglia
  const scuroC = M(mat === 'metallo' ? '#2b2d30' : scuro(col, 0.55), 0.5, 0.3);
  const ys = yb + hb * 0.18;
  g.add(pezzo(new RoundedBoxGeometry(w + 0.004, 0.01, d + 0.004, 1, 0.004), scuroC, 0, ys, 0));
  const cromo = M('#d6d9dd', 0.25, 0.9);
  for (const sx of [-1, 1]) g.add(cubo(Math.min(0.04, w * 0.12), 0.035, 0.012, cromo, sx * w * 0.3, ys, d / 2 + 0.004));
  const mn = maniglia(Math.min(0.13, w * 0.4), hm - 0.01, 0.009, M('#1d1f22', 0.6));
  mn.position.y = yb + hb / 2; g.add(mn);
  for (const sx of [-1, 1]) g.add(cubo(0.02, 0.012, 0.025, M('#1d1f22', 0.6), sx * Math.min(0.065, w * 0.2), yb + hb / 2 + 0.006, 0));
  const et = targa(s.numero, s.scritta, Math.min(0.12, w * 0.4), 'carta');
  et.position.set(0, yb - hb * 0.15, d / 2 + 0.003);
  g.add(et);
  return g;
}

// ---- sacchi --------------------------------------------------------------------------------------------
type FormaSacco = 'squadrato' | 'tondo' | 'sfera';
/** Profili (t dall'alto in basso → raggio R e altezza Y) dei sacchi chiusi in cima con un nodo. */
const PROFILI: Record<'tondo' | 'sfera', [number, number, number][]> = {
  tondo: [[0, 0, 1], [0.04, 0.3, 0.97], [0.08, 0.2, 0.87], [0.12, 0.17, 0.8], [0.2, 0.62, 0.66], [0.3, 0.93, 0.45], [0.4, 1, 0.2], [0.75, 1, -0.7], [0.88, 0.93, -0.95], [1, 0, -1]],
  sfera: [[0, 0, 1], [0.04, 0.26, 0.96], [0.08, 0.17, 0.86], [0.12, 0.15, 0.8], [0.22, 0.66, 0.6], [0.4, 1, 0.15], [0.6, 0.98, -0.35], [0.8, 0.76, -0.8], [0.92, 0.42, -0.97], [1, 0, -1]],
};
function profilo(tab: [number, number, number][], t: number) {
  for (let i = 1; i < tab.length; i++) {
    if (t <= tab[i][0]) {
      const [t0, r0, y0] = tab[i - 1], [t1, r1, y1] = tab[i];
      const k = (t - t0) / (t1 - t0), s = k * k * (3 - 2 * k);
      return [r0 + (r1 - r0) * s, y0 + (y1 - y0) * s];
    }
  }
  return [0, -1];
}
/** Geometria di un sacco largo w, alto h, profondo d (m), centrato. Superficie liscia con pieghe morbide
 *  (mai punte): 'squadrato' è un cuscino (sacco di cemento, di pellet), 'tondo' un sacco in piedi legato
 *  in cima, 'sfera' un fagotto legato. */
function geoSacco(w: number, h: number, d: number, tipo: FormaSacco, seme: number, rigido = false) {
  const geo = new THREE.SphereGeometry(0.5, 72, 48);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  const rnd = casuale(seme);
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    let x: number, y: number, z: number;
    if (tipo === 'squadrato') {
      // cuscino: bordi arrotondati, pancia morbida, poche onde larghe
      const e = 0.45, sp = (v: number) => Math.sign(v) * Math.abs(v) ** e;
      x = sp(n.x); y = sp(n.y); z = sp(n.z);
      const a = rigido ? 0.015 : 0.035;
      const onda = Math.sin(n.x * 4 + ph[0]) * Math.sin(n.z * 3 + ph[1]) + 0.6 * Math.sin(n.y * 5 + n.x * 2 + ph[2]);
      const t = (y + 1) / 2;
      const largo = 1 + 0.05 * (1 - t); // si "siede" un po'
      x = x * largo * (1 + a * onda); z = z * largo * (1 + a * onda); y = y * (1 + a * 0.5 * onda);
    } else {
      const th = Math.atan2(n.z, n.x), t = Math.acos(Math.max(-1, Math.min(1, n.y))) / Math.PI;
      const [R0, Y] = profilo(PROFILI[tipo], t);
      // pieghe: arricciate sotto il nodo, appena accennate sul corpo
      const arricciato = t < 0.3 ? 1 - t / 0.3 : 0;
      const A = (rigido ? 0.5 : 1) * (0.11 * arricciato + 0.025);
      const R = R0 * (1 + A * (0.6 * Math.sin(9 * th + ph[0]) + 0.4 * Math.sin(5 * th + ph[1])) + 0.03 * Math.sin(2 * th + ph[2]) * (1 - arricciato));
      x = R * Math.cos(th); z = R * Math.sin(th); y = Y;
    }
    pos.setXYZ(i, x, y, z);
  }
  // esattamente dentro l'ingombro dichiarato (altrimenti "tocca" le cose vicine)
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, c = bb.getCenter(new THREE.Vector3()), dim = bb.getSize(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  geo.scale(w / dim.x, h / dim.y, d / dim.z);
  geo.computeVertexNormals();
  return geo;
}
/** Materiale di un sacco: carta (kraft, liscia, con una fascia stampata), tela di juta (trama), rafia di plastica (lucida, intrecciata). */
function matSacco(tipo: 'carta' | 'tela' | 'plastica', colore: string | undefined, seme: number) {
  const rnd = casuale(seme);
  const [c, g] = tela(256, 256);
  const base = colore ?? (tipo === 'carta' ? '#c4a06a' : tipo === 'tela' ? '#a6865a' : '#ebe8df');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  if (tipo === 'carta') {
    // fibre corte e una fascia stampata (come i sacchi di cemento o di farina)
    for (let i = 0; i < 900; i++) { g.globalAlpha = 0.05 + rnd() * 0.06; g.fillStyle = rnd() > 0.5 ? '#fff' : '#5a3f1c'; g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 5, 1); }
    g.globalAlpha = 0.75; g.fillStyle = ['#2f5e9c', '#b8322a', '#2f7d4a'][seme % 3]; g.fillRect(0, 150, 256, 34);
    g.globalAlpha = 0.9; g.fillStyle = '#f1ece0'; g.fillRect(0, 158, 256, 4);
  } else if (tipo === 'tela') {
    // trama di juta: fili spessi, a basso contrasto (da lontano non fa "rete")
    for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) {
      g.globalAlpha = 0.1 + rnd() * 0.08; g.fillStyle = (x + y) % 8 ? scuro(base, 0.75) : scuro(base, 1.2);
      g.fillRect(x, y, 4, 2);
    }
  } else {
    // rafia: strisce intrecciate lucide e una stampa azzurra
    for (let y = 0; y < 256; y += 3) { g.globalAlpha = 0.08; g.fillStyle = y % 6 ? '#000' : '#fff'; g.fillRect(0, y, 256, 1); }
    for (let x = 0; x < 256; x += 3) { g.globalAlpha = 0.05; g.fillStyle = '#000'; g.fillRect(x, 0, 1, 256); }
    g.globalAlpha = 0.6; g.fillStyle = '#3d7cc9'; g.fillRect(0, 60, 256, 18);
  }
  g.globalAlpha = 1;
  const t = tex(c, true); t.repeat.set(2, 1);
  return MT(t, tipo === 'plastica' ? 0.5 : tipo === 'carta' ? 0.85 : 0.95);
}
/** Un sacco è di tela o di plastica (i vecchi "cartone"/"carta" diventano tela). */
const tipoSacco = (m?: MaterialeScatola): 'tela' | 'plastica' => (m === 'plastica' || m === 'plastica trasparente' || m === 'metallo' ? 'plastica' : 'tela');
function sacco(s: Scatola, w: number, h: number, d: number) {
  const g = new THREE.Group();
  const tipo = tipoSacco(s.materiale);
  const forma: FormaSacco = s.forma === 'cilindro' ? 'tondo' : 'squadrato';
  const colore = s.colore && s.colore !== '#c09564' ? s.colore : undefined;
  g.add(pezzo(geoSacco(w, h, d, forma, s.numero * 13 + 5), matSacco(tipo, colore, s.numero)));
  // cartellino appeso davanti (non sopra: da davanti si legge e non "affonda" nel sacco)
  const lw = Math.min(0.15, Math.max(0.08, w * 0.42));
  const et = targa(s.numero, s.scritta, lw, 'carta');
  et.position.set(0, forma === 'tondo' ? h * 0.05 : 0, d / 2 + 0.008);
  et.rotation.set(0.08, 0, ((s.numero % 5) - 2) * 0.04);
  g.add(et);
  return g;
}

/** Cartellino di carta davanti (uguale per tutti i contenitori: numero e scritta sono sempre lì). */
function cartellinoDavanti(g: THREE.Group, s: Scatola, w: number, h: number, d: number, y = 0) {
  const lw = Math.min(0.15, Math.max(0.08, w * 0.42));
  const et = targa(s.numero, s.scritta, Math.min(lw, h * 1.2), 'carta');
  et.position.set(0, y, d / 2 + 0.004);
  g.add(et);
}

// ---- scatola qualsiasi ---------------------------------------------------------------------------------
/** Modello 3D di una scatola (centrato, ingombro esattamente w × h × d m) secondo forma e materiale. */
export function modelloScatola(s: Scatola, w: number, h: number, d: number, evidenziata = false): THREE.Group {
  let g: THREE.Group;
  const mat = s.materiale ?? 'cartone';
  if (s.sacco || s.forma === 'sacco') g = sacco(s, w, h, d);
  else if (s.forma === 'cassetta') g = cassetta(s, w, h, d);
  else if (s.forma === 'cilindro') g = cilindro(s, w, h, d);
  else if (s.forma === 'valigetta') g = valigetta(s, w, h, d);
  else if (mat === 'plastica' || mat === 'plastica trasparente') g = scatolaPlastica(s, w, h, d, mat === 'plastica trasparente');
  else if (mat === 'legno') g = scatolaLegno(s, w, h, d);
  else if (mat === 'metallo') g = scatolaMetallo(s, w, h, d);
  else { g = new THREE.Group().add(pezzo(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.03), materialiScatola(s, w, h, d))); cartellinoDavanti(g, s, w, h, d, -h * 0.05); }
  if (evidenziata) g.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.etichetta) (o as THREE.Mesh).material = matEvid; });
  return g;
}
// ---- oggetti sciolti: forme base con le misure date dall'utente ------------------------------------
function hashId(id: string) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
// ---- modelli del catalogo (tosaerba, bici, damigiana…) -----------------------------------------------------
const geoCache = new Map<string, THREE.BufferGeometry>();
/** Geometria di un pezzo del catalogo (cm), centrata sul suo centro. */
function geoPezzo(q: Parte): THREE.BufferGeometry {
  const [f, , , , w, h, d] = q;
  const k = `${f}|${w}|${h}|${d}`;
  const c = geoCache.get(k);
  if (c) return c;
  let g: THREE.BufferGeometry;
  switch (f) {
    case 'r': g = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.15); break;
    case 'c': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 22).scale(w, h, d); break;
    case 'cx': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 22).rotateZ(Math.PI / 2).scale(w, h, d); break;
    case 'cz': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 22).rotateX(Math.PI / 2).scale(w, h, d); break;
    case 's': g = new THREE.SphereGeometry(0.5, 22, 16).scale(w, h, d); break;
    case 'k': g = new THREE.ConeGeometry(0.5, 1, 22).scale(w, h, d); break;
    case 'kt': g = new THREE.CylinderGeometry(0.5, 0.38, 1, 22).scale(w, h, d); break;
    case 'kd': g = new THREE.ConeGeometry(0.5, 1, 22).rotateX(Math.PI).scale(w, h, d); break;
    case 'kx': g = new THREE.ConeGeometry(0.5, 1, 22).rotateZ(-Math.PI / 2).scale(w, h, d); break;
    case 'kz': g = new THREE.ConeGeometry(0.5, 1, 22).rotateX(Math.PI / 2).scale(w, h, d); break;
    case 'tx': g = new THREE.TorusGeometry(Math.max(0.1, (h - w) / 2), w / 2, 10, 28).rotateY(Math.PI / 2); break;
    case 'ty': g = new THREE.TorusGeometry(Math.max(0.1, (w - h) / 2), h / 2, 10, 28).rotateX(Math.PI / 2); break;
    case 'tz': g = new THREE.TorusGeometry(Math.max(0.1, (w - d) / 2), d / 2, 10, 28); break;
    case 'a': case 'az': {
      // maniglia ad arco: mezzo anello, poi stirato all'altezza voluta
      const W = f === 'a' ? w : d, t = f === 'a' ? d : w;
      const R = Math.max(0.1, (W - t) / 2);
      g = new THREE.TorusGeometry(R, t / 2, 6, 16, Math.PI);
      g.scale(1, h / (R + t / 2), 1);
      if (f === 'az') g.rotateY(Math.PI / 2);
      break;
    }
    default: g = new THREE.BoxGeometry(w, h, d);
  }
  g.computeBoundingBox(); g.center();
  geoCache.set(k, g);
  return g;
}
/** Costruisce un modello del catalogo alla sua misura tipica (cm), appoggiato su y = 0 e centrato. */
function costruisciModello(mod: Modello, colore: string): THREE.Group {
  const g = new THREE.Group();
  for (const q of mod.parti) {
    const [, x, y, z, , , , c = 'P', rx = 0, ry = 0, rz = 0] = q;
    const cp = COLORI_PEZZI[c];
    const mt = c === 'P' ? M(colore, 0.55) : c === 'P2' ? M(scuro(colore, 0.7), 0.6) : cp ? M(cp.c, cp.r ?? 0.6, cp.met ?? 0, cp.op ?? 1) : M(c, 0.6);
    const me = pezzo(geoPezzo(q), mt, x, y, z);
    if (rx || ry || rz) me.rotation.set((rx * Math.PI) / 180, (ry * Math.PI) / 180, (rz * Math.PI) / 180);
    g.add(me);
  }
  return g;
}

/** Modello di un oggetto: modello del catalogo o forma base, colore, sacco o no, girato/coricato.
 *  Appoggiato su y = 0, centrato in x/z, con esattamente le misure scelte. */
export function modelloOggetto(o: Pick<Oggetto, 'id' | 'nome' | 'forma' | 'modello' | 'misure' | 'sacco' | 'colore' | 'rotazione' | 'rotX' | 'rotZ'>, altMax: number): THREE.Group {
  const g = new THREE.Group();
  const h0 = hashId(o.id);
  const { forma, misure, definita } = formaOggetto(o);
  const w = misure.l / 100, d = misure.p / 100, h = misure.h / 100;
  let me: THREE.Object3D;
  const mod = o.modello ? CATALOGO[o.modello] : undefined;
  if (mod) {
    // stirato per avere proprio le misure scelte (anche una sola diversa da quella tipica)
    const corpo = dettagliato(mod.k, o.colore ?? mod.colore) ?? costruisciModello(mod, o.colore ?? mod.colore);
    corpo.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(corpo), dim = bb.getSize(new THREE.Vector3()), cen = bb.getCenter(new THREE.Vector3());
    const sc = new THREE.Vector3((misure.l / 100) / Math.max(1e-3, dim.x), (misure.h / 100) / Math.max(1e-3, dim.y), (misure.p / 100) / Math.max(1e-3, dim.z));
    corpo.position.set(-cen.x * sc.x, -cen.y * sc.y, -cen.z * sc.z);
    corpo.scale.copy(sc);
    me = new THREE.Group().add(corpo);
  } else if (o.sacco) {
    me = pezzo(geoSacco(w, h, d, forma === 'sfera' || forma === 'ovale' ? 'sfera' : forma === 'cilindro' || forma === 'cono' ? 'tondo' : 'squadrato', h0), matSacco('tela', o.colore, h0));
  } else {
    let geo: THREE.BufferGeometry;
    switch (forma) {
      case 'cilindro': geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32).scale(w, h, d); break;
      case 'sfera': case 'ovale': geo = new THREE.SphereGeometry(0.5, 28, 20).scale(w, h, d); break;
      case 'cono': geo = new THREE.ConeGeometry(0.5, 1, 32).scale(w, h, d); break;
      default: geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.08);
    }
    // forma e colore non ancora indicati: cubetto grigio chiaro, così si capisce che va completato
    const colore = o.colore ?? (definita ? COLORI_OGGETTO[h0 % 8] : '#d9d6cf');
    me = pezzo(geo, M(colore, 0.55));
  }
  // girato e/o coricato: si ruota e poi lo si rimette appoggiato, centrato sul suo ingombro
  const giro = new THREE.Group();
  giro.rotation.set(((o.rotX ?? 0) * Math.PI) / 180, -((o.rotazione ?? 0) * Math.PI) / 180, ((o.rotZ ?? 0) * Math.PI) / 180, 'YXZ');
  giro.add(me);
  giro.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(giro);
  const c = bb.getCenter(new THREE.Vector3());
  giro.position.set(-c.x, -bb.min.y, -c.z);
  g.add(giro);
  const alto = bb.max.y - bb.min.y;
  if (alto > altMax) g.scale.setScalar(altMax / alto); // mai più alto dello spazio disponibile
  return g;
}
export { ingombroOggetto };
