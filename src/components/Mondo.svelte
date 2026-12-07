<script lang="ts">
  // Il "mondo" 3D del magazzino: qui si guarda, si cerca, si seleziona e si sposta tutto.
  //  Visuale in prima persona, sempre dentro la stanza:
  //  - un dito: ti guardi intorno · tocco sul pavimento: ci cammini (come Street View)
  //  - due dita: avvicini/allontani (pizzico) e ti sposti (trascini)
  //  - tocco sulla lettera di un mobile: inquadratura comoda del mobile
  //  - tocco: seleziona (scatola, oggetto, ripiano, cassetto, mobile, elemento)
  //  - trascina ciò che è selezionato: lo sposti (le scatole sui ripiani o sopra altre scatole,
  //    i mobili e gli elementi sul pavimento)
  import { onMount } from 'svelte';
  import * as THREE from 'three';
    import Icona from './Icona.svelte';
  import {
    S, mag, mob, scat, ogg, vano, arredo, mobiliDi, arrediDi, layoutVano, layoutOggetti, nomeMobile, nomeScatola,
    oggettiIn, scatoleIn, scatoleDentro, posizionaScatola, posizionaOggetto,
    salvaMobile, salvaArredo, impronta, dimMagazzino, magazzinoDi,
  } from '../lib/store.svelte';
  import { costruisciScena } from '../lib/scena3d';
  import { cerca } from '../lib/ricerca';
  import { TIPI_ARREDO, improntaArredo, dimArredo, dimMobile } from '../lib/geometria';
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
  // stato della telecamera: posizione dell'occhio e direzione dello sguardo
  const cam = { pos: new THREE.Vector3(2, 1.6, 2), yaw: 0, pitch: 0 };
  const OCCHIO = 1.6;
  const SENS = 0.0028; // radianti per pixel
  let fuoco = new THREE.Vector3(); // il punto che si sta guardando (per rendere trasparenti gli ostacoli)
  const scene = new THREE.Scene();
  let corrente: ReturnType<typeof costruisciScena> | null = null;
  let contorno: THREE.Object3D | null = null;
  let primaVolta = true;
  let sporco = true;
  type Posa = { pos: THREE.Vector3; yaw: number; pitch: number };
  let animazione: { da: Posa; a: Posa; t0: number; dur: number } | null = null;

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
    corrente.radice.updateMatrixWorld(true); // le misure (Box3) devono vedere le posizioni vere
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
  function togliFantasmi() {
    if (!fantasmi.length) return;
    for (const [mesh, orig] of fantasmi) {
      const now = mesh.material;
      (Array.isArray(now) ? now : [now]).forEach((x) => x.dispose());
      mesh.material = orig;
    }
    fantasmi = [];
    sporco = true;
  }
  function aggiornaOstacoli() {
    togliFantasmi();
    if (!corrente || drag) return;
    const da = camera.position.clone();
    const nodiDavanti = new Set<THREE.Object3D>();
    const selId = sel?.id;
    const dist = da.distanceTo(fuoco);
    // alcuni raggi verso il punto guardato e attorno a lui
    for (const off of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.25]]) {
      const verso = fuoco.clone().add(new THREE.Vector3(off[0], off[1], 0));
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
  function applica() {
    camera.position.copy(cam.pos);
    camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ');
    sporco = true;
  }
  /** Tiene l'occhio dentro la stanza (mai fuori dai muri o sopra il soffitto). */
  function dentro(p: THREE.Vector3) {
    if (!corrente) return p;
    const mg = 0.25;
    p.x = Math.min(corrente.W - mg, Math.max(mg, p.x));
    p.z = Math.min(corrente.P - mg, Math.max(mg, p.z));
    p.y = Math.min(corrente.H - 0.08, Math.max(0.3, p.y));
    return p;
  }
  function angoliVerso(da: THREE.Vector3, verso: THREE.Vector3) {
    const d = verso.clone().sub(da);
    return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
  }
  function avanti() { return new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)); }
  function destra() { return new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)); }
  /** Porta l'occhio in `pos` guardando `verso`, con un movimento morbido. */
  function vola(pos: THREE.Vector3, verso: THREE.Vector3, dur = 650) {
    const p = dentro(pos.clone());
    const a = angoliVerso(p, verso);
    fuoco.copy(verso);
    let dy = a.yaw - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); // gira dal lato più corto
    animazione = { da: { pos: cam.pos.clone(), yaw: cam.yaw, pitch: cam.pitch }, a: { pos: p, yaw: cam.yaw + dy, pitch: a.pitch }, t0: performance.now(), dur };
    togliFantasmi();
  }
  /** Cammina fino a un punto del pavimento (come Street View). */
  function cammina(punto: THREE.Vector3) {
    const p = dentro(new THREE.Vector3(punto.x, OCCHIO, punto.z));
    const dist = p.distanceTo(cam.pos);
    if (dist < 0.15) return;
    // se si guardava molto in basso (vista dall'alto) si torna a guardare davanti
    const pitch = cam.pitch < -0.7 ? -0.15 : cam.pitch;
    animazione = { da: { pos: cam.pos.clone(), yaw: cam.yaw, pitch: cam.pitch }, a: { pos: p, yaw: cam.yaw, pitch }, t0: performance.now(), dur: Math.min(1100, 320 + dist * 140) };
    togliFantasmi();
  }
  function guarda(dx: number, dy: number) {
    const k = S.rotazioneInvertita ? SENS : -SENS; // "invertita" = si trascina la scena, come Street View
    cam.yaw += dx * k;
    cam.pitch = Math.max(-1.45, Math.min(1.3, cam.pitch + dy * k));
    animazione = null; applica();
  }
  function spostati(av: number, dx: number) {
    cam.pos.addScaledVector(avanti(), av).addScaledVector(destra(), dx);
    dentro(cam.pos);
    animazione = null; applica();
  }
  /** Vista d'insieme: da un angolo alto della stanza (ogni tocco passa all'angolo successivo). */
  let angolo = 0;
  function inquadraTutto(anima = true) {
    if (!corrente) return;
    const { W, P, H } = corrente;
    const angoli = [[0, P], [W, P], [W, 0], [0, 0]];
    if (!anima) {
      // la prima volta: l'angolo più libero (senza mobili o elementi a ridosso)
      // punteggio: ingombri vicini all'angolo e, soprattutto, cose tra l'occhio e il centro della stanza
      const affollato = (a: number[]) => {
        const p = new THREE.Vector3(a[0], Math.min(H - 0.15, 2.6), a[1]);
        const verso = new THREE.Vector3(W / 2, 0.2, P / 2);
        const r = new THREE.Ray(p, verso.clone().sub(p).normalize());
        let n = 0;
        for (const nd of corrente!.nodi.values()) if (nd.userData.nodoMobile || nd.userData.nodoArredo) {
          const bb = new THREE.Box3().setFromObject(nd);
          if (bb.isEmpty()) continue;
          const d = bb.distanceToPoint(new THREE.Vector3(a[0], 1.2, a[1]));
          if (d < 3.5) n += 3.5 - d;
          const hit = r.intersectBox(bb, new THREE.Vector3());
          if (hit && hit.distanceTo(p) < p.distanceTo(verso) * 0.7) n += 6 * bb.getSize(new THREE.Vector3()).y;
        }
        return n;
      };
      angolo = angoli.map((a, i) => [affollato(a), i]).sort((x, y) => x[0] - y[0])[0][1];
    }
    const ang = angoli[angolo % 4];
    angolo++;
    const pos = new THREE.Vector3(ang[0], Math.min(H - 0.15, 2.6), ang[1]);
    const verso = new THREE.Vector3(W / 2 + (W / 2 - ang[0]) * 0.15, 0.2, P / 2 + (P / 2 - ang[1]) * 0.15);
    if (anima) vola(pos, verso);
    else { dentro(pos); cam.pos.copy(pos); Object.assign(cam, angoliVerso(cam.pos, verso)); fuoco.copy(verso); applica(); }
  }

  /** Mette l'occhio in un punto sensato per vedere `centro`: prova più direzioni e sceglie quella con più spazio. */
  function punto(centro: THREE.Vector3, direzioni: THREE.Vector3[], dist: number, alzo: number) {
    let migliore: THREE.Vector3 | null = null, best = -1;
    for (const d of direzioni) {
      const p = dentro(centro.clone().addScaledVector(d.clone().setY(0).normalize(), dist).add(new THREE.Vector3(0, alzo, 0)));
      const reale = Math.hypot(p.x - centro.x, p.z - centro.z);
      // si preferisce la prima direzione (il davanti) se c'è abbastanza spazio
      const punteggio = reale >= dist * 0.85 ? 1000 - direzioni.indexOf(d) : reale;
      if (punteggio > best) { best = punteggio; migliore = p; }
    }
    return migliore!;
  }
  const TIPI_FRONTALI = new Set(['scaffale', 'cassettiera', 'armadio', 'mensola', 'pannello']);
  /** Inquadratura pronta per un mobile: di fronte per scaffali e armadi, d'angolo e dall'alto per tavoli e zone. */
  function presetMobile(id: string) {
    const mm = mob(id), nodo = corrente?.nodi.get(id);
    if (!mm || !nodo || !corrente) return;
    const d = dimMobile(mm);
    const L = m(d.l), Hm = m(d.h), Pm = m(d.p);
    const q = nodo.getWorldQuaternion(new THREE.Quaternion());
    const fronte = new THREE.Vector3(0, 0, 1).applyQuaternion(q), lato = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const base = nodo.getWorldPosition(new THREE.Vector3());
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const fovO = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
    if (TIPI_FRONTALI.has(mm.tipo)) {
      const centro = base.clone().add(new THREE.Vector3(0, Hm / 2, 0)).addScaledVector(fronte, Pm / 2);
      const dist = Math.max((Hm / 2) / Math.tan(fov / 2), (L / 2) / Math.tan(fovO / 2)) * 1.12 + 0.1;
      const y = Math.min(corrente.H - 0.1, Math.max(0.6, centro.y)) - centro.y;
      const p = punto(centro, [fronte], dist, y);
      vola(p, centro);
    } else {
      const centro = base.clone().add(new THREE.Vector3(0, Hm, 0));
      const dist = Math.max(L, Pm) * 1.25 + 1.0;
      const diag = [fronte.clone().add(lato), fronte.clone().sub(lato), lato.clone().sub(fronte), lato.clone().negate().sub(fronte)];
      vola(punto(centro, diag, dist, dist * 0.85), centro);
    }
  }
  function presetArredo(id: string) {
    const a = arredo(id), nodo = corrente?.nodi.get(id);
    if (!a || !nodo) return;
    const b = new THREE.Box3().setFromObject(nodo);
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const q = nodo.getWorldQuaternion(new THREE.Quaternion());
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q), l = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const dist = Math.max(sz.x, sz.z, sz.y) * 1.1 + 0.8;
    vola(punto(c, [f.clone().add(l), f.clone().sub(l), l.clone().sub(f), l.clone().negate().sub(f)], dist, Math.max(0.4, dist * 0.45)), c);
  }
  /** Avvicina la telecamera a un elemento: i mobili con il loro preset, scatole e oggetti dal davanti del loro mobile. */
  function inquadra(id: string) {
    if (mob(id)) return presetMobile(id);
    if (arredo(id)) return presetArredo(id);
    const nodo = corrente?.nodi.get(id);
    if (!nodo || !corrente) return;
    const b = new THREE.Box3().setFromObject(nodo);
    const c = b.getCenter(new THREE.Vector3());
    let mobileNodo: THREE.Object3D | null = nodo;
    while (mobileNodo && !mobileNodo.userData.nodoMobile) mobileNodo = mobileNodo.parent;
    const q = mobileNodo ? mobileNodo.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q), l = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const tipo = mobileNodo ? mob(mobileNodo.userData.nodoMobile)?.tipo : undefined;
    const dist = Math.max(1.7, b.getSize(new THREE.Vector3()).length() * 3.4);
    if (tipo && !TIPI_FRONTALI.has(tipo)) {
      vola(punto(c, [f.clone().add(l), f.clone().sub(l), l.clone().sub(f), l.clone().negate().sub(f)], dist, dist * 0.8), c);
    } else {
      // all'altezza della scatola (ma non più su degli occhi di una persona alta)
      const y = Math.min(Math.max(c.y + 0.25, 0.9), Math.max(OCCHIO + 0.3, c.y)) - c.y;
      // si guarda un po' sotto la scatola, così resta sopra la barra in basso
      vola(punto(c, [f, f.clone().add(l.clone().multiplyScalar(0.5)), f.clone().sub(l.clone().multiplyScalar(0.5))], dist, y), c.clone().add(new THREE.Vector3(0, -dist * 0.18, 0)));
    }
  }

  // ---------------------------------------------------------------------------
  // tocchi, selezione e trascinamento
  // ---------------------------------------------------------------------------
  const ray = new THREE.Raycaster();
  ray.params.Line = { threshold: 0.02 }; // le linee (contorno delle zone, griglia) non devono "rubare" i tocchi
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
  type Colpo = (Sel & { obj?: THREE.Object3D; etichetta?: boolean }) | { tipo: 'pavimento'; punto3d: THREE.Vector3; id: '' };
  function scegli(e: PointerEvent): Colpo | null {
    if (!corrente) return null;
    const lista = colpi(e);
    // le lettere stanno sempre davanti a tutto
    const lab = lista.find((h) => h.object.userData.etichetta);
    if (lab) return { tipo: 'mobile', id: lab.object.userData.etichetta, obj: lab.object, etichetta: true };
    for (const h of lista) {
      const u = h.object.userData;
      if ((h.object as THREE.Line).isLine) continue;
      if (u.pavimento) return { tipo: 'pavimento', punto3d: h.point.clone(), id: '' };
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
    if (!hit || hit.tipo === 'pavimento' || hit.id !== sel.id || (hit as { etichetta?: boolean }).etichetta) return false;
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
      const f = sel.tipo === 'mobile' ? impronta(mob(sel.id)!) : improntaArredo(arredo(sel.id)!);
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
    trovato = null;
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
    if (hit?.tipo === 'pavimento') {
      // tocco sul pavimento: ci si cammina (e si toglie la selezione)
      cammina(hit.punto3d);
      sel = null;
    } else {
      sel = hit ? (hit.tipo === 'vano' ? { tipo: 'vano', id: hit.id, punto: hit.punto } : { tipo: hit.tipo, id: hit.id }) : null;
      if (hit && 'etichetta' in hit && hit.etichetta) presetMobile(hit.id);
    }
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

    camera = new THREE.PerspectiveCamera(62, 1, 0.03, 200);
    applica();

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

    // eventi: in cattura sul contenitore, così si decide se trascinare un oggetto o guardarsi intorno
    const tela = renderer.domElement;
    const dita = new Map<number, { x: number; y: number }>();
    let inizio = { x: 0, y: 0, t: 0 };
    let mosso = false, multi = false;
    let due: { dist: number; mx: number; my: number } | null = null;
    const misuraDue = () => {
      const [a, b] = [...dita.values()];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };
    const down = (e: PointerEvent) => {
      if (e.target !== tela) return;
      dita.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { tela.setPointerCapture(e.pointerId); } catch { /* ok */ }
      if (dita.size === 2) { if (drag) fineTrascina(true); multi = true; due = misuraDue(); return; }
      if (dita.size > 2) return;
      inizio = { x: e.clientX, y: e.clientY, t: performance.now() };
      mosso = false; multi = false;
      iniziaTrascina(e);
    };
    const move = (e: PointerEvent) => {
      const prima = dita.get(e.pointerId);
      if (!prima) return;
      const ora = { x: e.clientX, y: e.clientY };
      dita.set(e.pointerId, ora);
      if (Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) > 7) mosso = true;
      if (drag) { muoviTrascina(e); return; }
      if (dita.size === 1 && !multi) {
        if (mosso) { guarda(ora.x - prima.x, ora.y - prima.y); togliFantasmi(); }
      } else if (dita.size === 2 && due) {
        const n = misuraDue();
        // pizzico = avanti/indietro, trascinare con due dita = spostarsi (si "tira" il pavimento)
        spostati((n.dist - due.dist) * 0.012 + (n.my - due.my) * 0.01, -(n.mx - due.mx) * 0.01);
        togliFantasmi();
        due = n;
      }
    };
    const up = (e: PointerEvent) => {
      if (!dita.has(e.pointerId)) return;
      dita.delete(e.pointerId);
      if (dita.size === 2) due = misuraDue(); else due = null;
      if (drag) {
        if (!mosso) { fineTrascina(true); tocca(e); }
        else fineTrascina();
        return;
      }
      if (!multi && !mosso && dita.size === 0 && performance.now() - inizio.t < 700) tocca(e);
    };
    const cancel = (e: PointerEvent) => { dita.delete(e.pointerId); due = null; if (drag) fineTrascina(true); };
    const rotella = (e: WheelEvent) => { e.preventDefault(); spostati(-e.deltaY * 0.004, 0); togliFantasmi(); };
    const tasti = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) || !box.isConnected || !box.offsetParent) return;
      const passo = 0.3, giro = 0.12;
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') spostati(passo, 0);
      else if (k === 'arrowdown' || k === 's') spostati(-passo, 0);
      else if (k === 'a') spostati(0, -passo);
      else if (k === 'd') spostati(0, passo);
      else if (k === 'arrowleft') { cam.yaw += giro; applica(); }
      else if (k === 'arrowright') { cam.yaw -= giro; applica(); }
      else return;
      e.preventDefault(); togliFantasmi();
    };
    box.addEventListener('pointerdown', down, { capture: true });
    box.addEventListener('pointermove', move, { capture: true });
    box.addEventListener('pointerup', up, { capture: true });
    box.addEventListener('pointercancel', cancel, { capture: true });
    tela.addEventListener('wheel', rotella, { passive: false });
    window.addEventListener('keydown', tasti);

    let raf = 0;
    const ciclo = (t: number) => {
      raf = requestAnimationFrame(ciclo);
      if (animazione) {
        const k = Math.min(1, (t - animazione.t0) / animazione.dur);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        cam.pos.lerpVectors(animazione.da.pos, animazione.a.pos, e);
        cam.yaw = animazione.da.yaw + (animazione.a.yaw - animazione.da.yaw) * e;
        cam.pitch = animazione.da.pitch + (animazione.a.pitch - animazione.da.pitch) * e;
        applica();
        if (k >= 1) { animazione = null; aggiornaOstacoli(); }
      }
      if (!sporco || !corrente) return;
      sporco = false;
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
      etichetta: (id: string) => { const n = corrente?.nodi.get(id); if (!n) return null; let lab: THREE.Object3D | undefined; corrente!.radice.traverse((o) => { if (o.userData.etichetta === id) lab = o; }); return lab ? versoSchermo(lab.getWorldPosition(new THREE.Vector3())) : null; },
      cam: () => ({ x: cam.pos.x, y: cam.pos.y, z: cam.pos.z, yaw: cam.yaw, pitch: cam.pitch, W: corrente?.W, P: corrente?.P, H: corrente?.H }),
      pavimento: (x: number, z: number) => versoSchermo(new THREE.Vector3(x, 0, z)),
    };
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      box.removeEventListener('pointerdown', down, { capture: true });
      box.removeEventListener('pointermove', move, { capture: true });
      box.removeEventListener('pointerup', up, { capture: true });
      box.removeEventListener('pointercancel', cancel, { capture: true });
      tela.removeEventListener('wheel', rotella);
      window.removeEventListener('keydown', tasti);
      if (corrente) libera(corrente.radice);
      renderer?.dispose();
      renderer?.forceContextLoss();
    };
  });

  /** Seleziona e inquadra un elemento per id (scatola, oggetto, mobile, elemento). */
  let trovato = $state<string | null>(null); // oggetto cercato dentro una scatola: evidenziato nella barra
  function seleziona(id: string) {
    trovato = ogg(id)?.scatolaId ? id : null;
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
      return { titolo: nomeScatola(s), sotto: (() => { const n = og.length + scatoleDentro(s.id).length; return n ? `${n} ${n === 1 ? 'cosa' : 'cose'} dentro · tocca Apri per vederle` : 'Vuota'; })(), elenco: [...[...og].sort((x, y) => +(y.id === trovato) - +(x.id === trovato)).map((o) => (o.id === trovato ? '★ ' : '') + o.nome + (o.quantita ? ` ×${o.quantita}` : '')), ...scatoleDentro(s.id).map((d) => `Scatola ${d.numero}`)], suggerimento: 'Trascinala con il dito per spostarla, anche sopra un\'altra scatola.' };
    }
    if (c.tipo === 'oggetto') {
      const o = ogg(c.id); if (!o) return null;
      return { titolo: o.nome, sotto: o.scatolaId ? `Nella scatola ${scat(o.scatolaId)?.numero ?? '?'}` : (o.quantita ? `Quantità ${o.quantita}` : ''), elenco: [], suggerimento: 'Trascinalo con il dito per spostarlo.' };
    }
    if (c.tipo === 'vano') {
      const v = vano(c.id); if (!v) return null;
      const sc = scatoleIn(v.id), og = oggettiIn({ vanoId: v.id });
      return { titolo: v.nome, sotto: (() => { const mm = mob(v.mobileId); return mm ? nomeMobile(mm) : ''; })(), elenco: [...sc.map((s) => `Scatola ${s.numero}${s.scritta ? ' ' + s.scritta : ''}`), ...og.map((o) => o.nome)], suggerimento: v.tipo === 'cassetto' ? 'Cassetto aperto.' : 'Puoi aggiungere qui una scatola o un oggetto.' };
    }
    if (c.tipo === 'mobile') {
      const mm = mob(c.id); if (!mm) return null;
      return { titolo: nomeMobile(mm) + (mm.nome ? ` · ${mm.nome}` : ''), sotto: mag(mm.magazzinoId)?.nome ?? '', elenco: [], suggerimento: 'Trascinalo sul pavimento per spostarlo.' };
    }
    const a = arredo(c.id); if (!a) return null;
    return { titolo: a.nome || TIPI_ARREDO[a.tipo].nome, sotto: (() => { const d = dimArredo(a); return `${d.l}×${d.p}×${d.h} cm`; })(), elenco: [], suggerimento: 'Trascinalo sul pavimento per spostarlo.' };
  });

  const piu90 = (r?: number) => (((r ?? 0) + 90) % 360) as 0 | 90 | 180 | 270;
  async function ruota(asse: 'y' | 'x' | 'z' = 'y') {
    if (!sel) return;
    if (sel.tipo === 'mobile') { const mm = mob(sel.id); if (mm) await salvaMobile({ ...mm, rotazione: piu90(mm.rotazione) }); }
    if (sel.tipo === 'arredo') {
      const a = arredo(sel.id); if (!a) return;
      if (asse === 'y') await salvaArredo({ ...a, rotazione: piu90(a.rotazione) });
      else if (asse === 'x') await salvaArredo({ ...a, rotX: piu90(a.rotX) || undefined });
      else await salvaArredo({ ...a, rotZ: piu90(a.rotZ) || undefined });
    }
  }

  // ricerca dentro il mondo
  const risultati = $derived((S.rev, q.trim() ? cerca(q).filter((r) => r.tipo !== 'magazzino').slice(0, 6) : []));
  function vaiA(id: string, tipo: string) {
    q = '';
    void tipo;
    const magId = magazzinoDi(id);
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
          <button onclick={() => vaiA(r.id, r.tipo)}><b>{r.titolo}</b><span>{r.tipo === 'scatola' ? 'Scatola' : r.tipo === 'oggetto' ? 'Oggetto' : r.tipo === 'mobile' ? 'Mobile' : ''}{r.nota ? ' · ' + r.nota : ''}</span></button>
        {/each}
      </div>
    {/if}
  </div>

  <!-- comandi a destra -->
  <div class="lato">
    <button onclick={() => inquadraTutto()} aria-label="Vedi tutto" title="Vedi tutto (ogni tocco cambia angolo)"><Icona n="magazzino" s={22} /></button>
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
        <div class="elenco">{#each info.elenco.slice(0, 6) as x}<span class:on={x.startsWith('★ ')}>{x.replace('★ ', '')}</span>{/each}{#if info.elenco.length > 6}<span>+{info.elenco.length - 6}</span>{/if}</div>
      {/if}
      <div class="azioni3d">
        {#if sel.tipo === 'scatola'}
          {@const id = sel.id}
          <button onclick={() => apri({ k: 'contenuto', id, inMondo: true })}>Apri</button>
          <button onclick={() => (modo = 'spostaQui')}>Sposta qui…</button>
          <button onclick={() => apri({ k: 'scatola', id })}>Modifica</button>
        {:else if sel.tipo === 'oggetto'}
          {@const id = sel.id}
          <button onclick={() => apri({ k: 'oggetto', id })}>Apri</button>
          <button onclick={() => (modo = 'spostaQui')}>Sposta qui…</button>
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
            <button onclick={() => ruota()}>↻ Ruota</button>
            <button onclick={() => apri({ k: 'mobile', id })}>Misure</button>
          {/if}
        {:else}
          {@const id = sel.id}
          {#if !S.modalitaSemplice}
            <button onclick={() => ruota('y')}>↻ Gira</button>
            <button onclick={() => ruota('x')}>⤵ Ribalta</button>
            <button onclick={() => ruota('z')}>⟲ Sul fianco</button>
            <button onclick={() => apri({ k: 'arredo', id })}>Modifica</button>
          {/if}
        {/if}
      </div>
      {#if (sel.tipo !== 'vano' && (sel.tipo === 'scatola' || sel.tipo === 'oggetto' || !S.modalitaSemplice))}
        <div class="sugg">✋ {info.suggerimento}</div>
      {:else if sel.tipo === 'vano'}<div class="sugg">{info.suggerimento}</div>{/if}
    </div>
  {:else if !sel && !suggerimentoModo && !trascinando}
    <div class="aiuto">Trascina per guardarti intorno · Tocca il pavimento per andarci · Tocca una lettera per vedere il mobile</div>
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
  .elenco span.on { background: var(--accent); font-weight: 800; }
  .azioni3d { display: flex; gap: 6px; margin-top: 10px; overflow-x: auto; scrollbar-width: none; }
  .azioni3d button { flex: none; border: 0; background: #ece9e2; border-radius: 12px; padding: 10px 12px; font-weight: 700; font-size: 15px; display: inline-flex; align-items: center; gap: 4px; }
  .azioni3d button:first-child, .azioni3d button.primo { background: var(--accent); }
  .sugg { font-size: 13px; color: var(--ink2); margin-top: 8px; }
  .aiuto { position: absolute; left: 12px; right: 80px; bottom: 14px; z-index: 2; font-size: 12.5px; color: var(--ink2); background: #ffffffc8; border-radius: 10px; padding: 6px 10px; pointer-events: none; }
  .modo { position: absolute; left: 10px; right: 10px; top: 62px; z-index: 4; background: var(--ink); color: #fff; border-radius: 12px; padding: 10px 12px; font-weight: 600; display: flex; align-items: center; gap: 8px; justify-content: space-between; }
  .modo button { border: 0; background: #ffffff26; color: #fff; border-radius: 10px; padding: 6px 10px; font-weight: 700; }
</style>
