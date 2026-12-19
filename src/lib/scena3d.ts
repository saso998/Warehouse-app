// Costruzione della scena 3D a partire dai dati (1 unità = 1 metro).
// Pianta: x verso destra, y verso il basso  →  3D: x, z.  Altezza → y.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  aColonne, haCappello, chiaveVano, dimMagazzino, dimMobile, dimArredo, geometriaMobile, TIPI_ARREDO,
} from './geometria';
import type { Apertura, Arredo, Magazzino, Mobile, Oggetto, Scatola, Vano } from './types';
import { modelloScatola, modelloOggetto } from './contenitori';

const m = (cm: number) => cm / 100;

export interface DatiScena {
  magazzino: Magazzino;
  mobili: Mobile[];
  arredi: Arredo[];
  vani: Vano[];
  scatole: Scatola[];
  /** scatole (s) e oggetti sciolti (o) di un vano, con posizione e misure in cm */
  layout: (vanoId: string, larghezza: number, profondita: number) => { s?: Scatola; o?: Oggetto; x: number; z: number; y: number; w: number; h: number; d: number }[];
  evidMobile?: string;
  evidArredo?: string;
  evidScatola?: string;
  evidVano?: string;
}

export interface Muro { mesh: THREE.Group; normale: THREE.Vector3; materiali: THREE.Material[] }

// ---- materiali (condivisi e riusati) ---------------------------------------
const cacheMat = new Map<string, THREE.MeshStandardMaterial>();
function mat(colore: string, opts: { r?: number; met?: number; op?: number } = {}) {
  const k = `${colore}|${opts.r ?? 0.8}|${opts.met ?? 0}|${opts.op ?? 1}`;
  let x = cacheMat.get(k);
  if (!x) {
    x = new THREE.MeshStandardMaterial({ color: colore, roughness: opts.r ?? 0.8, metalness: opts.met ?? 0, transparent: (opts.op ?? 1) < 1, opacity: opts.op ?? 1, depthWrite: (opts.op ?? 1) >= 1 });
    cacheMat.set(k, x);
  }
  return x;
}
const ACCENTO = '#e8951c';
const matInvisibile = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
const matEvid = new THREE.MeshStandardMaterial({ color: ACCENTO, roughness: 0.5, emissive: new THREE.Color(ACCENTO), emissiveIntensity: 0.35 });

function box(w: number, h: number, d: number, materiale: THREE.Material, x = 0, y = 0, z = 0, arrotonda = false) {
  const geo = arrotonda && Math.min(w, h, d) > 0.03 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.01, Math.min(w, h, d) / 4)) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, materiale);
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// scatole, sacchi e oggetti: vedi contenitori.ts
// ---- muri con aperture ------------------------------------------------------
function muro(g: Magazzino, lato: Apertura['lato'], aperture: Apertura[]): Muro {
  const d = dimMagazzino(g);
  const L = m(lato === 'sotto' || lato === 'sopra' ? d.l : d.p), H = m(d.h), T = 0.18;
  const colore = g.coloreMuri ?? ({ mattoni: '#b6735a', cemento: '#a9a6a0', pietra: '#9d958a', lamiera: '#8f969e', intonaco: '#e6e1d8' } as Record<string, string>)[g.materialeMuri ?? 'intonaco'] ?? '#e6e1d8';
  const materiale = new THREE.MeshStandardMaterial({ color: colore, roughness: 0.95, transparent: true, opacity: 1 });
  materiale.userData.temp = true;
  const grp = new THREE.Group();
  // lungo i muri sotto e sinistra la coordinata locale corre al contrario (vedi orientamento più sotto)
  const inverti = lato === 'sotto' || lato === 'sinistra';
  const ap = aperture.filter((a) => a.lato === lato).map((a) => {
    const s0 = m(a.pos), e0 = m(a.pos + a.larghezza);
    return { a, s: inverti ? L - e0 : s0, e: inverti ? L - s0 : e0, q: m(a.quota), t: m(a.quota + a.altezza) };
  }).sort((x, y) => x.s - y.s);
  // pezzi di muro lungo la lunghezza (coordinata u locale 0..L)
  const pezzo = (u0: number, u1: number, y0: number, y1: number) => {
    if (u1 - u0 < 0.001 || y1 - y0 < 0.001) return;
    grp.add(box(u1 - u0, y1 - y0, T, materiale, (u0 + u1) / 2, (y0 + y1) / 2, -T / 2));
  };
  let u = 0;
  for (const o of ap) {
    pezzo(u, Math.max(u, o.s), 0, H);
    pezzo(o.s, o.e, 0, Math.min(H, o.q));
    pezzo(o.s, o.e, Math.min(H, o.t), H);
    grp.add(serramento(o.a, o.s, o.e, o.q, Math.min(H, o.t), T));
    u = Math.max(u, o.e);
  }
  pezzo(u, L, 0, H);
  // ogni muro ha materiali propri, così può diventare trasparente da solo (anche porte e finestre)
  const materiali: THREE.Material[] = [];
  grp.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const clona = (mt: THREE.Material) => {
      if (mt === materiale) return mt;
      const c = mt.clone(); c.transparent = true; c.userData = { temp: true, op: mt.opacity };
      materiali.push(c); return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clona) : clona(mesh.material);
  });
  materiale.userData.op = 1;
  materiali.push(materiale);
  // il gruppo è costruito lungo +x con l'interno verso +z: lo orientiamo sul lato giusto
  const W = m(d.l), P = m(d.p);
  const normale = new THREE.Vector3();
  switch (lato) {
    case 'sopra': grp.position.set(0, 0, 0); normale.set(0, 0, 1); break;
    case 'sotto': grp.rotation.y = Math.PI; grp.position.set(W, 0, P); normale.set(0, 0, -1); break;
    case 'sinistra': grp.rotation.y = Math.PI / 2; grp.position.set(0, 0, P); normale.set(1, 0, 0); break;
    case 'destra': grp.rotation.y = -Math.PI / 2; grp.position.set(W, 0, 0); normale.set(-1, 0, 0); break;
  }
  return { mesh: grp, normale, materiali };
}

/** Porta, finestra o saracinesca dentro il buco del muro (coordinate locali del muro). */
function serramento(a: Apertura, u0: number, u1: number, y0: number, y1: number, T: number) {
  const g = new THREE.Group();
  const w = u1 - u0, h = y1 - y0, cx = (u0 + u1) / 2, cy = (y0 + y1) / 2;
  const telaio = mat('#5a5f66', { r: 0.5, met: 0.4 });
  // la cornice rientra di 4 mm nel vano: nessuna faccia coincide con quelle del muro (niente sfarfallio)
  const e = 0.004;
  const cornice = (spes = 0.04) => {
    g.add(box(w + spes * 2 - 2 * e, spes, T + 0.02, telaio, cx, y1 - spes / 2 - e + spes, -T / 2));
    g.add(box(spes, h, T + 0.02, telaio, u0 - spes / 2 + e, cy, -T / 2));
    g.add(box(spes, h, T + 0.02, telaio, u1 + spes / 2 - e, cy, -T / 2));
  };
  switch (a.tipo) {
    case 'porta-legno': cornice(); g.add(box(w - 0.01, h - 0.01, 0.04, mat('#8a5a2e', { r: 0.6 }), cx, cy, -T / 2, true)); g.add(box(0.12, 0.02, 0.05, mat('#c9ccd1', { met: 1, r: 0.3 }), a.cardini === 'destra' ? u0 + 0.1 : u1 - 0.1, y0 + 1.0, -T / 2 + 0.04)); break;
    case 'porta-metallo': cornice(); g.add(box(w - 0.01, h - 0.01, 0.05, mat('#6d747c', { r: 0.4, met: 0.6 }), cx, cy, -T / 2)); g.add(box(0.12, 0.02, 0.05, mat('#1d1f23'), a.cardini === 'destra' ? u0 + 0.1 : u1 - 0.1, y0 + 1.0, -T / 2 + 0.05)); break;
    case 'porta-vetro': cornice(); g.add(box(w - 0.08, h - 0.08, 0.02, mat('#bfd9ea', { r: 0.1, op: 0.45 }), cx, cy, -T / 2)); break;
    case 'porta-scorrevole': cornice(); g.add(box(w / 2, h, 0.04, mat('#8a5a2e', { r: 0.6 }), u0 + w * 0.75, cy, 0.04)); break;
    case 'saracinesca': {
      const lam = mat('#9aa1a9', { r: 0.45, met: 0.7 });
      const n = Math.max(6, Math.round(h / 0.08));
      for (let i = 0; i < n; i++) g.add(box(w, h / n - 0.006, 0.03, lam, cx, y0 + (i + 0.5) * (h / n), -T / 2 + 0.03));
      g.add(box(w + 0.1, 0.3, 0.3, mat('#5a5f66', { met: 0.5, r: 0.5 }), cx, y1 + 0.15, 0.1));
      break;
    }
    case 'basculante': cornice(); g.add(box(w - 0.02, h - 0.02, 0.04, mat('#c8c2b4', { r: 0.5, met: 0.3 }), cx, cy, -T / 2)); break;
    case 'portone': cornice(0.06); g.add(box(w / 2 - 0.01, h - 0.02, 0.06, mat('#6b4524', { r: 0.7 }), u0 + w / 4, cy, -T / 2)); g.add(box(w / 2 - 0.01, h - 0.02, 0.06, mat('#6b4524', { r: 0.7 }), u0 + 3 * w / 4, cy, -T / 2)); break;
    case 'varco': break;
    default: { // finestre
      cornice(0.05);
      g.add(box(w + 0.1, 0.04, T + 0.06, mat('#d9d4ca'), cx, y0 - 0.02 + 0.005, -T / 2 + 0.02)); // davanzale appena più alto del muro sotto
      g.add(box(w - 0.04, h - 0.04, 0.015, mat('#cfe7f7', { r: 0.05, op: 0.4 }), cx, cy, -T / 2));
      if (w > 0.7) g.add(box(0.03, h, 0.03, telaio, cx, cy, -T / 2));
    }
  }
  return g;
}

// ---- mobili -------------------------------------------------------------------
/** altezza del soffitto (m) del magazzino che si sta costruendo: lo spazio sopra i mobili arriva fin lì */
let soffitto = 3;
function costruisciMobile(mo: Mobile, dati: DatiScena): THREE.Group {
  const grp = new THREE.Group();
  const D = dimMobile(mo);
  const L = m(D.l), P = m(D.p), Hm = m(D.h);
  const evid = mo.id === dati.evidMobile;
  const legno = mo.materiale === 'legno' || mo.materiale === 'truciolato';
  const coloreCorpo = mo.colore && mo.colore !== '#8a8f98' ? mo.colore : legno ? '#c49a64' : mo.tipo === 'scaffale' ? '#3d5f8c' : '#9aa1a9';
  const corpo = evid ? matEvid : mat(coloreCorpo, { r: legno ? 0.7 : 0.45, met: legno ? 0 : 0.4 });
  const vaniMobile = dati.vani.filter((v) => v.mobileId === mo.id);
  const idVano = (tipo: Vano['tipo'], indice: number, colonna = 1) => vaniMobile.find((v) => chiaveVano(v) === chiaveVano({ tipo, indice, colonna }))?.id;
  // origine: centro del mobile, base a terra (o alla quota z), davanti verso +z
  const X = (cmx: number) => m(cmx) - L / 2;

  const scatoleSu = (vanoId: string | undefined, x0cm: number, larghezzaCm: number, yBase: number, profMax: number, altMax: number, terra = false) => {
    if (!vanoId) return;
    // superficie invisibile del piano: serve a capire dove si tocca e dove lasciare le scatole.
    // Origine nell'angolo davanti a sinistra, x verso destra, -z verso il fondo (in metri).
    const surf = new THREE.Group();
    surf.position.set(X(x0cm), yBase, P / 2 - 0.01);
    const piano = new THREE.Mesh(new THREE.PlaneGeometry(m(larghezzaCm), profMax), matInvisibile);
    piano.rotation.x = -Math.PI / 2;
    piano.position.set(m(larghezzaCm) / 2, 0.002, -profMax / 2);
    // terra: pavimento o zona a terra (si punta il pavimento, non un "volume" come per i ripiani)
    piano.userData = { superficie: true, vanoId, rif: surf, wcm: larghezzaCm, dcm: profMax * 100, altcm: altMax * 100, terra, pavimento: mo.tipo === 'pavimento' };
    surf.add(piano);
    surf.userData.superficieDi = vanoId;
    grp.add(surf);
    for (const b of dati.layout(vanoId, larghezzaCm, profMax * 100)) {
      // misure vere: una scatola non si "schiaccia" mai per entrare nello spazio
      const w = m(b.w), h = m(b.h), d = Math.min(m(b.d), profMax);
      let nodo: THREE.Object3D;
      let hh = h;
      if (b.s) {
        const evS = b.s.id === dati.evidScatola;
        nodo = modelloScatola(b.s, w, h, d, evS);
        nodo.traverse((x) => { x.userData.scatolaId = b.s!.id; x.userData.vanoId = vanoId; });
      } else if (b.o) {
        // oggetto: il modello è appoggiato su y = 0; il nodo sta al centro, come per le scatole
        const seg = modelloOggetto(b.o, Math.max(0.05, altMax - m(b.y) - 0.01));
        hh = new THREE.Box3().setFromObject(seg).getSize(new THREE.Vector3()).y || h;
        seg.position.y = -hh / 2;
        nodo = new THREE.Group().add(seg);
        nodo.traverse((x) => { x.userData.oggettoId = b.o!.id; x.userData.vanoId = vanoId; if ((x as THREE.Mesh).isMesh) x.castShadow = true; });
      } else continue;
      nodo.position.set(X(x0cm + b.x) + w / 2, yBase + m(b.y) + hh / 2, P / 2 - m(b.z) - d / 2 - 0.01);
      nodo.userData.cima = m(b.y) + hh; // altezza della faccia di sopra rispetto al piano
      nodo.userData.wcm = b.w; nodo.userData.dcm = b.d;
      nodo.userData.dim = { w, h: hh, d };
      grp.add(nodo);
    }
  };

  if (aColonne(mo)) {
    const geo = geometriaMobile(mo);
    const sp = m(geo.sp), fi = m(geo.fianco), zo = m(geo.zoccolo);
    const metallico = mo.tipo === 'scaffale' && !legno && mo.fianchi !== 'chiusi';
    if (metallico) {
      const trave = evid ? matEvid : mat('#e07a1f', { r: 0.45, met: 0.3 });
      for (const xc of [0, ...geo.colonne.map((c) => c.x1)]) for (const zz of [-P / 2 + fi / 2, P / 2 - fi / 2]) grp.add(box(fi, Hm, fi, corpo, X(xc) + fi / 2, Hm / 2, zz));
      for (const c of geo.colonne) for (const e of c.elementi.filter((q) => q.tipo === 'ripiano')) {
        const y = m(e.y0) - sp / 2;
        grp.add(box(m(c.x1 - c.x0), sp * 0.6, P - 2 * fi, mat('#a7adb4', { met: 0.6, r: 0.4 }), X((c.x0 + c.x1) / 2), y, 0));
        for (const zz of [-P / 2 + fi / 2, P / 2 - fi / 2]) grp.add(box(m(c.x1 - c.x0), sp, fi * 0.8, trave, X((c.x0 + c.x1) / 2), y, zz));
      }
    } else {
      if (mo.tipo !== 'mensola') {
        for (const xc of [0, ...geo.colonne.map((c) => c.x1)]) grp.add(box(fi, Hm, P, corpo, X(xc) + fi / 2, Hm / 2, 0, true));
        grp.add(box(L, sp, P, corpo, 0, Hm - sp / 2, 0, true));
        if (zo > 0) grp.add(box(L - 2 * fi, zo, P - 0.04, mat('#2a2c30'), 0, zo / 2, -0.02));
      } else {
        for (const xx of [-L * 0.35, L * 0.35]) grp.add(box(0.03, 0.15, P * 0.8, mat('#5f6470', { met: 0.6 }), xx, -0.08, -P * 0.1));
      }
      if (mo.schienale) grp.add(box(L - 2 * fi, Hm - zo, 0.01, mat(coloreCorpo, { r: 0.8 }), 0, zo + (Hm - zo) / 2, -P / 2 + 0.005));
      for (const c of geo.colonne) for (const e of c.elementi.filter((q) => q.tipo === 'ripiano'))
        grp.add(box(m(c.x1 - c.x0), sp, P - (mo.schienale ? 0.01 : 0), corpo, X((c.x0 + c.x1) / 2), m(e.y0) - sp / 2, 0.005, true));
    }
    // cassetti
    for (const c of geo.colonne) for (const e of c.elementi.filter((q) => q.tipo === 'cassetto')) {
      const id = idVano('cassetto', e.indice, c.n);
      const aperto = !!id && id === dati.evidVano;
      const fronteMat = aperto ? matEvid : mat(mo.colore && mo.colore !== '#8a8f98' ? mo.colore : legno ? '#d8b98f' : '#c94a40', { r: 0.5, met: legno ? 0 : 0.3 });
      const h = m(e.y1 - e.y0) - 0.006, w = m(c.x1 - c.x0) - 0.006;
      const dz = aperto ? P * 0.6 : 0;
      const f = box(w, h, 0.02, fronteMat, X((c.x0 + c.x1) / 2), m(e.y0) + h / 2 + 0.003, P / 2 - 0.01 + dz, true);
      f.userData.vanoId = id;
      grp.add(f);
      grp.add(box(Math.min(0.2, w * 0.4), 0.015, 0.02, mat('#d6d9de', { met: 1, r: 0.25 }), X((c.x0 + c.x1) / 2), m(e.y1) - Math.min(0.05, h * 0.3), P / 2 + 0.01 + dz));
      if (aperto) grp.add(box(w - 0.02, h * 0.8, P * 0.6, mat('#e9e2d6'), X((c.x0 + c.x1) / 2), m(e.y0) + h * 0.4, P / 2 - P * 0.3 + dz - 0.01));
    }
    // scatole sui ripiani; l'ultimo ripiano di uno scaffale aperto (senza cappello) ha spazio fino al soffitto
    const libero = soffitto - m(mo.z ?? 0); // spazio dal piede del mobile al soffitto
    for (const c of geo.colonne) {
      const rip = c.elementi.filter((q) => q.tipo === 'ripiano');
      const ultimo = rip.reduce((a, q) => (q.y0 > (a?.y0 ?? -1) ? q : a), undefined as (typeof rip)[number] | undefined);
      for (const e of rip) {
        const alto = !haCappello(mo) && e === ultimo ? Math.max(m(e.y1 - e.y0), libero - m(e.y0)) : m(e.y1 - e.y0);
        scatoleSu(idVano('ripiano', e.indice, c.n), c.x0, c.x1 - c.x0, m(e.y0), P - 0.02, alto);
      }
    }
    // sopra al mobile (armadi, cassettiere…): fino al soffitto
    if (haCappello(mo)) scatoleSu(idVano('sopra', 1), 0, D.l, Hm, P - 0.02, Math.max(0.05, libero - Hm));
    // ante aperte
    for (const c of geo.colonne) {
      if (c.ante !== 'battente' && c.ante !== 'scorrevole') continue;
      const w = m(c.x1 - c.x0), h = Hm - zo - sp;
      const anta = mat(coloreCorpo, { r: legno ? 0.7 : 0.45, met: legno ? 0 : 0.4, op: 0.92 });
      if (c.ante === 'scorrevole') { grp.add(box(w / 2, h, 0.02, anta, X(c.x0) + w * 0.75, zo + h / 2, P / 2 + 0.02)); continue; }
      const due = w > 0.7;
      const lw = due ? w / 2 : w;
      const cerniera = (xh: number, verso: 1 | -1) => {
        const piv = new THREE.Group(); piv.position.set(xh, zo + h / 2, P / 2 + 0.01);
        const a = box(lw, h - 0.01, 0.02, anta, (verso * lw) / 2, 0, 0, true);
        piv.add(a); piv.rotation.y = -verso * 1.75;
        grp.add(piv);
      };
      cerniera(X(c.x0), 1);
      if (due) cerniera(X(c.x1), -1);
    }
  } else if (mo.tipo === 'tavolo') {
    const piano = mat('#c49a64', { r: 0.6 }), gamba = mat('#8f969e', { met: 0.6, r: 0.4 });
    grp.add(box(L, 0.04, P, evid ? matEvid : piano, 0, Hm - 0.02, 0, true));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) grp.add(box(0.05, Hm - 0.04, 0.05, gamba, sx * (L / 2 - 0.05), (Hm - 0.04) / 2, sz * (P / 2 - 0.05)));
    if (mo.nRipiani >= 2) grp.add(box(L - 0.12, 0.025, P - 0.1, piano, 0, 0.16, 0));
    scatoleSu(idVano('piano', 1), 0, D.l, Hm, P - 0.02, Math.max(0.3, soffitto - m(mo.z ?? 0) - Hm));
    if (mo.nRipiani >= 2) scatoleSu(idVano('piano', 2), 6, D.l - 12, 0.175, P - 0.1, Hm - 0.25);
  } else if (mo.tipo === 'pannello') {
    grp.add(box(L, Hm, P, evid ? matEvid : mat('#d9c7a7', { r: 0.8 }), 0, Hm / 2, 0));
  } else if (mo.tipo === 'pavimento') {
    // il pavimento della stanza: niente da disegnare, solo la superficie per le cose messe a terra
    scatoleSu(idVano('zona', 1), 0, D.l, 0.0, P, soffitto, true);
    grp.userData.nodoPavimento = mo.id;
    return grp;
  } else {
    // zona a terra: contorno tratteggiato
    const pts = [[-L / 2, -P / 2], [L / 2, -P / 2], [L / 2, P / 2], [-L / 2, P / 2], [-L / 2, -P / 2]].map(([x, z]) => new THREE.Vector3(x, 0.01, z));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: evid ? ACCENTO : '#6b665e', dashSize: 0.12, gapSize: 0.08 }));
    line.computeLineDistances();
    grp.add(line);
    grp.add(box(L, 0.004, P, mat(evid ? '#fdf0dc' : '#d8d3ca', { op: 0.6 }), 0, 0.002, 0));
    scatoleSu(idVano('zona', 1), 0, D.l, 0.004, P, soffitto, true);
  }

  grp.traverse((o) => { if (!o.userData.scatolaId && !o.userData.vanoId && !o.userData.oggettoId && !o.userData.superficieDi) o.userData.mobileId = mo.id; });
  grp.userData.nodoMobile = mo.id;
  return grp;
}

// ---- elementi d'arredo ----------------------------------------------------------
function costruisciArredo(a: Arredo, evid: boolean): THREE.Group {
  const t = TIPI_ARREDO[a.tipo];
  const grp = new THREE.Group();
  const L = m(a.larghezza), P = m(a.profondita), H = m(a.altezza);
  const col = evid ? matEvid : mat(a.colore ?? t.colore, { r: 0.6, met: ['auto', 'moto', 'scala-pioli', 'tubo'].includes(a.tipo) ? 0.4 : 0 });
  switch (a.tipo) {
    case 'auto': {
      grp.add(box(L, H * 0.5, P, col, 0, H * 0.3, 0, true));
      grp.add(box(L * 0.92, H * 0.38, P * 0.5, mat('#26303c', { r: 0.2, op: 0.85 }), 0, H * 0.72, -P * 0.05, true));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const r = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.22, H * 0.22, 0.2, 20), mat('#1d1f23'));
        r.rotation.z = Math.PI / 2; r.position.set(sx * (L / 2 - 0.08), H * 0.22, sz * P * 0.32); grp.add(r);
      }
      break;
    }
    case 'bicicletta': case 'moto': {
      const rr = a.tipo === 'moto' ? 0.3 : 0.34;
      for (const sz of [-1, 1]) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(rr, a.tipo === 'moto' ? 0.06 : 0.02, 8, 28), mat('#1d1f23'));
        r.rotation.y = Math.PI / 2; r.position.set(0, rr, sz * (P / 2 - rr)); grp.add(r);
      }
      grp.add(box(0.05, 0.05, P - 2 * rr, col, 0, rr + 0.1, 0));
      grp.add(box(0.05, H - rr, 0.05, col, 0, rr + (H - rr) / 2, -P / 2 + rr + 0.1));
      grp.add(box(L, 0.03, 0.03, mat('#2a2c30'), 0, H, -P / 2 + rr + 0.1));
      if (a.tipo === 'moto') grp.add(box(0.35, 0.35, P * 0.5, col, 0, rr + 0.25, 0, true));
      break;
    }
    case 'gradini': {
      const n = Math.max(2, Math.round(H / 0.18));
      for (let i = 0; i < n; i++) grp.add(box(L, H * (i + 1) / n, P / n, col, 0, (H * (i + 1) / n) / 2, -P / 2 + (i + 0.5) * (P / n)));
      break;
    }
    case 'scala-pioli': {
      for (const sx of [-1, 1]) grp.add(box(0.04, H, 0.06, col, sx * (L / 2 - 0.02), H / 2, 0));
      for (let y = 0.25; y < H; y += 0.28) grp.add(box(L - 0.04, 0.025, 0.04, col, 0, y, 0));
      grp.rotation.x = -0.18;
      break;
    }
    case 'tubo': {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(P / 2, P / 2, L, 14), col);
      c.rotation.z = Math.PI / 2; c.position.y = H / 2; grp.add(c);
      break;
    }
    case 'botte': {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(L / 2 * 0.9, L / 2 * 0.9, P, 24), col);
      c.scale.set(1, 1, 1); c.rotation.x = Math.PI / 2; c.position.y = L / 2 * 0.9; grp.add(c);
      for (const zz of [-P * 0.3, P * 0.3]) { const anello = new THREE.Mesh(new THREE.TorusGeometry(L / 2 * 0.92, 0.012, 6, 30), mat('#3a3d44', { met: 0.6 })); anello.position.set(0, L / 2 * 0.9, zz); grp.add(anello); }
      break;
    }
    case 'damigiana': {
      const c = new THREE.Mesh(new THREE.SphereGeometry(L / 2, 20, 16), mat(a.colore ?? t.colore, { r: 0.1, op: 0.75 }));
      c.scale.y = (H * 0.8) / L; c.position.y = H * 0.4; grp.add(c);
      const collo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, H * 0.25, 12), mat('#5c8f5a', { op: 0.8 }));
      collo.position.y = H * 0.85; grp.add(collo);
      break;
    }
    case 'pilastro': case 'muro':
      grp.add(box(L, H, P, col, 0, H / 2, 0)); break;
    default:
      grp.add(box(L, H, P, col, 0, H / 2, 0, true));
      if (['lavatrice'].includes(a.tipo)) { const o = new THREE.Mesh(new THREE.CircleGeometry(L * 0.28, 24), mat('#2a3440', { r: 0.2 })); o.position.set(0, H * 0.45, P / 2 + 0.002); grp.add(o); }
  }
  grp.traverse((o) => (o.userData.arredoId = a.id));
  grp.userData.nodoArredo = a.id;
  return grp;
}

/** Scena completa del magazzino. Restituisce anche i muri (per renderli trasparenti dal lato della telecamera). */
export function costruisciScena(dati: DatiScena) {
  const radice = new THREE.Group();
  const g = dati.magazzino;
  const d = dimMagazzino(g);
  const W = m(d.l), P = m(d.p);
  soffitto = m(d.h);
  const pav = ({ cemento: '#b8b4ad', piastrelle: '#d8d2c6', legno: '#b48a5c', resina: '#9fb0b8', 'terra battuta': '#9c8466' } as Record<string, string>)[g.pavimento ?? 'cemento'];
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, P), mat(g.colorePavimento ?? pav, { r: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, P / 2); floor.receiveShadow = true;
  floor.userData.pavimento = true;
  radice.add(floor);
  const grid = new THREE.GridHelper(Math.max(W, P) * 2, Math.round(Math.max(W, P) * 2), 0x000000, 0x000000);
  (grid.material as THREE.Material).opacity = 0.06; (grid.material as THREE.Material).transparent = true;
  grid.position.set(W / 2, 0.002, P / 2);
  radice.add(grid);

  const muri = (['sopra', 'sotto', 'sinistra', 'destra'] as const).map((l) => muro(g, l, g.aperture ?? []));
  muri.forEach((x) => radice.add(x.mesh));

  const posizioni = new Map<string, THREE.Vector3>();
  const nodi = new Map<string, THREE.Object3D>(); // mobili ed elementi per id (per spostarli e inquadrarli)
  for (const mo of dati.mobili) {
    const grp = costruisciMobile(mo, dati);
    grp.position.set(m(mo.x ?? d.l / 2), m(mo.z ?? 0), m(mo.y ?? d.p / 2));
    grp.rotation.y = -((mo.rotazione ?? 0) * Math.PI) / 180;
    radice.add(grp);
    nodi.set(mo.id, grp);
    const h = m(dimMobile(mo).h);
    posizioni.set(mo.id, new THREE.Vector3(grp.position.x, grp.position.y + h / 2, grp.position.z));
  }
  for (const a of dati.arredi) {
    const corpo = costruisciArredo(a, a.id === dati.evidArredo);
    const grp = new THREE.Group();
    if (a.rotX || a.rotZ) {
      // inclinato (es. bici appesa): si ruota il corpo e lo si rimette appoggiato e centrato
      const giro = new THREE.Group();
      giro.rotation.set(((a.rotX ?? 0) * Math.PI) / 180, 0, ((a.rotZ ?? 0) * Math.PI) / 180);
      giro.add(corpo);
      giro.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(giro);
      const c = bb.getCenter(new THREE.Vector3());
      giro.position.set(-c.x, -bb.min.y, -c.z);
      grp.add(giro);
    } else grp.add(corpo);
    delete corpo.userData.nodoArredo;
    grp.traverse((o) => (o.userData.arredoId = a.id));
    grp.userData.nodoArredo = a.id;
    grp.position.set(m(a.x), m(a.z ?? 0), m(a.y));
    grp.rotation.y = -(a.rotazione * Math.PI) / 180;
    radice.add(grp);
    nodi.set(a.id, grp);
    posizioni.set(a.id, new THREE.Vector3(grp.position.x, grp.position.y + m(dimArredo(a).h) / 2, grp.position.z));
  }
  // scatole e segnaposto per id
  // i nodi di scatole e oggetti sono quelli con le misure (dim)
  radice.traverse((o) => { if (o.userData.dim && o.userData.scatolaId) nodi.set(o.userData.scatolaId, o); if (o.userData.dim && o.userData.oggettoId) nodi.set(o.userData.oggettoId, o); });
  return { radice, muri, posizioni, nodi, W, P, H: m(d.h) };
}
