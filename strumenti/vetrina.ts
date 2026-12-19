// Vetrina del catalogo (solo sviluppo): ogni modello in un riquadro, alla misura tipica.
// Si apre con `npx vite` → /strumenti/vetrina.html  (?cat=orto per una sola categoria, ?k=tosaerba,zappa per alcuni)
import * as THREE from 'three';
import { MODELLI } from '../src/lib/catalogo';
import { modelloOggetto } from '../src/lib/contenitori';
const qs = new URLSearchParams(location.search);
const cat = qs.get('cat'), ks = qs.get('k')?.split(',');
const lista = MODELLI.filter((m) => (!cat || m.cat === cat) && (!ks || ks.includes(m.k)));
const cols = +(qs.get('c') ?? 8);
document.documentElement.style.setProperty('--c', String(cols));
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
const S = 220; r.setSize(S, S); r.setPixelRatio(1);
const g = document.getElementById('g')!;
for (const mod of lista) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#f4f2ed');
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8070', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 1.8); sun.position.set(2, 4, 3); scene.add(sun);
  const o = modelloOggetto({ id: mod.k, nome: mod.nome, modello: mod.k }, 10);
  scene.add(o);
  const bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(new THREE.Vector3()), dim = bb.getSize(new THREE.Vector3());
  const dist = Math.max(dim.x, dim.y, dim.z) * 1.7 + 0.1;
  const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  cam.position.set(c.x + dist * 0.75, c.y + dist * 0.45, c.z + dist * 0.85); cam.lookAt(c);
  r.render(scene, cam);
  const t = document.createElement('div'); t.className = 't';
  const im = document.createElement('img'); im.src = r.domElement.toDataURL(); im.style.width = '100%';
  const sp = document.createElement('span'); sp.textContent = `${mod.nome} ${mod.l}×${mod.p}×${mod.h}`;
  t.append(im, sp); g.append(t);
}
(window as any).pronto = lista.length;
