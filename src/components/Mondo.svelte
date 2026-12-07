<script lang="ts">
  // Il "mondo" 3D del magazzino: qui si guarda, si cerca, si seleziona e si sposta tutto.
  //  - un dito: gira la scena · due dita: zoom e spostamento
  //  - tocco: seleziona (scatola, oggetto, ripiano, cassetto, mobile, elemento)
  //  - trascina ciò che è selezionato: lo sposti (le scatole sui ripiani o sopra altre scatole,
  //    i mobili e gli elementi sul pavimento)
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import Icona from './Icona.svelte';
  import {
    S, mag, mob, scat, ogg, vano, arredo, mobiliDi, arrediDi, layoutVano, layoutOggetti, nomeMobile, nomeScatola,
    percorsoScatola, percorsoOggetto, percorsoVano, oggettiIn, scatoleIn, posizionaScatola, posizionaOggetto,
    salvaMobile, salvaArredo, impronta, dimMagazzino,
  } from '../lib/store.svelte';
  import { costruisciScena } from '../lib/scena3d';
  import { cerca } from '../lib/ricerca';
  import { TIPI_ARREDO, improntaDi } from '../lib/geometria';
  import { nav, apri, vai, avvisa } from '../lib/nav.svelte';

  let { magazzinoId, focus, altezza = '70dvh' }: { magazzinoId: string; focus?: string; altezza?: string } = $props();

  type Sel =
    | { tipo: 'scatola' | 'oggetto' | 'mobile' | 'arredo'; id: string }
    | { tipo: 'vano'; id: string; punto?: { x: number; z: number } };
  let sel = $state<Sel | null>(null);
  let modo = $state<'naviga' | 'nuovaScatola' | 'nuovoOggetto' | 'spostaQui'>('naviga');
  let menuPiu = $state(false);
  let q = $state('');
  let errore = $state('');
  let trascinando = $state(false);

  let box: HTMLDivElement;
  let renderer: THREE.WebGLRenderer | undefined;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  const scene = new THREE.Scene();
  let corrente: ReturnType<typeof costruisciScena> | null = null;
  let contorno: THREE.Object3D | null = null;
  let primaVolta = true;
  let sporco = true;
  let animazione: { da: [THREE.Vector3, THREE.Vector3]; a: [THREE.Vector3, THREE.Vector3]; t0: number; dur: number } | null = null;

  const m = (cm: number) => cm / 100;

  // ---------------------------------------------------------------------------
  // costruzione della scena
  // ---------------------------------------------------------------------------
  function ricostruisci() {
    const g = mag(magazzinoId);
    if (!g || !renderer) return;
    if (corrente) { scene.remove(corrente.radice); libera(corrente.radice); }
    corrente = costruisciScena({
      magazzino: g, mobili: mobiliDi(magazzinoId), arredi: arrediDi(magazzinoId), vani: S.vani, scatole: S.scatole,
      layout: (vanoId, larghezza, profondita) => layoutVano(vanoId, larghezza, undefined, profondita),
      oggetti: (vanoId, larghezza, dopo) => layoutOggetti(vanoId, larghezza, dopo),
      evidVano: sel?.tipo === 'vano' ? sel.id : undefined, // un cassetto selezionato si apre
    });
    scene.add(corrente.radice);
    if (primaVolta) { primaVolta = false; inquadraTutto(false); }
    fantasmi = [];
    evidenzia();
    aggiornaOstacoli();
    sporco = true;
  }

  function libera(o: THREE.Object3D) {
    o.traverse((x) => {
      const mesh = x as THREE.Mesh;
      if (mesh.geometry && !(mesh.geometry as THREE.BufferGeometry).userData?.condivisa) mesh.geometry.dispose?.();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const mt of mats) { (mt as THREE.MeshStandardMaterial).map?.dispose(); if ((mt as THREE.Material).userData?.temp) mt.dispose(); }
      if ((x as THREE.Sprite).isSprite) { (x as THREE.Sprite).material.map?.dispose(); (x as THREE.Sprite).material.dispose(); }
    });
  }

  // contorno arancione e leggera tinta su ciò che è selezionato
  let tinte: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  function tingi(nodo: THREE.Object3D) {
    nodo.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.superficie) return;
      tinte.push([mesh, mesh.material]);
      const cl = (mt: THREE.Material) => {
        const c = (mt as THREE.MeshStandardMaterial).clone();
        if ('emissive' in c) { c.emissive = new THREE.Color('#e8951c'); c.emissiveIntensity = 0.28; }
        c.userData = { ...c.userData, temp: true };
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cl) : cl(mesh.material);
    });
  }
  function evidenzia() {
    if (contorno) { contorno.parent?.remove(contorno); contorno = null; }
    for (const [mesh, orig] of tinte) {
      const now = mesh.material;
      (Array.isArray(now) ? now : [now]).forEach((x) => x.dispose());
      mesh.material = orig;
    }
    tinte = [];
    if (!corrente || !sel) { sporco = true; return; }
    if (sel.tipo === 'vano') {
      const vid = sel.id;
      let surf: THREE.Object3D | undefined;
      corrente.radice.traverse((o) => { if (o.userData.superficieDi === vid) surf = o; });
      if (surf) {
        const piano = surf.children.find((c) => c.userData.superficie) as THREE.Mesh | undefined;
        if (piano) {
          const evid = new THREE.Mesh(piano.geometry, new THREE.MeshBasicMaterial({ color: '#e8951c', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
          evid.position.copy(piano.position); evid.position.y += 0.004; evid.rotation.copy(piano.rotation);
          evid.renderOrder = 5;
          surf.add(evid); contorno = evid;
        }
      } else {
        // cassetto: contorno sul frontale
        let fr: THREE.Object3D | undefined;
        corrente.radice.traverse((o) => { if (o.userData.vanoId === vid && !o.userData.superficie && (o as THREE.Mesh).isMesh && !o.userData.scatolaId && !o.userData.oggettoId) fr ??= o; });
        if (fr) { const h = new THREE.BoxHelper(fr, 0xe8951c); scene.add(h); contorno = h; }
      }
    } else {
      const nodo = corrente.nodi.get(sel.id);
      if (nodo) { const h = new THREE.BoxHelper(nodo, 0xe8951c); scene.add(h); contorno = h; tingi(nodo); }
    }
    sporco = true;
  }

  // mobili ed elementi tra la telecamera e ciò che si guarda diventano trasparenti (es. l'auto davanti allo scaffale)
  let fantasmi: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  function aggiornaOstacoli() {
    for (const [mesh, orig] of fantasmi) {
      const now = mesh.material;
      (Array.isArray(now) ? now : [now]).forEach((x) => x.dispose());
      mesh.material = orig;
    }
    fantasmi = [];
    if (!corrente || drag) return;
    const da = camera.position.clone();
    const nodiDavanti = new Set<THREE.Object3D>();
    const selId = sel?.id;
    const dist = da.distanceTo(controls.target);
    // alcuni raggi verso il punto guardato e attorno a lui
    for (const off of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.25]]) {
      const verso = controls.target.clone().add(new THREE.Vector3(off[0], off[1], 0));
      const r = new THREE.Raycaster(da, verso.sub(da).normalize(), 0.05, Math.max(0.1, dist - 0.6));
      r.camera = camera;
      for (const h of r.intersectObject(corrente.radice, true)) {
        let n: THREE.Object3D | null = h.object;
        while (n && !n.userData.nodoMobile && !n.userData.nodoArredo) n = n.parent;
        if (n && n.userData.nodoMobile !== selId && n.userData.nodoArredo !== selId) {
          // non nascondere il mobile che contiene la scatola selezionata
          let contiene = false;
          if (selId) n.traverse((o) => { if (o.userData.scatolaId === selId || o.userData.oggettoId === selId || o.userData.superficieDi === selId || o.userData.vanoId === selId) contiene = true; });
          if (!contiene) nodiDavanti.add(n);
        }
      }
    }
    for (const n of nodiDavanti) n.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.superficie) return;
      fantasmi.push([mesh, mesh.material]);
      const cl = (mt: THREE.Material) => { const c = mt.clone(); c.transparent = true; c.opacity = 0.15; c.depthWrite = false; c.userData = { ...c.userData, temp: true }; return c; };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cl) : cl(mesh.material);
    });
    sporco = true;
  }

  // ---------------------------------------------------------------------------
  // telecamera
  // ---------------------------------------------------------------------------
  function vola(target: THREE.Vector3, pos: THREE.Vector3, dur = 550) {
    animazione = { da: [controls.target.clone(), camera.position.clone()], a: [target, pos], t0: performance.now(), dur };
  }
  function inquadraTutto(anima = true) {
    if (!corrente) return;
    const { W, P, H } = corrente;
    const t = new THREE.Vector3(W / 2, 0.6, P / 2);
    const dist = Math.max(W, P) * 1.0 + H;
    const p = new THREE.Vector3(W / 2 + dist * 0.3, dist * 0.85, P / 2 + dist * 0.75);
    if (anima) vola(t, p); else { controls.target.copy(t); camera.position.copy(p); controls.update(); }
    controls.maxDistance = Math.max(W, P) * 3;
  }
  function dallAlto() {
    if (!corrente) return;
    const { W, P } = corrente;
    vola(new THREE.Vector3(W / 2, 0, P / 2), new THREE.Vector3(W / 2, Math.max(W, P) * 1.25, P / 2 + 0.01));
  }
  /** Avvicina la telecamera a un oggetto, guardandolo dal davanti del suo mobile. */
  function inquadra(id: string) {
    const nodo = corrente?.nodi.get(id);
    if (!nodo) return;
    const b = new THREE.Box3().setFromObject(nodo);
    const c = b.getCenter(new THREE.Vector3());
    const size = b.getSize(new THREE.Vector3()).length();
    // direzione "davanti": per scatole e oggetti quella del mobile che le contiene
    let mobileNodo: THREE.Object3D | null = nodo;
    while (mobileNodo && !mobileNodo.userData.nodoMobile && !mobileNodo.userData.nodoArredo) mobileNodo = mobileNodo.parent;
    const dir = new THREE.Vector3(0, 0, 1);
    if (mobileNodo) dir.applyQuaternion(mobileNodo.getWorldQuaternion(new THREE.Quaternion()));
    const dist = Math.max(2.3, size * 2.6);
    // il punto guardato sta un po' più in basso, così l'oggetto resta sopra la barra in fondo
    const t = c.clone().add(new THREE.Vector3(0, -dist * 0.16, 0));
    const pos = c.clone().addScaledVector(dir, dist).add(new THREE.Vector3(0, dist * 0.35, 0));
    vola(t, pos);
  }

  // ---------------------------------------------------------------------------
  // tocchi, selezione e trascinamento
  // ---------------------------------------------------------------------------
  const ray = new THREE.Raycaster();
  const ndc = (e: PointerEvent) => {
    const r = renderer!.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  function colpi(e: PointerEvent, oggetti?: THREE.Object3D[]) {
    ray.setFromCamera(ndc(e), camera);
    const lista = oggetti ? ray.intersectObjects(oggetti, false) : ray.intersectObject(corrente!.radice, true);
    return lista.filter((h) => {
      const mt = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (h.object === contorno) return false;
      if (mt && !Array.isArray(mt) && mt.transparent && mt.opacity < 0.3 && !h.object.userData.superficie) return false; // muri trasparenti
      return true;
    });
  }
  /** Primo elemento significativo sotto il dito. */
  function scegli(e: PointerEvent): (Sel & { punto3d?: THREE.Vector3; obj?: THREE.Object3D }) | null {
    if (!corrente) return null;
    for (const h of colpi(e)) {
      const u = h.object.userData;
      if (u.scatolaId) return { tipo: 'scatola', id: u.scatolaId, obj: h.object };
      if (u.oggettoId) return { tipo: 'oggetto', id: u.oggettoId, obj: h.object };
      if (u.superficie) {
        const loc = (u.rif as THREE.Object3D).worldToLocal(h.point.clone());
        return { tipo: 'vano', id: u.vanoId, punto: { x: loc.x * 100, z: -loc.z * 100 }, obj: h.object };
      }
      if (u.vanoId) return { tipo: 'vano', id: u.vanoId, obj: h.object }; // frontale di un cassetto
      if (u.mobileId) return { tipo: 'mobile', id: u.mobileId, obj: h.object };
      if (u.arredoId) return { tipo: 'arredo', id: u.arredoId, obj: h.object };
    }
    return null;
  }

  // --- trascinamento ---
  type Drag =
    | { tipo: 'scatola' | 'oggetto'; id: string; w: number; h: number; d: number; ghost: THREE.Mesh; esclusi: Set<string>; meta: null | { vanoId: string; x: number; z: number } | { vanoId: string; sopraId: string } }
    | { tipo: 'mobile' | 'arredo'; id: string; nodo: THREE.Object3D; offset: THREE.Vector3; w: number; h: number; x: number; y: number };
  let drag: Drag | null = null;
  const pavimento = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function sopraDi(id: string): Set<string> {
    // la scatola e tutte quelle impilate sopra (non si può impilare su sé stessi)
    const out = new Set([id]);
    let cambiato = true;
    while (cambiato) {
      cambiato = false;
      for (const s of S.scatole) if (s.posizione?.sopraId && out.has(s.posizione.sopraId) && !out.has(s.id)) { out.add(s.id); cambiato = true; }
    }
    return out;
  }

  function iniziaTrascina(e: PointerEvent): boolean {
    if (!sel || !corrente || sel.tipo === 'vano') return false;
    const hit = scegli(e);
    if (!hit || hit.id !== sel.id) return false;
    if (sel.tipo === 'scatola' || sel.tipo === 'oggetto') {
      const nodo = corrente.nodi.get(sel.id) as THREE.Mesh | undefined;
      if (!nodo) return false;
      const bb = new THREE.Box3().setFromObject(nodo).getSize(new THREE.Vector3());
      const s = sel.tipo === 'scatola' ? scat(sel.id) : undefined;
      const w = s?.larghezza ?? (sel.tipo === 'oggetto' ? 12 : 40), h = s?.altezza ?? (sel.tipo === 'oggetto' ? 10 : 30), d = s?.profondita ?? (sel.tipo === 'oggetto' ? 12 : 40);
      const ghost = new THREE.Mesh(new THREE.BoxGeometry(m(w), m(h), m(d)), new THREE.MeshStandardMaterial({ color: '#e8951c', transparent: true, opacity: 0.55, emissive: new THREE.Color('#e8951c'), emissiveIntensity: 0.3 }));
      ghost.position.copy(nodo.getWorldPosition(new THREE.Vector3()));
      ghost.quaternion.copy(nodo.getWorldQuaternion(new THREE.Quaternion()));
      scene.add(ghost);
      const esclusi = sel.tipo === 'scatola' ? sopraDi(sel.id) : new Set([sel.id]);
      corrente.radice.traverse((o) => { if (esclusi.has(o.userData.scatolaId) || o.userData.oggettoId === sel!.id) o.visible = false; });
      if (contorno) contorno.visible = false;
      drag = { tipo: sel.tipo, id: sel.id, w, h, d, ghost, esclusi, meta: null };
      void bb;
    } else {
      const nodo = corrente.nodi.get(sel.id);
      if (!nodo) return false;
      ray.setFromCamera(ndc(e), camera);
      const p = ray.ray.intersectPlane(pavimento, new THREE.Vector3());
      if (!p) return false;
      const f = sel.tipo === 'mobile' ? impronta(mob(sel.id)!) : (() => { const a = arredo(sel!.id)!; return improntaDi(a.larghezza, a.profondita, a.rotazione); })();
      drag = { tipo: sel.tipo, id: sel.id, nodo, offset: nodo.position.clone().sub(p).setY(0), w: f.w, h: f.h, x: nodo.position.x * 100, y: nodo.position.z * 100 };
    }
    trascinando = true;
    return true;
  }

  function muoviTrascina(e: PointerEvent) {
    if (!drag || !corrente) return;
    if (drag.tipo === 'scatola' || drag.tipo === 'oggetto') {
      const dd = drag;
      // bersagli: piani dei ripiani e facce di sopra delle scatole (per impilare)
      const bersagli: THREE.Object3D[] = [];
      corrente.radice.traverse((o) => {
        if (o.userData.superficie) bersagli.push(o);
        else if (dd.tipo === 'scatola' && o.userData.scatolaId && !dd.esclusi.has(o.userData.scatolaId) && (o as THREE.Mesh).isMesh) bersagli.push(o);
      });
      const h = colpi(e, bersagli)[0];
      if (!h) return;
      const mat = dd.ghost.material as THREE.MeshStandardMaterial;
      if (h.object.userData.scatolaId) {
        const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
        if (n.y < 0.5) return; // si impila solo appoggiando sopra
        const sotto = h.object as THREE.Mesh;
        const hs = (sotto.geometry as THREE.BoxGeometry).parameters.height;
        dd.ghost.position.copy(sotto.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, hs / 2 + m(dd.h) / 2 + 0.005, 0));
        dd.ghost.quaternion.copy(sotto.getWorldQuaternion(new THREE.Quaternion()));
        dd.meta = { vanoId: sotto.userData.vanoId, sopraId: sotto.userData.scatolaId };
        mat.color.set('#2f8a4c'); mat.emissive.set('#2f8a4c');
      } else {
        const u = h.object.userData;
        const surf = u.rif as THREE.Object3D;
        const loc = surf.worldToLocal(h.point.clone());
        const x = Math.round(loc.x * 100 - dd.w / 2);
        const z = Math.round(Math.max(0, Math.min(u.dcm - dd.d, -loc.z * 100 - dd.d / 2)));
        dd.ghost.position.copy(surf.localToWorld(new THREE.Vector3(m(x + dd.w / 2), m(Math.min(dd.h, u.altcm) / 2) + 0.003, -m(z + dd.d / 2))));
        dd.ghost.quaternion.copy(surf.getWorldQuaternion(new THREE.Quaternion()));
        dd.meta = { vanoId: u.vanoId, x, z };
        const troppoAlta = dd.h > u.altcm + 0.5;
        mat.color.set(troppoAlta ? '#c23a2b' : '#e8951c'); mat.emissive.set(troppoAlta ? '#c23a2b' : '#e8951c');
      }
    } else {
      ray.setFromCamera(ndc(e), camera);
      const p = ray.ray.intersectPlane(pavimento, new THREE.Vector3());
      if (!p) return;
      const dm = drag as Extract<Drag, { nodo: THREE.Object3D }>;
      const dim = dimMagazzino(mag(magazzinoId));
      const snap = (v: number) => Math.round(v / 5) * 5;
      const x = Math.min(dim.l - dm.w / 2, Math.max(dm.w / 2, snap((p.x + dm.offset.x) * 100)));
      const y = Math.min(dim.p - dm.h / 2, Math.max(dm.h / 2, snap((p.z + dm.offset.z) * 100)));
      dm.x = x; dm.y = y;
      dm.nodo.position.x = m(x); dm.nodo.position.z = m(y);
      if (contorno) (contorno as THREE.BoxHelper).update?.();
    }
    sporco = true;
  }

  async function fineTrascina(annulla = false) {
    const dd = drag;
    drag = null; trascinando = false;
    if (!dd) return;
    try {
      if (dd.tipo === 'scatola' || dd.tipo === 'oggetto') {
        scene.remove(dd.ghost); dd.ghost.geometry.dispose(); (dd.ghost.material as THREE.Material).dispose();
        if (!annulla && dd.meta) {
          if (dd.tipo === 'scatola') await posizionaScatola(dd.id, dd.meta.vanoId, 'sopraId' in dd.meta ? { sopraId: dd.meta.sopraId } : { x: dd.meta.x, profondita: dd.meta.z });
          else if (!('sopraId' in dd.meta)) await posizionaOggetto(dd.id, dd.meta.vanoId, dd.meta.x, dd.meta.z);
          avvisa('sopraId' in (dd.meta ?? {}) ? 'Impilata' : 'Spostata');
        } else ricostruisci();
      } else if (!annulla) {
        const dm = dd as Extract<Drag, { nodo: THREE.Object3D }>;
        if (dm.tipo === 'mobile') { const mm = mob(dm.id); if (mm) await salvaMobile({ ...mm, x: dm.x, y: dm.y }); }
        else { const a = arredo(dm.id); if (a) await salvaArredo({ ...a, x: dm.x, y: dm.y }); }
      } else ricostruisci();
    } catch (err) { avvisa((err as Error).message); ricostruisci(); }
  }

  function tocca(e: PointerEvent) {
    const hit = scegli(e);
    menuPiu = false;
    if (modo === 'nuovaScatola' || modo === 'nuovoOggetto') {
      if (hit?.tipo !== 'vano' || !hit.punto) { avvisa('Tocca un ripiano, un piano o una zona'); return; }
      const w = modo === 'nuovaScatola' ? 40 : 12;
      const posizione = { x: Math.max(0, Math.round(hit.punto.x - w / 2)), profondita: Math.max(0, Math.round(hit.punto.z - w / 2)) };
      apri({ k: modo === 'nuovaScatola' ? 'scatola' : 'oggetto', vanoId: hit.id, posizione, daMondo: true });
      modo = 'naviga';
      return;
    }
    if (modo === 'spostaQui' && sel && (sel.tipo === 'scatola' || sel.tipo === 'oggetto')) {
      const id = sel.id, tipo = sel.tipo;
      modo = 'naviga';
      if (hit?.tipo === 'vano' && hit.punto) {
        const w = tipo === 'scatola' ? (scat(id)?.larghezza ?? 40) : 12, d = tipo === 'scatola' ? (scat(id)?.profondita ?? 40) : 12;
        const x = Math.round(hit.punto.x - w / 2), z = Math.max(0, Math.round(hit.punto.z - d / 2));
        (tipo === 'scatola' ? posizionaScatola(id, hit.id, { x, profondita: z }) : posizionaOggetto(id, hit.id, x, z)).then(() => avvisa('Spostata'));
      } else if (hit?.tipo === 'scatola' && tipo === 'scatola' && !sopraDi(id).has(hit.id)) {
        const sotto = scat(hit.id);
        if (sotto?.vanoId) posizionaScatola(id, sotto.vanoId, { sopraId: hit.id }).then(() => avvisa('Impilata'));
      } else avvisa('Tocca un ripiano libero o una scatola');
      return;
    }
    const prima = sel;
    sel = hit ? (hit.tipo === 'vano' ? { tipo: 'vano', id: hit.id, punto: hit.punto } : { tipo: hit.tipo, id: hit.id }) : null;
    // aprire/chiudere un cassetto richiede di ricostruire la scena
    const cassetto = (s: Sel | null) => s?.tipo === 'vano' && vano(s.id)?.tipo === 'cassetto';
    if (cassetto(prima) || cassetto(sel)) ricostruisci(); else evidenzia();
  }

  // ---------------------------------------------------------------------------
  onMount(() => {
    try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
    catch { errore = 'Questo dispositivo non riesce a mostrare il 3D.'; return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    box.prepend(renderer.domElement);
    Object.assign(renderer.domElement.style, { display: 'block', touchAction: 'none' });

    scene.background = new THREE.Color('#e9e6df');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f80, 1.4));
    const sole = new THREE.DirectionalLight(0xfff3e0, 1.6);
    sole.position.set(-6, 14, 8); sole.castShadow = true;
    sole.shadow.mapSize.set(2048, 2048);
    Object.assign(sole.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
    sole.shadow.bias = -0.0005;
    scene.add(sole, sole.target);

    camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 0.5;
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = S.rotazioneInvertita ? -0.8 : 0.8;
    controls.addEventListener('change', () => (sporco = true));
    let timerOst: ReturnType<typeof setTimeout> | undefined;
    controls.addEventListener('end', () => { clearTimeout(timerOst); timerOst = setTimeout(aggiornaOstacoli, 350); });

    const ridimensiona = () => {
      const w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      renderer!.setSize(w, h, false);
      Object.assign(renderer!.domElement.style, { width: w + 'px', height: h + 'px' });
      camera.aspect = w / h; camera.updateProjectionMatrix();
      sporco = true;
    };
    const ro = new ResizeObserver(ridimensiona);
    ro.observe(box);
    ridimensiona();

    // eventi: in cattura sul contenitore, così si decide prima dei controlli se trascinare un oggetto o girare la scena
    const tela = renderer.domElement;
    const dita = new Set<number>();
    let inizio = { x: 0, y: 0, t: 0 };
    const down = (e: PointerEvent) => {
      if (e.target !== tela) return;
      dita.add(e.pointerId);
      if (dita.size > 1) { if (drag) fineTrascina(true); controls.enabled = true; return; }
      inizio = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (iniziaTrascina(e)) { controls.enabled = false; tela.setPointerCapture(e.pointerId); }
    };
    const move = (e: PointerEvent) => { if (drag) muoviTrascina(e); };
    const up = (e: PointerEvent) => {
      if (e.target !== tela && !drag) return;
      dita.delete(e.pointerId);
      const fermo = Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) < 7;
      if (drag) {
        if (fermo) { fineTrascina(true); tocca(e); }
        else fineTrascina();
        controls.enabled = true;
        return;
      }
      controls.enabled = true;
      if (fermo && performance.now() - inizio.t < 700) tocca(e);
    };
    const cancel = (e: PointerEvent) => { dita.delete(e.pointerId); if (drag) fineTrascina(true); controls.enabled = true; };
    box.addEventListener('pointerdown', down, { capture: true });
    box.addEventListener('pointermove', move, { capture: true });
    box.addEventListener('pointerup', up, { capture: true });
    box.addEventListener('pointercancel', cancel, { capture: true });

    let raf = 0;
    const ciclo = (t: number) => {
      raf = requestAnimationFrame(ciclo);
      if (animazione) {
        const k = Math.min(1, (t - animazione.t0) / animazione.dur);
        const e = 1 - Math.pow(1 - k, 3);
        controls.target.lerpVectors(animazione.da[0], animazione.a[0], e);
        camera.position.lerpVectors(animazione.da[1], animazione.a[1], e);
        if (k >= 1) { animazione = null; aggiornaOstacoli(); }
        sporco = true;
      }
      if (controls.update()) sporco = true;
      if (!sporco || !corrente) return;
      sporco = false;
      // muri tra la telecamera e il centro: trasparenti
      const dir = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize();
      for (const w of corrente.muri) {
        const davanti = w.normale.dot(dir) > 0.15;
        for (const mt of w.materiali) {
          const mm = mt as THREE.MeshStandardMaterial;
          const op = (mm.userData.op as number) ?? 1;
          mm.opacity = davanti ? op * 0.12 : op; mm.depthWrite = !davanti && op >= 1;
        }
      }
      renderer!.render(scene, camera);
    };
    raf = requestAnimationFrame(ciclo);

    ricostruisci();
    if (focus) seleziona(focus);
    // aiuto per i test automatici: dove appare sullo schermo un elemento o un punto di un ripiano
    const versoSchermo = (v: THREE.Vector3) => {
      const p = v.project(camera), r = tela.getBoundingClientRect();
      return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
    };
    (globalThis as Record<string, unknown>).__mondo = {
      schermo: (id: string) => { const n = corrente?.nodi.get(id); return n ? versoSchermo(new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3())) : null; },
      ripiano: (vanoId: string, xcm: number, zcm: number) => {
        let surf: THREE.Object3D | undefined;
        corrente?.radice.traverse((o) => { if (o.userData.superficieDi === vanoId) surf = o; });
        return surf ? versoSchermo(surf.localToWorld(new THREE.Vector3(xcm / 100, 0.01, -zcm / 100))) : null;
      },
      vola: (id: string) => seleziona(id),
    };
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      box.removeEventListener('pointerdown', down, { capture: true });
      box.removeEventListener('pointermove', move, { capture: true });
      box.removeEventListener('pointerup', up, { capture: true });
      box.removeEventListener('pointercancel', cancel, { capture: true });
      controls.dispose();
      if (corrente) libera(corrente.radice);
      renderer?.dispose();
      renderer?.forceContextLoss();
    };
  });

  /** Seleziona e inquadra un elemento per id (scatola, oggetto, mobile, elemento). */
  function seleziona(id: string) {
    if (scat(id)) sel = { tipo: 'scatola', id };
    else if (ogg(id)) sel = { tipo: 'oggetto', id };
    else if (mob(id)) sel = { tipo: 'mobile', id };
    else if (arredo(id)) sel = { tipo: 'arredo', id };
    else return;
    // una scatola dentro un'altra scatola: si inquadra quella esterna
    let target = id;
    const s = scat(id);
    if (s?.dentroScatolaId) { let x = s; while (x.dentroScatolaId && scat(x.dentroScatolaId)) x = scat(x.dentroScatolaId)!; target = x.id; sel = { tipo: 'scatola', id: x.id }; }
    const o = ogg(id);
    if (o?.scatolaId) { let x = scat(o.scatolaId)!; while (x?.dentroScatolaId && scat(x.dentroScatolaId)) x = scat(x.dentroScatolaId)!; if (x) { target = x.id; sel = { tipo: 'scatola', id: x.id }; } }
    evidenzia();
    inquadra(target);
  }

  // dati cambiati → scena nuova (la telecamera resta dov'è)
  $effect(() => {
    S.rev;
    if (renderer && !drag) ricostruisci();
  });
  $effect(() => { if (controls) controls.rotateSpeed = S.rotazioneInvertita ? -0.8 : 0.8; });
  // elemento appena creato da qui: selezionalo
  $effect(() => {
    const x = nav.selezione3d;
    if (x && renderer) { nav.selezione3d = null; setTimeout(() => seleziona(x.id), 60); }
  });
  // se la selezione sparisce (eliminata), deselezionala
  $effect(() => {
    S.rev;
    if (!sel) return;
    const c = sel;
    const esiste = c.tipo === 'scatola' ? scat(c.id) : c.tipo === 'oggetto' ? ogg(c.id) : c.tipo === 'mobile' ? mob(c.id) : c.tipo === 'arredo' ? arredo(c.id) : vano(c.id);
    if (!esiste) sel = null;
  });

  // ---------------------------------------------------------------------------
  // dati per la barra in basso
  // ---------------------------------------------------------------------------
  const info = $derived.by(() => {
    S.rev;
    const c = sel;
    if (!c) return null;
    if (c.tipo === 'scatola') {
      const s = scat(c.id); if (!s) return null;
      const og = oggettiIn({ scatolaId: s.id });
      return { titolo: nomeScatola(s), sotto: percorsoScatola(s).join(' › '), elenco: og.map((o) => o.nome), suggerimento: 'Trascinala con il dito per spostarla, anche sopra un\'altra scatola.' };
    }
    if (c.tipo === 'oggetto') {
      const o = ogg(c.id); if (!o) return null;
      return { titolo: o.nome, sotto: percorsoOggetto(o).join(' › '), elenco: [], suggerimento: 'Trascinalo con il dito per spostarlo.' };
    }
    if (c.tipo === 'vano') {
      const v = vano(c.id); if (!v) return null;
      const sc = scatoleIn(v.id), og = oggettiIn({ vanoId: v.id });
      return { titolo: v.nome, sotto: percorsoVano(v.id).slice(0, 2).join(' › '), elenco: [...sc.map((s) => `Scatola ${s.numero}${s.scritta ? ' ' + s.scritta : ''}`), ...og.map((o) => o.nome)], suggerimento: v.tipo === 'cassetto' ? 'Cassetto aperto.' : 'Puoi aggiungere qui una scatola o un oggetto.' };
    }
    if (c.tipo === 'mobile') {
      const mm = mob(c.id); if (!mm) return null;
      return { titolo: nomeMobile(mm) + (mm.nome ? ` · ${mm.nome}` : ''), sotto: mag(mm.magazzinoId)?.nome ?? '', elenco: [], suggerimento: 'Trascinalo sul pavimento per spostarlo.' };
    }
    const a = arredo(c.id); if (!a) return null;
    return { titolo: a.nome || TIPI_ARREDO[a.tipo].nome, sotto: `${a.larghezza}×${a.profondita}×${a.altezza} cm`, elenco: [], suggerimento: 'Trascinalo sul pavimento per spostarlo.' };
  });

  async function ruota() {
    if (!sel) return;
    if (sel.tipo === 'mobile') { const mm = mob(sel.id); if (mm) await salvaMobile({ ...mm, rotazione: (((mm.rotazione ?? 0) + 90) % 360) as 0 | 90 | 180 | 270 }); }
    if (sel.tipo === 'arredo') { const a = arredo(sel.id); if (a) await salvaArredo({ ...a, rotazione: ((a.rotazione + 90) % 360) as 0 | 90 | 180 | 270 }); }
  }

  // ricerca dentro il mondo
  const risultati = $derived((S.rev, q.trim() ? cerca(q).filter((r) => r.tipo !== 'magazzino').slice(0, 6) : []));
  function vaiA(id: string, tipo: string) {
    q = '';
    // trova il magazzino dell'elemento
    let magId: string | undefined;
    if (tipo === 'mobile') magId = mob(id)?.magazzinoId;
    else {
      const s = tipo === 'scatola' ? scat(id) : scat(ogg(id)?.scatolaId);
      let x = s; while (x?.dentroScatolaId) x = scat(x.dentroScatolaId);
      const vId = x ? x.vanoId : ogg(id)?.vanoId;
      magId = mob(vano(vId)?.mobileId)?.magazzinoId;
    }
    if (magId && magId !== magazzinoId) { vai({ k: 'magazzino', id: magId, focus: id }); return; }
    seleziona(id);
  }

  const suggerimentoModo = $derived(
    modo === 'nuovaScatola' ? 'Tocca il ripiano dove mettere la nuova scatola'
      : modo === 'nuovoOggetto' ? 'Tocca il ripiano dove mettere il nuovo oggetto'
        : modo === 'spostaQui' ? 'Tocca il punto (o la scatola) dove spostarla' : '',
  );
</script>

<div class="mondo" bind:this={box} style="height:{altezza}">
  {#if errore}<div class="err">{errore}</div>{/if}

  <!-- ricerca -->
  <div class="cerca3d">
    <div class="campo3d">
      <Icona n="cerca" s={20} />
      <input type="search" placeholder="Cerca qui…" bind:value={q} aria-label="Cerca nel magazzino" />
      {#if q}<button class="x" onclick={() => (q = '')} aria-label="Cancella"><Icona n="x" s={18} /></button>{/if}
    </div>
    {#if risultati.length}
      <div class="risultati">
        {#each risultati as r (r.chiave)}
          <button onclick={() => vaiA(r.id, r.tipo)}><b>{r.titolo}</b><span>{r.percorso.join(' › ')}</span></button>
        {/each}
      </div>
    {/if}
  </div>

  <!-- comandi a destra -->
  <div class="lato">
    <button onclick={() => inquadraTutto()} aria-label="Vedi tutto" title="Vedi tutto"><Icona n="magazzino" s={22} /></button>
    <button onclick={dallAlto} aria-label="Vista dall'alto" title="Dall'alto"><Icona n="su" s={22} /></button>
    {#if sel}<button onclick={() => sel && sel.tipo !== 'vano' && inquadra(sel.id)} aria-label="Avvicinati" title="Avvicinati"><Icona n="cerca" s={22} /></button>{/if}
  </div>

  {#if suggerimentoModo}
    <div class="modo">{suggerimentoModo} <button onclick={() => (modo = 'naviga')}>Annulla</button></div>
  {/if}

  <!-- pulsante + -->
  {#if !S.modalitaSemplice || true}
    <div class="piu">
      {#if menuPiu}
        <div class="menu">
          <button onclick={() => { modo = 'nuovaScatola'; menuPiu = false; sel = null; evidenzia(); }}><Icona n="scatola" s={20} /> Scatola</button>
          <button onclick={() => { modo = 'nuovoOggetto'; menuPiu = false; sel = null; evidenzia(); }}><Icona n="oggetto" s={20} /> Oggetto</button>
          {#if !S.modalitaSemplice}
            <button onclick={() => { menuPiu = false; apri({ k: 'mobile', magazzinoId, daMondo: true }); }}><Icona n="scaffale" s={20} /> Mobile</button>
            <button onclick={() => { menuPiu = false; apri({ k: 'arredo', magazzinoId, daMondo: true }); }}><Icona n="arredo" s={20} /> Elemento</button>
            <button onclick={() => { menuPiu = false; apri({ k: 'magazzino', id: magazzinoId }); }}><Icona n="porta" s={20} /> Porte e muri</button>
          {/if}
        </div>
      {/if}
      <button class="fab" class:aperto={menuPiu} onclick={() => (menuPiu = !menuPiu)} aria-label="Aggiungi"><Icona n={menuPiu ? 'x' : 'piu'} s={28} /></button>
    </div>
  {/if}

  <!-- barra della selezione -->
  {#if info && sel && !trascinando}
    <div class="barra3d">
      <div class="testa">
        <div class="tt">
          <div class="t1">{info.titolo}</div>
          <div class="t2">{info.sotto}</div>
        </div>
        <button class="chiudi" onclick={() => { const era = sel; sel = null; if (era?.tipo === 'vano' && vano(era.id)?.tipo === 'cassetto') ricostruisci(); else evidenzia(); }} aria-label="Chiudi"><Icona n="x" s={20} /></button>
      </div>
      {#if info.elenco.length}
        <div class="elenco">{#each info.elenco.slice(0, 6) as x}<span>{x}</span>{/each}{#if info.elenco.length > 6}<span>+{info.elenco.length - 6}</span>{/if}</div>
      {/if}
      <div class="azioni3d">
        {#if sel.tipo === 'scatola'}
          {@const id = sel.id}
          <button onclick={() => vai({ k: 'scatola', id })}>Apri</button>
          <button onclick={() => apri({ k: 'oggetto', scatolaId: id })}><Icona n="piu" s={18} /> Oggetto</button>
          <button onclick={() => (modo = 'spostaQui')}>Sposta qui…</button>
          <button onclick={() => apri({ k: 'scatola', id })}>Modifica</button>
        {:else if sel.tipo === 'oggetto'}
          {@const id = sel.id}
          <button onclick={() => vai({ k: 'oggetto', id })}>Apri</button>
          <button onclick={() => (modo = 'spostaQui')}>Sposta qui…</button>
          <button onclick={() => apri({ k: 'oggetto', id })}>Modifica</button>
        {:else if sel.tipo === 'vano'}
          {@const s = sel}
          {@const pos = s.punto ? { x: Math.max(0, Math.round(s.punto.x - 20)), profondita: Math.max(0, Math.round(s.punto.z - 20)) } : undefined}
          <button class="primo" onclick={() => apri({ k: 'scatola', vanoId: s.id, posizione: pos, daMondo: true })}><Icona n="piu" s={18} /> Scatola qui</button>
          <button onclick={() => apri({ k: 'oggetto', vanoId: s.id, posizione: pos, daMondo: true })}><Icona n="piu" s={18} /> Oggetto</button>
          <button onclick={() => vai({ k: 'vano', id: s.id })}>Apri</button>
        {:else if sel.tipo === 'mobile'}
          {@const id = sel.id}
          <button onclick={() => vai({ k: 'mobile', id })}>Apri</button>
          {#if !S.modalitaSemplice}
            <button onclick={ruota}>↻ Ruota</button>
            <button onclick={() => apri({ k: 'mobile', id })}>Misure</button>
          {/if}
        {:else}
          {@const id = sel.id}
          {#if !S.modalitaSemplice}
            <button onclick={ruota}>↻ Ruota</button>
            <button onclick={() => apri({ k: 'arredo', id })}>Modifica</button>
          {/if}
        {/if}
      </div>
      {#if (sel.tipo !== 'vano' && (sel.tipo === 'scatola' || sel.tipo === 'oggetto' || !S.modalitaSemplice))}
        <div class="sugg">✋ {info.suggerimento}</div>
      {:else if sel.tipo === 'vano'}<div class="sugg">{info.suggerimento}</div>{/if}
    </div>
  {:else if !sel && !suggerimentoModo && !trascinando}
    <div class="aiuto">Un dito: gira · Due dita: zoom · Tocca per scegliere, poi trascina per spostare</div>
  {/if}
</div>

<style>
  .mondo { position: relative; width: 100%; overflow: hidden; background: #e9e6df; border-radius: 16px; user-select: none; -webkit-user-select: none; }
  .err { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ink2); padding: 20px; text-align: center; }
  .cerca3d { position: absolute; top: 10px; left: 10px; right: 64px; z-index: 3; }
  .campo3d { display: flex; align-items: center; gap: 6px; background: #fffffff0; border-radius: 14px; padding: 4px 8px 4px 12px; box-shadow: 0 4px 14px #0000001f; color: var(--ink2); }
  .campo3d input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 17px; padding: 8px 0; color: var(--ink); }
  .campo3d input::-webkit-search-cancel-button { display: none; }
  .campo3d .x { border: 0; background: none; width: 36px; height: 36px; display: grid; place-items: center; color: var(--ink2); }
  .risultati { margin-top: 6px; background: #fff; border-radius: 14px; box-shadow: 0 8px 24px #00000026; overflow: hidden; }
  .risultati button { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 10px 14px; border-top: 1px solid var(--line); }
  .risultati button:first-child { border-top: 0; }
  .risultati b { display: block; font-size: 16px; }
  .risultati span { font-size: 13px; color: var(--ink2); }
  .lato { position: absolute; top: 10px; right: 10px; display: flex; flex-direction: column; gap: 8px; z-index: 3; }
  .lato button { width: 44px; height: 44px; border-radius: 12px; border: 0; background: #fffffff0; box-shadow: 0 4px 14px #0000001f; display: grid; place-items: center; color: var(--ink); }
  .piu { position: absolute; right: 12px; bottom: 12px; z-index: 4; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
  .fab { width: 58px; height: 58px; border-radius: 50%; border: 0; background: var(--accent); color: var(--ink); box-shadow: 0 8px 20px #00000033; display: grid; place-items: center; }
  .fab.aperto { background: var(--ink); color: #fff; }
  .menu { display: flex; flex-direction: column; gap: 6px; align-items: flex-end; }
  .menu button { border: 0; background: #fff; border-radius: 14px; padding: 10px 14px; font-weight: 700; display: flex; align-items: center; gap: 8px; box-shadow: 0 4px 14px #00000026; }
  .barra3d { position: absolute; left: 8px; right: 8px; bottom: 8px; z-index: 5; background: #fffffff5; border-radius: 18px; padding: 12px 14px; box-shadow: 0 -4px 24px #0000002e; }
  .testa { display: flex; align-items: flex-start; gap: 8px; }
  .tt { flex: 1; min-width: 0; }
  .t1 { font-weight: 800; font-size: 18px; }
  .t2 { font-size: 13px; color: var(--ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chiudi { border: 0; background: #0000000d; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; flex: none; }
  .elenco { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 2px; }
  .elenco span { background: #f1efe9; border-radius: 8px; padding: 3px 8px; font-size: 13px; }
  .azioni3d { display: flex; gap: 6px; margin-top: 10px; overflow-x: auto; scrollbar-width: none; }
  .azioni3d button { flex: none; border: 0; background: #ece9e2; border-radius: 12px; padding: 10px 12px; font-weight: 700; font-size: 15px; display: inline-flex; align-items: center; gap: 4px; }
  .azioni3d button:first-child, .azioni3d button.primo { background: var(--accent); }
  .sugg { font-size: 13px; color: var(--ink2); margin-top: 8px; }
  .aiuto { position: absolute; left: 12px; right: 80px; bottom: 14px; z-index: 2; font-size: 12.5px; color: var(--ink2); background: #ffffffc8; border-radius: 10px; padding: 6px 10px; pointer-events: none; }
  .modo { position: absolute; left: 10px; right: 10px; top: 62px; z-index: 4; background: var(--ink); color: #fff; border-radius: 12px; padding: 10px 12px; font-weight: 600; display: flex; align-items: center; gap: 8px; justify-content: space-between; }
  .modo button { border: 0; background: #ffffff26; color: #fff; border-radius: 10px; padding: 6px 10px; font-weight: 700; }
</style>
