import * as THREE from 'three';
import { Kit, materiale } from './kit';
import { CASA } from './casa';
import { VEICOLI } from './veicoli';
import { MACCHINE } from './macchine';
import { ORTO } from './orto';
import { GARAGE } from './garage';
import { ALTRO } from './altro';
export const DETTAGLIATI: Record<string, (k: Kit) => void> = { ...CASA, ...VEICOLI, ...MACCHINE, ...ORTO, ...GARAGE, ...ALTRO };
const fatti = new Map<string, [string, THREE.BufferGeometry][]>();
/** Modello dettagliato alla sua misura tipica (cm), o undefined se non c'è. */
export function dettagliato(nome: string, colore: string): THREE.Group | undefined {
  const f = DETTAGLIATI[nome];
  if (!f) return undefined;
  let p = fatti.get(nome);
  if (!p) { const k = new Kit(); f(k); p = k.finito(); fatti.set(nome, p); }
  const g = new THREE.Group();
  for (const [m, geo] of p) {
    const me = new THREE.Mesh(geo, materiale(m, colore));
    me.castShadow = !me.material.transparent; me.receiveShadow = true;
    g.add(me);
  }
  return g;
}
