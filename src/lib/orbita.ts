import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { S } from './store.svelte';

/** Rotazione lenta, con verso orizzontale e verticale scelti separatamente (Altro → impostazioni). */
export function versiRotazione(c: OrbitControls, velocita = 0.45) {
  c.rotateSpeed = velocita;
  const x = c as unknown as { _rotateLeft: (a: number) => void; _rotateUp: (a: number) => void };
  const sx = x._rotateLeft.bind(c), su = x._rotateUp.bind(c);
  x._rotateLeft = (a: number) => sx(S.rotazioneInvertita ? -a : a);
  x._rotateUp = (a: number) => su(S.verticaleInvertita ? -a : a);
}
