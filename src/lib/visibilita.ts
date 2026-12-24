// Cosa si vede nel 3D: solo ciò che sta nella direzione in cui si guarda.
// Ogni mobile, oggetto o scatola a terra "appartiene" alla parete a cui è appoggiato: quando la parete è dalla
// parte di chi guarda sparisce, e con lei tutto ciò che le sta appoggiato. Le pareti di lato restano (visione periferica).
import * as THREE from 'three';

export type Parete = { normale: THREE.Vector3; punto: THREE.Vector3 };
/** Le quattro pareti, nello stesso ordine di `costruisciScena().muri`. */
export const paretiDi = (muri: { normale: THREE.Vector3 }[], W: number, P: number): Parete[] =>
  muri.map((w) => ({ normale: w.normale, punto: new THREE.Vector3(w.normale.x < 0 ? W : 0, 0, w.normale.z < 0 ? P : 0) }));

const VICINO = 0.45; // m: fino a qui una cosa è "appoggiata" alla parete
/** Parete a cui è appoggiato un ingombro, o -1 se sta in mezzo alla stanza. In un angolo vince la parete lungo cui
 *  la cosa è stesa (la meno profonda), e a parità quella che ha alle spalle. */
export function pareteDi(bb: THREE.Box3, pareti: Parete[], fronte?: THREE.Vector3): number {
  let k = -1, best = Infinity;
  pareti.forEach((w, i) => {
    const n = w.normale, asse = n.x ? 'x' : 'z';
    const dist = Math.max(0, n[asse] > 0 ? bb.min[asse] : w.punto[asse] - bb.max[asse]);
    if (dist > VICINO) return;
    const voto = dist + (bb.max[asse] - bb.min[asse]) * 0.2 - (fronte && fronte.dot(n) > 0.9 ? 0.15 : 0);
    if (voto < best) { best = voto; k = i; }
  });
  return k;
}

const GRADI = Math.PI / 180;
export class Vista {
  /** pareti che ora non si disegnano */
  muri = new Set<number>();
  /** pareti di cui non si disegna nemmeno ciò che vi è appoggiato */
  cose = new Set<number>();
  private alto = false;
  private dir = new THREE.Vector3(0, 0, -1);
  constructor(public pareti: Parete[]) {}
  /** Le soglie per sparire e per ricomparire sono diverse: sul confine niente sfarfalla. */
  aggiorna(occhio: THREE.Vector3, verso: THREE.Vector3) {
    const d = new THREE.Vector3(verso.x - occhio.x, 0, verso.z - occhio.z), oriz = d.length();
    if (oriz > 0.05) this.dir.copy(d).divideScalar(oriz);
    const alzo = Math.atan2(occhio.y - verso.y, oriz);
    this.alto = alzo > (this.alto ? 64 : 68) * GRADI; // guardando dall'alto, come in pianta, si vede tutto
    this.pareti.forEach((w, i) => {
      const s = w.normale.x * (occhio.x - w.punto.x) + w.normale.z * (occhio.z - w.punto.z); // <0: l'occhio è oltre la parete
      const c = w.normale.dot(this.dir); // 1: la parete è esattamente alle spalle di chi guarda
      const gm = this.muri.has(i), gc = this.cose.has(i);
      const viaMuro = s < (gm ? 0.3 : 0.05) || (c > (gm ? 0.42 : 0.5) && s < (gm ? 1.5 : 1.2));
      const viaCose = viaMuro && !this.alto && c > (gc ? 0.24 : 0.32);
      if (viaMuro) this.muri.add(i); else this.muri.delete(i);
      if (viaCose) this.cose.add(i); else this.cose.delete(i);
    });
  }
  /** Guardando da `occhio` verso `verso`, ciò che sta sulla parete `i` sparirebbe? (per scegliere le inquadrature) */
  sparirebbe(i: number, occhio: THREE.Vector3, verso: THREE.Vector3) {
    if (i < 0) return false;
    const w = this.pareti[i], d = new THREE.Vector3(verso.x - occhio.x, 0, verso.z - occhio.z).normalize();
    return w.normale.dot(d) > 0.32 && w.normale.x * (occhio.x - w.punto.x) + w.normale.z * (occhio.z - w.punto.z) < 1.2;
  }
}
