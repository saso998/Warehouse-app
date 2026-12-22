// Vetrina del catalogo (solo sviluppo): ogni modello in un riquadro, alla misura tipica, con le luci dell'app.
// Si apre con `npx vite` → /strumenti/vetrina.html  (?cat=orto per una sola categoria, ?k=tosaerba,zappa per alcuni, ?s=300 grandezza, ?dietro)
// Accanto al nome: triangoli e, se il modello viene stirato in modo diseguale per avere le misure del catalogo, di quanto.
import * as THREE from 'three';
import { MODELLI } from '../src/lib/catalogo';
import { modelloOggetto } from '../src/lib/contenitori';
import { DETTAGLIATI, dettagliato } from '../src/lib/modelli/indice';
const qs = new URLSearchParams(location.search);
const cat = qs.get('cat'), ks = qs.get('k')?.split(',');
const lista = MODELLI.filter((m) => (!cat || m.cat === cat) && (!ks || ks.includes(m.k)) && (!qs.has('nuovi') || DETTAGLIATI[m.k]));
document.documentElement.style.setProperty('--c', String(+(qs.get('c') ?? 8)));
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
const S = +(qs.get('s') ?? 220); r.setSize(S, S); r.setPixelRatio(1);
r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
const g = document.getElementById('g')!;
let tot = 0;
for (const mod of lista) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e9e6df');
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f80, 1.4));
  const o = modelloOggetto({ id: mod.k, nome: mod.nome, modello: mod.k }, 10);
  scene.add(o); o.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(new THREE.Vector3()), dim = bb.getSize(new THREE.Vector3());
  const R = dim.length();
  const sun = new THREE.DirectionalLight(0xfff3e0, 1.6); sun.position.set(-0.6 * R, 1.4 * R, 0.8 * R); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.01, far: R * 4 }); sun.shadow.bias = -0.0005; scene.add(sun);
  const pav = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#cfcac0', roughness: 0.95 })); pav.receiveShadow = true; scene.add(pav);
  const dist = R * (+(qs.get('z') ?? 1)) * 1.62 + 0.05, cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100), v = qs.has('dietro') ? -1 : 1;
  cam.position.set(c.x + dist * 0.62 * v, c.y + dist * 0.42, c.z + dist * 0.72 * v); cam.lookAt(c);
  r.render(scene, cam);
  let tri = 0; o.traverse((x) => { const q = (x as THREE.Mesh).geometry; if (q) tri += (q.index ? q.index.count : q.attributes.position.count) / 3; }); tot += tri;
  let stiro = '';
  const d = dettagliato(mod.k, mod.colore);
  if (d) { const q = new THREE.Box3().setFromObject(d).getSize(new THREE.Vector3()), f = [mod.l / q.x, mod.h / q.y, mod.p / q.z]; if (Math.max(...f) / Math.min(...f) > 1.12) stiro = ' ⚠' + [q.x, q.z, q.y].map(Math.round).join('×'); }
  const t = document.createElement('div'); t.className = 't';
  const im = document.createElement('img'); im.src = r.domElement.toDataURL('image/jpeg', 0.9); im.style.width = '100%';
  const sp = document.createElement('span'); sp.textContent = `${mod.k} ${mod.l}×${mod.p}×${mod.h} ${(tri / 1000).toFixed(1)}k${stiro}`;
  t.append(im, sp); g.append(t);
}
(window as any).tri = `${lista.length} modelli, ${Math.round(tot)} triangoli`;
(window as any).pronto = lista.length || 1;
