<script lang="ts">
  import { versiRotazione } from '../lib/orbita';
  // Vista 3D del magazzino: si ruota con un dito, si zooma con due.
  // I muri dal lato della telecamera diventano trasparenti per vedere dentro.
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { S, mag, mobiliDi, pavimentoDi, layoutPezzi } from '../lib/store.svelte';
  import { costruisciScena } from '../lib/scena3d';
  import { Vista, paretiDi, pareteDi } from '../lib/visibilita';
  import type { Magazzino, Mobile } from '../lib/types';

  let {
    magazzinoId, magazzino, evidMobile, evidScatola, evidVano, anteprima,
    onmobile, onscatola, altezza = '56vh',
  }: {
    magazzinoId: string;
    magazzino?: Magazzino;
    evidMobile?: string;
    evidScatola?: string;
    evidVano?: string;
    anteprima?: Mobile;
    onmobile?: (id: string) => void;
    onscatola?: (id: string) => void;
    altezza?: string;
  } = $props();

  let box: HTMLDivElement;
  let errore = $state('');
  let renderer: THREE.WebGLRenderer | undefined;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  const scene = new THREE.Scene();
  let corrente: ReturnType<typeof costruisciScena> | null = null;
  let primaVolta = true;
  let vistaOra: Vista | null = null;
  let cose = new Map<THREE.Object3D, number>();

  function disegna() {
    if (!renderer || !corrente) return;
    // si vede solo ciò che sta nella direzione in cui si guarda (stesse regole della mappa grande)
    vistaOra!.aggiorna(camera.position, controls.target);
    corrente.muri.forEach((w, i) => (w.mesh.visible = !vistaOra!.muri.has(i)));
    for (const [n, parete] of cose) n.visible = !vistaOra!.cose.has(parete);
    renderer.render(scene, camera);
  }

  function libera(o: THREE.Object3D) {
    o.traverse((x) => {
      const mesh = x as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const mt of mats) { (mt as THREE.MeshStandardMaterial).map?.dispose(); if ((mt as THREE.Material).userData?.temp) mt.dispose(); }
      if ((x as THREE.Sprite).isSprite) { (x as THREE.Sprite).material.map?.dispose(); (x as THREE.Sprite).material.dispose(); }
    });
  }

  function ricostruisci() {
    const g = magazzino ?? mag(magazzinoId);
    if (!g || !renderer) return;
    const mobili = mobiliDi(magazzinoId).filter((m) => m.id !== anteprima?.id).concat(anteprima ? [anteprima] : []);
    const pav = pavimentoDi(magazzinoId); // le cose appoggiate a terra (auto, bici, pilastri…)
    if (corrente) { scene.remove(corrente.radice); libera(corrente.radice); }
    corrente = costruisciScena({
      magazzino: g, mobili: pav ? [...mobili, pav] : mobili, vani: S.vani, scatole: S.scatole,
      layout: (vanoId, larghezza, profondita) => layoutPezzi(vanoId, larghezza, undefined, profondita),
      evidMobile: evidMobile ?? anteprima?.id, evidScatola, evidVano,
    });
    scene.add(corrente.radice);
    corrente.radice.updateMatrixWorld(true);
    vistaOra = new Vista(paretiDi(corrente.muri, corrente.W, corrente.P));
    cose = new Map();
    for (const [id, n] of corrente.nodi) {
      // il mobile che si sta mettendo e le cose impilate o dentro altre restano come sono
      if (id === anteprima?.id || id === evidMobile || id === pav?.id) continue;
      if (!n.userData.nodoMobile && (n.parent?.userData.nodoMobile || S.oggetti.find((o) => o.id === id)?.posizione?.sopraId || S.scatole.find((o) => o.id === id)?.posizione?.sopraId)) continue;
      cose.set(n, pareteDi(new THREE.Box3().setFromObject(n), vistaOra.pareti));
    }
    if (primaVolta) {
      primaVolta = false;
      const { W, P, H } = corrente;
      const fuoco = (evidMobile && corrente.posizioni.get(evidMobile)) || null;
      if (fuoco) {
        controls.target.copy(fuoco);
        camera.position.set(fuoco.x + 1.6, fuoco.y + 2.2, fuoco.z + 3.2);
        // guarda il mobile dal suo davanti
        const mo = mobili.find((m) => m.id === evidMobile);
        if (mo) {
          const r = -((mo.rotazione ?? 0) * Math.PI) / 180;
          const davanti = new THREE.Vector3(Math.sin(r), 0, Math.cos(r));
          camera.position.copy(fuoco).addScaledVector(davanti, 3.2).add(new THREE.Vector3(0.6, 1.4, 0));
        }
      } else {
        controls.target.set(W / 2, 0.6, P / 2);
        const dist = Math.max(W, P) * 1.05 + H;
        camera.position.set(W / 2 + dist * 0.35, dist * 0.8, P / 2 + dist * 0.75);
      }
      controls.maxDistance = Math.max(W, P) * 3;
      controls.update();
    }
    disegna();
  }

  onMount(() => {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      errore = 'Questo dispositivo non riesce a mostrare il 3D.';
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    box.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';

    scene.background = new THREE.Color('#e9e6df');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f80, 1.4));
    const sole = new THREE.DirectionalLight(0xfff3e0, 1.6);
    sole.position.set(-6, 14, 8); sole.castShadow = true;
    sole.shadow.mapSize.set(2048, 2048);
    Object.assign(sole.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
    sole.shadow.bias = -0.0005;
    scene.add(sole);
    scene.add(sole.target);

    camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 0.8;
    controls.enableDamping = false;
    versiRotazione(controls);
    controls.addEventListener('change', disegna);

    const ridimensiona = () => {
      const w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      renderer!.setSize(w, h, false);
      renderer!.domElement.style.width = w + 'px';
      renderer!.domElement.style.height = h + 'px';
      camera.aspect = w / h; camera.updateProjectionMatrix();
      disegna();
    };
    const ro = new ResizeObserver(ridimensiona);
    ro.observe(box);
    ridimensiona();

    // tocco senza trascinare = selezione
    const ray = new THREE.Raycaster();
    let giu = { x: 0, y: 0 };
    const down = (e: PointerEvent) => (giu = { x: e.clientX, y: e.clientY });
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - giu.x, e.clientY - giu.y) > 6 || !corrente) return;
      const r = renderer!.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hits = ray.intersectObject(corrente.radice, true).filter((h) => {
        const mt = (h.object as THREE.Mesh).material as THREE.Material;
        return !(mt && 'opacity' in mt && (mt as THREE.MeshStandardMaterial).opacity < 0.3);
      });
      for (const h of hits) {
        const u = h.object.userData;
        if (u.scatolaId && onscatola) { onscatola(u.scatolaId); return; }
        if (u.mobileId && onmobile) { onmobile(u.mobileId); return; }
      }
    };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointerup', up);

    ricostruisci();
    return () => {
      ro.disconnect();
      controls.dispose();
      if (corrente) libera(corrente.radice);
      renderer?.dispose();
      renderer?.forceContextLoss();
    };
  });

  // ricostruisce la scena quando cambiano i dati o l'anteprima
  $effect(() => {
    S.rev; magazzino; anteprima; evidMobile; evidScatola; evidVano;
    // legge in profondità le anteprime (sono oggetti che cambiano a ogni modifica del modulo)
    JSON.stringify(magazzino); JSON.stringify(anteprima);
    if (renderer) ricostruisci();
  });
</script>

<div class="v3d" bind:this={box} style="height:{altezza}">
  {#if errore}<div class="err">{errore}</div>{/if}
</div>

<style>
  .v3d { position: relative; width: 100%; border-radius: 12px; overflow: hidden; background: var(--fill); }
  .err { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ink2); padding: 20px; text-align: center; }
</style>
