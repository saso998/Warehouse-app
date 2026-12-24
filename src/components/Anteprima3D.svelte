<script lang="ts">
  // Com'è la cosa che si sta modificando: lo stesso modello della mappa, dal vivo.
  // Resta in alto mentre si scorre la scheda; passandoci il dito si gira per vederla da ogni lato.
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import Icona from './Icona.svelte';
  import { modelloScatola, modelloOggetto } from '../lib/contenitori';
  import type { Oggetto, Scatola } from '../lib/types';
  let { scatola, oggetto, didascalia = '' }: { scatola?: Scatola; oggetto?: Oggetto; didascalia?: string } = $props();

  let box: HTMLDivElement;
  let manca = $state(false), toccata = $state(false);
  let renderer: THREE.WebGLRenderer | undefined;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 2, 0.01, 200), centro = new THREE.Vector3();
  let nodo: THREE.Object3D | null = null, raggio = 0.3, gir = 0.6, alza = 0.42, raf = 0, vg = 0;
  const sole = new THREE.DirectionalLight(0xfff3e0, 1.7);
  const terra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.22 }));

  function disegna() {
    if (!renderer) return;
    const d = (raggio / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.12;
    camera.position.set(centro.x + Math.sin(gir) * Math.cos(alza) * d, centro.y + Math.sin(alza) * d, centro.z + Math.cos(gir) * Math.cos(alza) * d);
    camera.near = d / 50; camera.far = d * 4; camera.updateProjectionMatrix(); camera.lookAt(centro.x, centro.y - raggio * 0.1, centro.z);
    renderer.render(scene, camera);
  }
  /** Un disegno solo per fotogramma; dopo il dito, la cosa rallenta con dolcezza. */
  function presto() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; if (Math.abs(vg) > 0.002) { gir += vg; vg *= 0.92; presto(); } disegna(); });
  }
  function rifai() {
    if (!renderer) return;
    if (nodo) scene.remove(nodo);
    const g = new THREE.Group();
    if (scatola) {
      const w = (scatola.larghezza || 40) / 100, d = (scatola.profondita || 40) / 100, h = (scatola.altezza || 30) / 100;
      const m = modelloScatola(scatola, w, h, d); m.position.y = h / 2; g.add(m);
    } else if (oggetto) g.add(modelloOggetto(oggetto, 100));
    nodo = g; scene.add(g); g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g);
    bb.getCenter(centro); raggio = Math.max(0.03, bb.getSize(new THREE.Vector3()).length() / 2);
    terra.position.set(centro.x, bb.min.y - 0.0005, centro.z); terra.scale.setScalar(raggio * 8);
    sole.position.set(centro.x - raggio * 2, centro.y + raggio * 4, centro.z + raggio * 2.5); sole.target.position.copy(centro);
    Object.assign(sole.shadow.camera, { left: -raggio * 1.6, right: raggio * 1.6, top: raggio * 1.6, bottom: -raggio * 1.6, near: raggio * 0.2, far: raggio * 12 });
    sole.shadow.camera.updateProjectionMatrix(); sole.shadow.normalBias = raggio * 0.01;
    presto();
  }
  onMount(() => {
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { manca = true; return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    sole.castShadow = true; sole.shadow.mapSize.set(1024, 1024); terra.receiveShadow = true;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f80, 1.5), sole, sole.target, terra);
    box.prepend(renderer.domElement); renderer.domElement.style.display = 'block';
    const misura = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer!.setSize(w, h); camera.aspect = w / h; presto(); };
    const ro = new ResizeObserver(misura); ro.observe(box); misura(); rifai();
    // la scritta a stencil delle scatole arriva col suo font
    document.fonts?.ready.then(() => rifai()).catch(() => {});
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer?.dispose(); renderer?.forceContextLoss(); renderer = undefined; };
  });
  const chiave = $derived(JSON.stringify(scatola ?? oggetto));
  $effect(() => { chiave; rifai(); });

  let ult: { x: number; y: number; id: number } | null = null;
  function giu(e: PointerEvent) { ult = { x: e.clientX, y: e.clientY, id: e.pointerId }; vg = 0; box.setPointerCapture(e.pointerId); }
  function muovi(e: PointerEvent) {
    if (!ult || e.pointerId !== ult.id) return;
    vg = -(e.clientX - ult.x) * 0.011; gir += vg; // la cosa segue il dito
    alza = Math.min(1.45, Math.max(-0.45, alza + (e.clientY - ult.y) * 0.009));
    ult = { ...ult, x: e.clientX, y: e.clientY }; toccata = true;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; disegna(); });
  }
  function su() { ult = null; presto(); }
</script>

{#if !manca}
  <div class="ant" bind:this={box} role="img" aria-label="Anteprima: passaci il dito per girarla" onpointerdown={giu} onpointermove={muovi} onpointerup={su} onpointercancel={su}>
    {#if didascalia}<span class="did">{didascalia}</span>{/if}
    {#if !toccata}<span class="sug"><Icona n="gira" s={14} /> Passaci il dito per girarla</span>{/if}
  </div>
{/if}

<style>
  .ant { position: sticky; top: -8px; z-index: 2; flex: none; height: clamp(150px, 25dvh, 230px); border-radius: 18px; overflow: hidden; touch-action: none; cursor: grab; background: radial-gradient(circle at 50% 38%, var(--card), var(--fill)); box-shadow: 0 6px 16px #0000001f; user-select: none; -webkit-user-select: none; }
  .did, .sug { position: absolute; bottom: 8px; font-size: 12.5px; font-weight: 600; color: var(--ink2); pointer-events: none; }
  .did { left: 12px; }
  .sug { right: 12px; display: inline-flex; align-items: center; gap: 4px; font-weight: 500; }
</style>
