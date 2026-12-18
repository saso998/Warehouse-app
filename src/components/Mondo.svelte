<script lang="ts">
  // Il "mondo" 3D del magazzino: qui si guarda, si cerca, si seleziona e si sposta tutto.
  //  - un dito: gira attorno al punto guardato (l'altezza non cambia da sola)
  //  - due dita: avvicina/allontana e sposta il punto guardato sul pavimento
  //  - tocco sul pavimento: ci si sposta · tocco sulla lettera di un mobile: inquadratura comoda
  //  - per spostare qualcosa si preme "Muovi": solo allora il dito lo sposta (niente spostamenti per sbaglio)
  //  - ciò che sta tra la telecamera e il punto guardato diventa trasparente
  //  - tocco: seleziona (scatola, oggetto, ripiano, cassetto, mobile, elemento)
  //  - trascina ciò che è selezionato: lo sposti (le scatole sui ripiani o sopra altre scatole,
  //    i mobili e gli elementi sul pavimento)
  import { onMount, untrack } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { versiRotazione } from '../lib/orbita';
    import Icona from './Icona.svelte';
  import {
    S, mag, mob, scat, ogg, vano, arredo, mobiliDi, arrediDi, layoutVano, layoutOggetti, nomeMobile, nomeScatola,
    oggettiIn, scatoleIn, scatoleDentro, DIM_SCATOLA, posizionaScatola, spostaSoloScatola, salvaPosizioni, posizionaOggetto,
    salvaMobile, salvaArredo, impronta, dimMagazzino, magazzinoDi,
  } from '../lib/store.svelte';
  import type { Scatola } from '../lib/types';
  import { costruisciScena } from '../lib/scena3d';
  import { cerca } from '../lib/ricerca';
  import { TIPI_ARREDO, improntaArredo, dimArredo, dimMobile, formaOggetto } from '../lib/geometria';
  import { nav, apri, vai, avvisa } from '../lib/nav.svelte';

  let { magazzinoId, focus, altezza = '70dvh', pieno = false, comandi }: { magazzinoId: string; focus?: string; altezza?: string; pieno?: boolean; comandi?: import('svelte').Snippet } = $props();
  // ricerca compatta: un'icona che si apre in una casella; il suggerimento sparisce da solo dopo pochi secondi
  let cercaAperta = $state(false);
  let aiutoVisibile = $state(true);
  setTimeout(() => (aiutoVisibile = false), 7000);
  const focalizza = (el: HTMLInputElement) => { el.focus(); };

  type Sel =
    | { tipo: 'scatola' | 'oggetto' | 'mobile' | 'arredo'; id: string }
    | { tipo: 'vano'; id: string; punto?: { x: number; z: number } };
  let sel = $state<Sel | null>(null);
  let modo = $state<'naviga' | 'nuovaScatola' | 'nuovoOggetto'>('naviga');
  /** "Muovi" premuto: il dito sposta l'elemento selezionato invece di girare la scena */
  let muovendo = $state(false);
  /** "Sposta scatole" (pulsante a destra): ogni scatola o oggetto si trascina direttamente col dito,
   *  una dopo l'altra, senza selezionare e premere Muovi ogni volta */
  let sistema = $state(false);
  let menuPiu = $state(false);
  let q = $state('');
  let errore = $state('');
  let trascinando = $state(false);

  let box: HTMLDivElement;
  let renderer: THREE.WebGLRenderer | undefined;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  const OCCHIO = 1.6;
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
    corrente.radice.updateMatrixWorld(true); // le misure (Box3) devono vedere le posizioni vere
    nascosti.clear();
    // mobili ed elementi che possono diventare trasparenti (con tutto quello che contengono)
    scatole3 = new Map();
    for (const n of corrente.nodi.values()) if (n.userData.nodoMobile || n.userData.nodoArredo) scatole3.set(n, new THREE.Box3().setFromObject(n));
    if (primaVolta) { primaVolta = false; inquadraTutto(false); }
    if (incolla) annullaIncolla(false); // la scena è nuova: l'anteprima va rifatta
    evidenzia();
    cadendo = [];
    avviaCadute();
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
    togliFantasmi(); // prima si tolgono le trasparenze, poi si tinge (si ricalcolano al fotogramma dopo)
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

  // Mobili ed elementi tra la telecamera e il punto guardato diventano trasparenti, a ogni movimento:
  // così ciò che sta "davanti" non si sovrappone mai a quello che si vuole vedere.
  const nascosti = new Map<THREE.Object3D, [THREE.Mesh, THREE.Material | THREE.Material[]][]>();
  let scatole3 = new Map<THREE.Object3D, THREE.Box3>(); // ingombri dei mobili (si calcolano una volta per scena)
  function svela(n: THREE.Object3D) {
    for (const [mesh, orig] of nascosti.get(n) ?? []) {
      const now = mesh.material;
      (Array.isArray(now) ? now : [now]).forEach((x) => x.dispose());
      mesh.material = orig;
    }
    nascosti.delete(n);
  }
  function velo(n: THREE.Object3D) {
    const lista: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    n.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.superficie) return;
      lista.push([mesh, mesh.material]);
      const cl = (mt: THREE.Material) => { const c = mt.clone(); c.transparent = true; c.opacity = 0.1; c.depthWrite = false; c.userData = { ...c.userData, temp: true }; return c; };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cl) : cl(mesh.material);
    });
    nascosti.set(n, lista);
  }
  function togliFantasmi() { for (const n of [...nascosti.keys()]) svela(n); sporco = true; }
  function protetto(n: THREE.Object3D) {
    const id = sel?.id;
    if (!id) return false;
    // la cosa scelta (e ciò che la contiene) resta sempre piena
    for (let a: THREE.Object3D | null = n; a; a = a.parent) {
      const u = a.userData;
      if (u.nodoMobile === id || u.nodoArredo === id || u.scatolaId === id || u.oggettoId === id) return true;
    }
    let c = false;
    n.traverse((o) => { if (o.userData.scatolaId === id || o.userData.oggettoId === id || o.userData.superficieDi === id || o.userData.vanoId === id) c = true; });
    return c;
  }
  const _v = new THREE.Vector3();
  /** Rende trasparente SOLO ciò che copre davvero la vista: un mobile o un elemento attraversato dalla linea
   *  tra la telecamera e il punto guardato (più quattro linee vicine, per non lasciare spigoli davanti).
   *  Quello che si vede di lato, o che sta dietro al punto guardato, resta pieno. */
  function aggiornaOstacoli() {
    if (!corrente || !camera || !controls) return;
    if (drag && (drag.tipo === 'mobile' || drag.tipo === 'arredo')) return;
    if (scatole3.size === 0) return;
    const cp = camera.position, tg = controls.target;
    const dist = cp.distanceTo(tg);
    const destra = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    const su = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    const r = 0.25;
    const mete = [tg.clone(), tg.clone().addScaledVector(destra, r), tg.clone().addScaledVector(destra, -r), tg.clone().addScaledVector(su, r), tg.clone().addScaledVector(su, -r)];
    const raggi = mete.map((p) => new THREE.Ray(cp.clone(), p.clone().sub(cp).normalize()));
    const voglio = new Set<THREE.Object3D>();
    const hit = new THREE.Vector3();
    for (const [n, bb] of scatole3) {
      if (protetto(n)) continue;
      if (bb.containsPoint(cp)) { voglio.add(n); continue; } // la telecamera ci è dentro
      // ciò che sta vicino al punto guardato è quello che si vuole vedere: mai trasparente
      // (prima uno scaffale col punto guardato appena dietro, sul muro, spariva tutto)
      if (bb.distanceToPoint(tg) < 0.9) continue;
      for (const ry of raggi) {
        // solo ciò che sta nella metà della linea verso la telecamera: davvero "davanti"
        if (ry.intersectBox(bb, hit) && hit.distanceTo(cp) < dist * 0.6) { voglio.add(n); break; }
      }
    }
    let cambiato = false;
    const tagliato = nav.appunti ? corrente.nodi.get(nav.appunti.id) : undefined;
    if (tagliato) voglio.add(tagliato);
    for (const n of [...nascosti.keys()]) if (!voglio.has(n)) { svela(n); cambiato = true; }
    for (const n of voglio) if (!nascosti.has(n)) { velo(n); cambiato = true; }
    if (cambiato) sporco = true;
  }

  // ---------------------------------------------------------------------------
  // telecamera
  // ---------------------------------------------------------------------------
  /** Per le inquadrature: la telecamera può stare poco oltre i muri (quelli davanti diventano trasparenti). */
  function dentro(p: THREE.Vector3) {
    if (!corrente) return p;
    const mg = 1.2;
    p.x = Math.min(corrente.W + mg, Math.max(-mg, p.x));
    p.z = Math.min(corrente.P + mg, Math.max(-mg, p.z));
    p.y = Math.min(corrente.H + 2, Math.max(0.5, p.y));
    return p;
  }
  /** Porta la telecamera in `pos` a guardare `verso`, con un movimento morbido. */
  function vola(pos: THREE.Vector3, verso: THREE.Vector3, dur = 650) {
    animazione = { da: [controls.target.clone(), camera.position.clone()], a: [verso.clone(), dentro(pos.clone())], t0: performance.now(), dur };
  }
  /** Tocco sul pavimento: il punto guardato si sposta lì, a un'altezza comoda, mantenendo l'angolo di vista. */
  function vaiAlPunto(punto: THREE.Vector3) {
    const t = new THREE.Vector3(punto.x, 0.7, punto.z);
    const off = camera.position.clone().sub(controls.target);
    const len = Math.min(7, Math.max(3, off.length()));
    // se si guardava troppo di lato (radente), ci si alza un po'
    const el = Math.max(Math.asin(Math.max(-1, Math.min(1, off.y / off.length()))), 0.5);
    const oriz = new THREE.Vector3(off.x, 0, off.z).normalize();
    vola(t.clone().addScaledVector(oriz, Math.cos(el) * len).add(new THREE.Vector3(0, Math.sin(el) * len, 0)), t);
  }
  /** Vista d'insieme dall'alto, da un lato (ogni tocco passa al lato successivo). */
  let angolo = 0;
  function inquadraTutto(anima = true) {
    if (!corrente) return;
    const { W, P, H } = corrente;
    const t = new THREE.Vector3(W / 2, 0.5, P / 2);
    const dist = Math.max(W, P) * 0.95 + H;
    const dirs = [[0.3, 0.75], [0.75, -0.3], [-0.3, -0.75], [-0.75, 0.3]];
    const d = dirs[angolo++ % 4];
    const p = new THREE.Vector3(W / 2 + dist * d[0], dist * 0.85, P / 2 + dist * d[1]);
    if (anima) animazione = { da: [controls.target.clone(), camera.position.clone()], a: [t, p], t0: performance.now(), dur: 650 };
    else { controls.target.copy(t); camera.position.copy(p); controls.update(); }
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
      // un po' più lontano del minimo, e si guarda un po' sotto: il mobile resta intero sopra la barra in basso
      const dist = Math.max((Hm / 2) / Math.tan(fov / 2), (L / 2) / Math.tan(fovO / 2)) * 1.9 + 0.2;
      const y = Math.min(corrente.H + 0.5, Math.max(0.6, centro.y + 0.3)) - centro.y;
      const p = punto(centro, [fronte], dist, y);
      vola(p, centro.clone().add(new THREE.Vector3(0, -Hm * 0.14, 0)));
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
    const dist = Math.max(2.6, b.getSize(new THREE.Vector3()).length() * 4.2);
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
    | { tipo: 'scatola' | 'oggetto'; id: string; w: number; h: number; d: number; ghost: THREE.Mesh; esclusi: Set<string>; celati: THREE.Object3D[]; meta: null | { vanoId: string; x: number; z: number } | { vanoId: string; sopraId: string; dx: number; dz: number };
        superfici: Superficie[]; tetti: THREE.Mesh[]; ostacoli: [THREE.Box3, string][]; corrente: Superficie | null;
        vecchia: { vanoId: string; x: number; profondita: number } | { vanoId: string; sopraId: string } | null; sopra: Set<string>; meta2: THREE.Vector3; quat: THREE.Quaternion; problema: string | null; ultimo: PointerEvent | null }
    | { tipo: 'mobile' | 'arredo'; id: string; nodo: THREE.Object3D; da: THREE.Vector3; offset: THREE.Vector3; w: number; h: number; x: number; y: number };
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

  /** Le scatole messe "in automatico" (senza posizione salvata) vengono fissate dove sono ora, così
   *  spostando o aggiungendo una scatola le vicine non si ridispongono da sole. */
  function fissaVicine() {
    if (!corrente) return;
    const fisse: Scatola[] = [];
    for (const sup of superfici()) {
      for (const b of layoutVano(sup.vanoId, sup.wcm, undefined, sup.dcm)) {
        if (b.s.posizione || b.s.dentroScatolaId) continue;
        fisse.push({ ...b.s, posizione: { x: Math.round(b.x), profondita: Math.round(b.z) } });
      }
    }
    if (fisse.length) salvaPosizioni(fisse);
  }

  /** Prepara la "sagoma" per spostare una scatola o un oggetto (trascinando o con taglia e incolla).
   *  `nascondi`: l'originale sparisce mentre si sposta; con taglia e incolla resta visibile (trasparente). */
  function preparaScatola(tipo: 'scatola' | 'oggetto', id: string, nascondi: boolean): Extract<Drag, { ghost: THREE.Mesh }> | null {
    if (!corrente) return null;
    const nodo = corrente.nodi.get(id);
    const s = tipo === 'scatola' ? scat(id) : undefined;
    if (tipo === 'scatola' && !s) return null;
    const mo = tipo === 'oggetto' ? formaOggetto(ogg(id) ?? {}).misure : null;
    const w = s?.larghezza ?? mo?.l ?? DIM_SCATOLA.l, h = s?.altezza ?? mo?.h ?? DIM_SCATOLA.h, d = s?.profondita ?? mo?.p ?? DIM_SCATOLA.p;
    // il "fantasma" si disegna sempre sopra a tutto: non sparisce mai dietro altri mobili
    const ghost = new THREE.Mesh(new THREE.BoxGeometry(m(w), m(h), m(d)), new THREE.MeshStandardMaterial({ color: '#e8951c', transparent: true, opacity: 0.6, emissive: new THREE.Color('#e8951c'), emissiveIntensity: 0.35, depthTest: false, depthWrite: false }));
    ghost.renderOrder = 20;
    if (nodo) { ghost.position.copy(nodo.getWorldPosition(new THREE.Vector3())); ghost.quaternion.copy(nodo.getWorldQuaternion(new THREE.Quaternion())); }
    ghost.visible = nascondi; // con taglia e incolla compare solo quando si sceglie dove metterla
    scene.add(ghost);
    // si sposta solo questa scatola: quelle sopra restano e cadranno nel posto che si libera
    const esclusi = new Set([id]);
    const sopra = tipo === 'scatola' ? sopraDi(id) : new Set<string>();
    sopra.delete(id);
    const vecchia = tipo === 'scatola' ? posizioneAttuale(id) : null;
    const celati: THREE.Object3D[] = [];
    if (nascondi) {
      corrente.radice.traverse((o) => { if (esclusi.has(o.userData.scatolaId) || o.userData.oggettoId === id) { o.visible = false; celati.push(o); } });
      if (contorno) contorno.visible = false;
    }
    // bersagli calcolati una volta sola: piani dei ripiani e scatole su cui impilare
    const tetti: THREE.Mesh[] = [];
    corrente.radice.traverse((o) => { if (o.userData.scatolaId && !esclusi.has(o.userData.scatolaId) && (o as THREE.Mesh).isMesh) tetti.push(o as THREE.Mesh); });
    // ingombri delle altre scatole: la sagoma non può sovrapporsi a nessuna
    const ostacoli = tetti.map((t) => {
      const b = new THREE.Box3().setFromObject(t).expandByScalar(-0.004);
      if (sopra.has(t.userData.scatolaId)) b.translate(new THREE.Vector3(0, -m(h), 0)); // dove cadranno
      return [b, t.userData.scatolaId as string] as [THREE.Box3, string];
    });
    return { tipo, id, w, h, d, ghost, esclusi, meta: null, celati, superfici: superfici(), tetti: tipo === 'scatola' ? tetti : [], ostacoli, corrente: null, vecchia, sopra,
      meta2: ghost.position.clone(), quat: ghost.quaternion.clone(), problema: null, ultimo: null };
  }

  // --- taglia e incolla ---
  // (variabile normale, non reattiva: la scena si ricostruisce leggendola e non deve dipenderne)
  let incolla: Extract<Drag, { ghost: THREE.Mesh }> | null = null;
  let incollaStato = $state<{ pronta: boolean; problema: string | null }>({ pronta: false, problema: null });
  const tagliata = $derived(nav.appunti ? (nav.appunti.tipo === 'scatola' ? (() => { const x = scat(nav.appunti!.id); return x ? `Scatola ${x.numero}${x.scritta ? ' · ' + x.scritta : ''}` : null; })() : ogg(nav.appunti.id)?.nome ?? null) : null);
  function taglia() {
    if (!sel || (sel.tipo !== 'scatola' && sel.tipo !== 'oggetto')) return;
    fissaVicine();
    nav.appunti = { tipo: sel.tipo, id: sel.id };
    muovendo = false; sistema = false; sel = null; evidenzia();
    avvisa('Tagliata: ora tocca dove metterla');
  }
  /** La scatola tagliata resta visibile ma trasparente, così si vede da dove viene. */
  function segnaTagliata() {
    if (!corrente || !nav.appunti) return;
    const n = corrente.nodi.get(nav.appunti.id);
    if (n && !nascosti.has(n)) { velo(n); sporco = true; }
  }
  function annullaIncolla(tutto = true) {
    if (incolla) { scene.remove(incolla.ghost); incolla.ghost.geometry.dispose(); (incolla.ghost.material as THREE.Material).dispose(); }
    incolla = null; incollaStato = { pronta: false, problema: null };
    if (tutto) { nav.appunti = null; togliFantasmi(); }
    sporco = true;
  }
  function provaIncolla(e: PointerEvent) {
    if (!nav.appunti) return;
    if (!incolla) incolla = preparaScatola(nav.appunti.tipo, nav.appunti.id, false);
    if (!incolla) { avvisa('Questa scatola non c\'è più'); annullaIncolla(); return; }
    calcolaTrascina(e, incolla, true);
    if (incolla.meta) { incolla.ghost.visible = true; incolla.ghost.position.copy(incolla.meta2); incolla.ghost.quaternion.copy(incolla.quat); }
    incollaStato = { pronta: !!incolla.meta, problema: incolla.problema };
    sporco = true;
  }
  async function confermaIncolla() {
    if (!incolla?.meta || incolla.problema) return;
    drag = incolla; incolla = null; incollaStato = { pronta: false, problema: null };
    nav.appunti = null;
    await fineTrascina();
  }

  /** Dove sta ora una scatola (anche se è stata messa in automatico, senza posizione salvata). */
  function posizioneAttuale(id: string) {
    const x = scat(id);
    if (!x?.vanoId) return null;
    if (x.posizione?.sopraId) return { vanoId: x.vanoId, sopraId: x.posizione.sopraId };
    const sup = superfici().find((q) => q.vanoId === x.vanoId);
    const b = sup ? layoutVano(x.vanoId, sup.wcm, undefined, sup.dcm).find((q) => q.s.id === id) : undefined;
    return { vanoId: x.vanoId, x: b?.x ?? x.posizione?.x ?? 0, profondita: b?.z ?? x.posizione?.profondita ?? 0 };
  }
  // scatole che cadono: posizione di prima (nel mondo) → animazione dopo la ricostruzione della scena
  const cadute = new Map<string, THREE.Vector3>();
  let cadendo: { nodo: THREE.Object3D; base: THREE.Vector3; delta: THREE.Vector3; t0: number; scala: THREE.Vector3 }[] = [];
  function avviaCadute() {
    if (!corrente || !cadute.size) return;
    const t0 = performance.now();
    for (const [id, prima] of cadute) {
      const n = corrente.nodi.get(id);
      if (!n?.parent) continue;
      const delta = n.parent.worldToLocal(prima.clone()).sub(n.position);
      if (delta.length() < 0.005) continue;
      const base = n.position.clone();
      n.position.add(delta);
      cadendo.push({ nodo: n, base, delta, t0, scala: n.scale.clone() });
    }
    cadute.clear();
    sporco = true;
  }

  // --- regole per mettere le scatole: niente scatole "schiacciate" ---
  type Superficie = { mesh: THREE.Mesh; rif: THREE.Object3D; vanoId: string; wcm: number; dcm: number; altcm: number };
  function superfici(): Superficie[] {
    const out: Superficie[] = [];
    corrente?.radice.traverse((o) => { const u = o.userData; if (u.superficie) out.push({ mesh: o as THREE.Mesh, rif: u.rif, vanoId: u.vanoId, wcm: u.wcm, dcm: u.dcm, altcm: u.altcm }); });
    return out;
  }
  const dimS = (id: string) => { const s = scat(id); return { w: s?.larghezza || DIM_SCATOLA.l, h: s?.altezza || DIM_SCATOLA.h, d: s?.profondita || DIM_SCATOLA.p }; };
  /** Si sposta solo la scatola (quelle sopra restano): conta la sua altezza. */
  function altezzaPila(id: string) { return dimS(id).h; }
  /** Spazio libero in altezza su un ripiano (cm). */
  const spazioVano = (vanoId: string, lista = superfici()) => lista.find((x) => x.vanoId === vanoId)?.altcm ?? Infinity;
  /** null se la scatola `id` (con la sua pila) può stare sopra `sottoId`, altrimenti il motivo. */
  function perchéNonImpilabile(id: string, sottoId: string, lista = superfici()): string | null {
    if (sottoId === id) return 'Non si può mettere sopra sé stessa';
    if (sopraDi(id).has(sottoId)) return 'È la scatola che le sta sopra: spostala prima';
    const a = dimS(id), b = dimS(sottoId);
    const sta = (w: number, d: number) => w <= b.w + 10 && d <= b.d + 10; // al massimo 5 cm di sporgenza per lato
    if (!sta(a.w, a.d) && !sta(a.d, a.w)) return `È più grande della scatola ${scat(sottoId)?.numero ?? ''} (${a.w}×${a.d} su ${b.w}×${b.d} cm)`;
    const mesh = corrente?.nodi.get(sottoId);
    const vanoId = scat(sottoId)?.vanoId;
    if (!mesh || !vanoId) return null;
    const cima = (mesh.userData.cima as number) * 100;
    const resta = spazioVano(vanoId, lista) - cima;
    const serve = altezzaPila(id);
    if (serve > resta + 0.5) return `Non ci sta in altezza: sopra restano ${Math.max(0, Math.round(resta))} cm, ne servono ${serve}`;
    return null;
  }
  function perchéNonSulRipiano(id: string, vanoId: string, lista = superfici()): string | null {
    const serve = altezzaPila(id), c = spazioVano(vanoId, lista);
    return serve > c + 0.5 ? `Troppo alta per questo ripiano: ${serve} cm, lo spazio è ${Math.round(c)} cm` : null;
  }

  function iniziaTrascina(e: PointerEvent): boolean {
    // si trascina dopo aver premuto "Muovi" (il dito può partire da qualunque punto)
    // oppure, con "Sposta scatole" attivo, partendo con il dito sopra una scatola o un oggetto
    if (!corrente) return false;
    if (sistema && !muovendo) {
      // si trascina solo la scatola già scelta con un tocco: partendo da un'altra (o dal vuoto) la scena gira,
      // così non si sposta niente per sbaglio mentre si ruota la vista
      const h = scegli(e);
      if (!h || (h.tipo !== 'scatola' && h.tipo !== 'oggetto') || h.id !== sel?.id) return false;
    } else if (!muovendo) return false;
    if (!sel || sel.tipo === 'vano') return false;
    if (sel.tipo === 'scatola' || sel.tipo === 'oggetto') {
      if (!corrente.nodi.get(sel.id)) return false;
      const d = preparaScatola(sel.tipo, sel.id, true);
      if (!d) return false;
      drag = d;
    } else {
      const nodo = corrente.nodi.get(sel.id);
      if (!nodo) return false;
      ray.setFromCamera(ndc(e), camera);
      const p = ray.ray.intersectPlane(pavimento, new THREE.Vector3());
      if (!p) return false;
      const f = sel.tipo === 'mobile' ? impronta(mob(sel.id)!) : improntaArredo(arredo(sel.id)!);
      drag = { tipo: sel.tipo, id: sel.id, nodo, da: nodo.position.clone(), offset: nodo.position.clone().sub(p).setY(0), w: f.w, h: f.h, x: nodo.position.x * 100, y: nodo.position.z * 100 };
    }
    trascinando = true;
    return true;
  }

  function muoviTrascina(e: PointerEvent) {
    if (!drag || !corrente) return;
    if (drag.tipo === 'scatola' || drag.tipo === 'oggetto') {
      // si elabora un solo movimento per fotogramma (nel ciclo di disegno): niente scatti
      drag.ultimo = e;
      return;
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
  /** Dove va la scatola sotto il dito. Ogni ripiano è trattato come un "volume" (larghezza × spazio in altezza ×
   *  profondità): vince il primo volume attraversato dal raggio, cioè quello che si vede. La profondità è dove il
   *  raggio tocca il piano, limitata tra davanti e fondo. Se il dito passa su un montante o tra due scaffali si
   *  resta sul ripiano attuale invece di saltare. */
  function calcolaTrascina(e: PointerEvent, dd: Drag | null = drag, tocco = false) {
    if (!dd || !(dd.tipo === 'scatola' || dd.tipo === 'oggetto')) return;
    ray.setFromCamera(ndc(e), camera);
    const q = new THREE.Quaternion(), loc = new THREE.Ray(), vol = new THREE.Box3(), entra = new THREE.Vector3();
    const prova = (s: Superficie) => {
      s.rif.getWorldQuaternion(q);
      loc.origin.copy(s.rif.worldToLocal(ray.ray.origin.clone()));
      loc.direction.copy(ray.ray.direction).applyQuaternion(q.invert());
      const alt = Math.min(s.altcm, 150) / 100;
      vol.min.set(0, 0, -s.dcm / 100); vol.max.set(s.wcm / 100, alt, 0.02);
      // un ripiano che contiene la telecamera (o troppo vicino) non vale: la scatola finirebbe "dietro" lo schermo
      if (vol.containsPoint(loc.origin) || !loc.intersectBox(vol, entra)) return null;
      const t = entra.distanceTo(loc.origin);
      if (t < 0.3) return null;
      let x = entra.x * 100, z = -entra.z * 100;
      if (loc.direction.y < -1e-4) {
        const tf = -loc.origin.y / loc.direction.y;
        const pf = loc.origin.clone().addScaledVector(loc.direction, tf);
        if (pf.x >= 0 && pf.x <= s.wcm / 100) x = pf.x * 100;
        z = -pf.z * 100;
      }
      return { s, t, x, z };
    };
    let scelto: { s: Superficie; t: number; x: number; z: number } | null = null;
    for (const s of dd.superfici) { const r = prova(s); if (r && (!scelto || r.t < scelto.t)) scelto = r; }
    if (!scelto && dd.corrente) {
      // nel vuoto: si resta sul ripiano di prima, seguendo il dito di lato
      const s = dd.corrente;
      s.rif.getWorldQuaternion(q);
      loc.origin.copy(s.rif.worldToLocal(ray.ray.origin.clone()));
      loc.direction.copy(ray.ray.direction).applyQuaternion(q.invert());
      // punto del raggio più vicino al bordo davanti del ripiano
      const t = Math.abs(loc.direction.z) > 1e-4 ? -loc.origin.z / loc.direction.z : 0;
      const pf = loc.origin.clone().addScaledVector(loc.direction, Math.max(0, t));
      scelto = { s, t: 0, x: pf.x * 100, z: 0 };
    }
    // impilare: si guarda dove il raggio incontra il PIANO DI SOPRA di ogni scatola. Se cade dentro la sua faccia
    // la sagoma va lì sopra, nel punto indicato (così scorre sopra la scatola); se si è già sopra una scatola si
    // tollera un margine più largo, per non saltare avanti e indietro vicino al bordo.
    if (dd.tipo === 'scatola') {
      let migliore: { sotto: THREE.Mesh; t: number; lx: number; lz: number; hs: number; w: number; d: number } | null = null;
      const pl = new THREE.Plane(), hit = new THREE.Vector3(), cen = new THREE.Vector3();
      for (const sotto of dd.tetti) {
        const g = misure(sotto);
        sotto.getWorldPosition(cen);
        pl.set(new THREE.Vector3(0, 1, 0), -(cen.y + g.height / 2));
        if (!ray.ray.intersectPlane(pl, hit)) continue;
        const t = hit.distanceTo(ray.ray.origin);
        if (t < 0.3) continue;
        const lp = sotto.worldToLocal(hit.clone());
        const sopraQui = !!(dd.meta && 'sopraId' in dd.meta && dd.meta.sopraId === sotto.userData.scatolaId);
        const marg = sopraQui ? 0.07 : 0.01;
        if (Math.abs(lp.x) > g.width / 2 + marg || Math.abs(lp.z) > g.depth / 2 + marg) continue;
        if (!migliore || t < migliore.t) migliore = { sotto, t, lx: lp.x, lz: lp.z, hs: g.height, w: g.width, d: g.depth };
      }
      // con un tocco (senza trascinare) basta toccare la scatola, anche sul davanti
      if (!migliore && tocco) {
        const h = ray.intersectObjects(dd.tetti, false)[0];
        if (h) { const sotto = h.object as THREE.Mesh; const g = misure(sotto); migliore = { sotto, t: h.distance, lx: 0, lz: 0, hs: g.height, w: g.width, d: g.depth }; }
      }
      if (migliore && (!scelto || migliore.sotto.userData.vanoId === scelto.s.vanoId || migliore.t < scelto.t)) {
        const { sotto, hs } = migliore;
        // il centro della sagoma resta sulla scatola sotto (sporgenza massima 5 cm per lato)
        const mx = Math.max(0, (migliore.w - m(dd.w)) / 2 + 0.05), mz = Math.max(0, (migliore.d - m(dd.d)) / 2 + 0.05);
        const lx = Math.max(-mx, Math.min(mx, migliore.lx)), lz = Math.max(-mz, Math.min(mz, migliore.lz));
        const dx = Math.round(lx * 100), dz = Math.round(-lz * 100);
        const pos = sotto.localToWorld(new THREE.Vector3(dx / 100, hs / 2 + m(dd.h) / 2 + 0.005, -dz / 100));
        if (!visibile(pos)) return;
        dd.meta2.copy(pos);
        dd.quat.copy(sotto.getWorldQuaternion(new THREE.Quaternion()));
        dd.meta = { vanoId: sotto.userData.vanoId, sopraId: sotto.userData.scatolaId, dx, dz };
        dd.problema = perchéNonImpilabile(dd.id, sotto.userData.scatolaId, dd.superfici);
        if (!dd.problema) {
          const urto = urtoPila(dd, pos, sotto.userData.scatolaId);
          if (urto) dd.problema = `Toccherebbe la scatola ${scat(urto)?.numero ?? ''}`;
        }
        colora(dd, dd.problema ? '#c23a2b' : '#2f8a4c');
        sporco = true;
        return;
      }
    }
    if (!scelto) return;
    const s = scelto.s;
    dd.corrente = s;
    // il centro della scatola resta sul ripiano; la profondità sta tra il davanti e il fondo
    let x = Math.round(Math.max(-dd.w / 2, Math.min(s.wcm - dd.w / 2, scelto.x - dd.w / 2)));
    let z = Math.round(Math.max(0, Math.min(Math.max(0, s.dcm - dd.d), scelto.z - dd.d / 2)));
    // mai sovrapposta a un'altra scatola: si cerca il posto libero più vicino al dito
    const libero = postoLibero(dd, s, x, z);
    if (libero) { x = libero.x; z = libero.z; }
    const dove = s.rif.localToWorld(new THREE.Vector3(m(x + dd.w / 2), m(dd.h) / 2 + 0.003, -m(z + Math.min(dd.d, s.dcm) / 2)));
    // mai in un punto che non si vede (fuori dallo schermo o alle spalle): si resta dov'era
    if (!visibile(dove)) return;
    dd.meta2.copy(dove);
    dd.quat.copy(s.rif.getWorldQuaternion(new THREE.Quaternion()));
    dd.meta = { vanoId: s.vanoId, x, z };
    dd.problema = !libero ? 'Qui non c\'è spazio libero: sposta prima le altre scatole' : dd.tipo === 'scatola' ? perchéNonSulRipiano(dd.id, s.vanoId, dd.superfici) : null;
    colora(dd, dd.problema ? '#c23a2b' : '#e8951c');
    sporco = true;
  }
  /** Ingombro della sagoma in (x, z) cm sul ripiano `s` (in coordinate del mondo). */
  function ingombro(dd: { w: number; h: number; d: number }, s: Superficie, x: number, z: number) {
    const a = s.rif.localToWorld(new THREE.Vector3(m(x), 0.006, -m(z)));
    const b = s.rif.localToWorld(new THREE.Vector3(m(x + dd.w), m(dd.h), -m(z + Math.min(dd.d, s.dcm))));
    return new THREE.Box3().setFromPoints([a, b]);
  }
  function urta(dd: { ostacoli: [THREE.Box3, string][] }, b: THREE.Box3, salvo?: string) {
    for (const [o, id] of dd.ostacoli) if (id !== salvo && o.intersectsBox(b)) return id;
    return null;
  }
  /** Misure vere (m) di una scatola nella scena: le geometrie arrotondate non le riportano. */
  function misure(mesh: THREE.Mesh) {
    const d = mesh.userData.dim as { w: number; h: number; d: number } | undefined;
    if (d) return { width: d.w, height: d.h, depth: d.d };
    return (mesh.geometry as THREE.BoxGeometry).parameters;
  }
  /** Il punto si vede sullo schermo (davanti alla telecamera, dentro l'inquadratura)? */
  function visibile(p: THREE.Vector3) {
    const v = p.clone().project(camera);
    return v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02;
  }
  /** Una pila (sagoma con centro `c` sopra `sottoId`) non deve toccare le scatole vicine. */
  function urtoPila(dd: Extract<Drag, { ghost: THREE.Mesh }>, c: THREE.Vector3, sottoId: string) {
    const dim = new THREE.Vector3(m(dd.w), m(dd.h), m(dd.d)).applyQuaternion(dd.quat);
    const b = new THREE.Box3().setFromCenterAndSize(c, new THREE.Vector3(Math.abs(dim.x), Math.abs(dim.y), Math.abs(dim.z)).addScalar(-0.008));
    return urta(dd, b, sottoId);
  }
  /** Posto libero più vicino a (x, z) sullo stesso ripiano; null se non ce n'è entro ~80 cm. */
  function postoLibero(dd: Extract<Drag, { ghost: THREE.Mesh }>, s: Superficie, x: number, z: number) {
    if (!urta(dd, ingombro(dd, s, x, z))) return { x, z };
    const xmin = Math.round(-dd.w / 2), xmax = Math.round(s.wcm - dd.w / 2), zmax = Math.max(0, Math.round(s.dcm - dd.d));
    const prove: [number, number, number][] = [];
    for (let cx = xmin; cx <= xmax; cx++) {
      for (let cz = 0; cz <= zmax; cz += 5) {
        // si preferisce restare dentro il ripiano (senza sporgere) e alla stessa profondità
        const sporge = Math.max(0, -cx, cx + dd.w - s.wcm);
        const costo = Math.abs(cx - x) + 2 * Math.abs(cz - z) + 3 * sporge;
        if (costo <= 80) prove.push([costo, cx, cz]);
      }
    }
    prove.sort((a, b) => a[0] - b[0]);
    for (const [, cx, cz] of prove) if (!urta(dd, ingombro(dd, s, cx, cz))) return { x: cx, z: cz };
    return null;
  }

  function colora(dd: { ghost: THREE.Mesh }, c: string) {
    const mat = dd.ghost.material as THREE.MeshStandardMaterial;
    mat.color.set(c); mat.emissive.set(c);
  }

  /** Sposta un mobile o un elemento con il centro in un punto del pavimento. */
  async function mettiSulPavimento(id: string, tipo: 'mobile' | 'arredo', p: THREE.Vector3) {
    const dim = dimMagazzino(mag(magazzinoId));
    const f = tipo === 'mobile' ? impronta(mob(id)!) : improntaArredo(arredo(id)!);
    const snap = (v: number) => Math.round(v / 5) * 5;
    const x = Math.min(dim.l - f.w / 2, Math.max(f.w / 2, snap(p.x * 100)));
    const y = Math.min(dim.p - f.h / 2, Math.max(f.h / 2, snap(p.z * 100)));
    if (tipo === 'mobile') { const mm = mob(id); if (mm) await salvaMobile({ ...mm, x, y }); }
    else { const a = arredo(id); if (a) await salvaArredo({ ...a, x, y }); }
    avvisa('Spostato');
  }

  async function fineTrascina(annulla = false) {
    const dd = drag;
    drag = null; trascinando = false;
    if (!dd) return;
    try {
      if (dd.tipo === 'scatola' || dd.tipo === 'oggetto') {
        scene.remove(dd.ghost); dd.ghost.geometry.dispose(); (dd.ghost.material as THREE.Material).dispose();
        if (!annulla && dd.ultimo) calcolaTrascina(dd.ultimo, dd); // l'ultimo movimento non ancora elaborato
        if (!annulla && dd.meta && dd.problema) { avvisa(dd.problema); annulla = true; }
        if (!annulla && dd.meta) {
          if (dd.tipo === 'scatola') {
            // le scatole che stavano sopra cadono (con una breve animazione) nel posto lasciato libero
            for (const id of dd.sopra) { const n = corrente?.nodi.get(id); if (n) cadute.set(id, n.getWorldPosition(new THREE.Vector3())); }
            await spostaSoloScatola(dd.id, dd.meta.vanoId, 'sopraId' in dd.meta ? { sopraId: dd.meta.sopraId, dx: dd.meta.dx, dz: dd.meta.dz } : { x: dd.meta.x, profondita: dd.meta.z }, dd.vecchia);
          }
          else if (!('sopraId' in dd.meta)) await posizionaOggetto(dd.id, dd.meta.vanoId, dd.meta.x, dd.meta.z);
          avvisa('sopraId' in (dd.meta ?? {}) ? 'Impilata' : 'Spostata');
        } else { for (const o of dd.celati) o.visible = true; if (contorno) contorno.visible = true; sporco = true; }
      } else if (!annulla) {
        const dm = dd as Extract<Drag, { nodo: THREE.Object3D }>;
        if (dm.tipo === 'mobile') { const mm = mob(dm.id); if (mm) await salvaMobile({ ...mm, x: dm.x, y: dm.y }); }
        else { const a = arredo(dm.id); if (a) await salvaArredo({ ...a, x: dm.x, y: dm.y }); }
      } else { const dm = dd as Extract<Drag, { nodo: THREE.Object3D }>; dm.nodo.position.copy(dm.da); if (contorno) (contorno as THREE.BoxHelper).update?.(); sporco = true; }
    } catch (err) { avvisa((err as Error).message); ricostruisci(); }
  }

  function tocca(e: PointerEvent) {
    // con una scatola tagliata, il tocco sceglie dove incollarla (la vista resta libera di girare)
    if (nav.appunti && modo === 'naviga' && !muovendo && !sistema) { provaIncolla(e); return; }
    const hit = scegli(e);
    trovato = null;
    menuPiu = false;
    if (modo === 'nuovaScatola' || modo === 'nuovoOggetto') {
      fissaVicine();
      if (hit?.tipo !== 'vano' || !hit.punto) { avvisa('Tocca un ripiano, un piano o una zona'); return; }
      const w = modo === 'nuovaScatola' ? 40 : 12;
      const posizione = { x: Math.max(0, Math.round(hit.punto.x - w / 2)), profondita: Math.max(0, Math.round(hit.punto.z - w / 2)) };
      apri({ k: modo === 'nuovaScatola' ? 'scatola' : 'oggetto', vanoId: hit.id, posizione, daMondo: true });
      modo = 'naviga';
      return;
    }
    if (muovendo && sel) {
      // in modalità "Muovi" un tocco indica dove metterlo (la selezione non cambia)
      const id = sel.id, tipo = sel.tipo;
      if (tipo === 'scatola' || tipo === 'oggetto') {
        // (il tocco per posare la scatola passa dal trascinamento: stesse regole, niente sovrapposizioni)
        if (false && hit?.tipo === 'vano' && hit.punto) {
          const w = tipo === 'scatola' ? (scat(id)?.larghezza ?? 40) : 12, d = tipo === 'scatola' ? (scat(id)?.profondita ?? 40) : 12;
          const x = Math.round(hit.punto.x - w / 2), z = Math.max(0, Math.round(hit.punto.z - d / 2));
          const no = tipo === 'scatola' ? perchéNonSulRipiano(id, hit.id) : null;
          if (no) { avvisa(no); return; }
          (tipo === 'scatola' ? posizionaScatola(id, hit.id, { x, profondita: z }) : posizionaOggetto(id, hit.id, x, z)).then(() => avvisa('Spostata')).catch((err) => avvisa(err.message));
        } else if (hit?.tipo === 'scatola' && tipo === 'scatola') {
          const no = perchéNonImpilabile(id, hit.id);
          if (no) { avvisa(no); return; }
          const sotto = scat(hit.id);
          if (sotto?.vanoId) posizionaScatola(id, sotto.vanoId, { sopraId: hit.id }).then(() => avvisa('Impilata')).catch((err) => avvisa(err.message));
        } else avvisa('Tocca un ripiano o una scatola, oppure trascina');
      } else if (tipo === 'mobile' || tipo === 'arredo') {
        if (hit?.tipo === 'pavimento') mettiSulPavimento(id, tipo, hit.punto3d);
        else avvisa('Tocca il pavimento, oppure trascina');
      }
      return;
    }
    const prima = sel;
    if (hit?.tipo === 'pavimento') {
      // tocco sul pavimento: ci si sposta (e si toglie la selezione)
      vaiAlPunto(hit.punto3d);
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

    scene.background = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--fill').trim() || '#e9e6df');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f80, 1.4));
    const sole = new THREE.DirectionalLight(0xfff3e0, 1.6);
    sole.position.set(-6, 14, 8); sole.castShadow = true;
    sole.shadow.mapSize.set(2048, 2048);
    Object.assign(sole.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
    sole.shadow.bias = -0.0005;
    scene.add(sole, sole.target);

    camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    versiRotazione(controls); // lenta, versi orizzontale e verticale separati
    controls.zoomSpeed = 0.8;
    controls.panSpeed = 0.8;
    controls.screenSpacePanning = false; // spostandosi con due dita l'altezza resta la stessa
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.46; // mai sotto il pavimento né radenti
    controls.minDistance = 0.8;
    controls.addEventListener('change', () => (sporco = true));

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

    // eventi: in cattura sul contenitore, così con "Muovi" attivo il dito sposta l'elemento e non gira la scena
    const tela = renderer.domElement;
    const dita = new Set<number>();
    let inizio = { x: 0, y: 0, t: 0 };
    let mosso = false, multi = false;
    const down = (e: PointerEvent) => {
      if (e.target !== tela) return;
      dita.add(e.pointerId);
      // le dita arrivano sempre anche alla telecamera: così con due dita si zooma e ci si sposta
      // anche mentre si sta muovendo qualcosa (con un dito solo, invece, la scena non gira)
      if (dita.size > 1) { multi = true; if (drag) fineTrascina(true); controls.enableRotate = true; return; }
      inizio = { x: e.clientX, y: e.clientY, t: performance.now() };
      mosso = false; multi = false;
      if (iniziaTrascina(e)) controls.enableRotate = false;
    };
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) > 7) mosso = true;
      if (drag && mosso) muoviTrascina(e);
    };
    const up = (e: PointerEvent) => {
      if (!dita.has(e.pointerId)) return;
      dita.delete(e.pointerId);
      if (drag) {
        const scatolaInMano = drag.tipo === 'scatola' || drag.tipo === 'oggetto';
        if (!mosso && muovendo && scatolaInMano) { calcolaTrascina(e, drag, true); fineTrascina(); } // tocco = mettila lì
        else if (!mosso) { fineTrascina(true); tocca(e); }
        else fineTrascina();
        controls.enableRotate = true;
        return;
      }
      controls.enableRotate = true;
      if (!multi && !mosso && dita.size === 0 && performance.now() - inizio.t < 700) tocca(e);
    };
    const cancel = (e: PointerEvent) => { dita.delete(e.pointerId); if (drag) fineTrascina(true); controls.enableRotate = true; };
    box.addEventListener('pointerdown', down, { capture: true });
    box.addEventListener('pointermove', move, { capture: true });
    box.addEventListener('pointerup', up, { capture: true });
    box.addEventListener('pointercancel', cancel, { capture: true });

    let raf = 0;
    let ultimiOst = 0, ostacoliDaFare = true;
    const ciclo = (t: number) => {
      raf = requestAnimationFrame(ciclo);
      if (animazione) {
        const k = Math.min(1, (t - animazione.t0) / animazione.dur);
        const e = 1 - Math.pow(1 - k, 3);
        controls.target.lerpVectors(animazione.da[0], animazione.a[0], e);
        camera.position.lerpVectors(animazione.da[1], animazione.a[1], e);
        if (k >= 1) animazione = null;
        sporco = true;
      }
      if (controls.update()) sporco = true;
      if (cadendo.length) {
        // la scatola resta un attimo sospesa, poi cade (come per gravità), rimbalza e si "schiaccia" un po' all'arrivo
        cadendo = cadendo.filter((c) => {
          const tt = t - c.t0 - 350;
          if (tt < 0) { c.nodo.position.copy(c.base).add(c.delta); return true; }
          const k = Math.min(1, tt / 900);
          let resto: number, sq = 0;
          if (k < 0.45) resto = 1 - (k / 0.45) ** 2;
          else if (k < 0.7) { const u = (k - 0.45) / 0.25; resto = Math.sin(u * Math.PI) * 0.18; sq = u < 0.3 ? 1 - u / 0.3 : 0; }
          else { const u = (k - 0.7) / 0.3; resto = Math.sin(u * Math.PI) * 0.05; sq = u < 0.25 ? (1 - u / 0.25) * 0.5 : 0; }
          c.nodo.position.copy(c.base).addScaledVector(c.delta, resto);
          c.nodo.scale.set(c.scala.x * (1 + sq * 0.06), c.scala.y * (1 - sq * 0.12), c.scala.z * (1 + sq * 0.06));
          if (k >= 1) { c.nodo.position.copy(c.base); c.nodo.scale.copy(c.scala); }
          return k < 1;
        });
        sporco = true;
      }
      if (drag && (drag.tipo === 'scatola' || drag.tipo === 'oggetto')) {
        if (drag.ultimo) { const ev = drag.ultimo; drag.ultimo = null; calcolaTrascina(ev); }
        // la sagoma segue il dito in modo morbido
        const g = drag.ghost;
        if (g.position.distanceToSquared(drag.meta2) > 1e-7 || g.quaternion.angleTo(drag.quat) > 1e-4) {
          g.position.lerp(drag.meta2, 0.45); g.quaternion.slerp(drag.quat, 0.45); sporco = true;
        }
      }
      if (ostacoliDaFare && corrente && t - ultimiOst > 80) sporco = true;
      if (!sporco || !corrente) return;
      sporco = false;
      // il punto guardato resta nel magazzino, a un'altezza sensata; la telecamera mai sotto il pavimento
      const tg = controls.target;
      tg.x = Math.min(corrente.W, Math.max(0, tg.x));
      tg.z = Math.min(corrente.P, Math.max(0, tg.z));
      tg.y = Math.min(corrente.H - 0.2, Math.max(0.2, tg.y));
      if (camera.position.y < 0.35) camera.position.y = 0.35;
      // muri tra la telecamera e il centro: trasparenti
      const dir = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize();
      for (const w of corrente.muri) {
        const fuori = w.normale.dot(dir) > 0.15;
        for (const mt of w.materiali) {
          const mm = mt as THREE.MeshStandardMaterial;
          const op = (mm.userData.op as number) ?? 1;
          mm.opacity = fuori ? op * 0.1 : op; mm.depthWrite = !fuori && op >= 1;
          // pieni = opachi: così il vetro delle finestre si disegna sempre dopo il muro (prima l'ordine cambiava ruotando e sfarfallava)
          mm.transparent = fuori || op < 1;
        }
      }
      // mobili davanti a ciò che si guarda: trasparenti (al massimo 12 volte al secondo)
      // (se il fotogramma cade nella pausa, si rifà appena possibile: prima a volte non si rifaceva più)
      if (t - ultimiOst > 80) { ultimiOst = t; ostacoliDaFare = false; aggiornaOstacoli(); } else ostacoliDaFare = true;
      renderer!.render(scene, camera);
    };
    raf = requestAnimationFrame(ciclo);

    ricostruisci();
    if (focus) seleziona(focus);
    // le scritte a stencil delle scatole: appena il font è pronto si ridisegna (una volta sola)
    if (!document.fonts.check('40px "Allerta Stencil"')) document.fonts.load('40px "Allerta Stencil"').then(() => { if (corrente) { ricostruisci(); evidenzia(); } }).catch(() => {});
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
      appunti: () => nav.appunti,
      incolla: () => incolla && { meta: incolla.meta, problema: incolla.problema, sup: incolla.superfici.length },
      sovrapposte: () => { const l: [THREE.Box3, string][] = []; corrente?.radice.traverse((o) => { if (o.userData.scatolaId && (o as THREE.Mesh).isMesh && o.visible) l.push([new THREE.Box3().setFromObject(o).expandByScalar(-0.005), o.userData.scatolaId]); }); const out: string[] = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i][0].intersectsBox(l[j][0])) out.push((scat(l[i][1])?.numero ?? '?') + '/' + (scat(l[j][1])?.numero ?? '?')); return out; },
      impilabile: (id: string, sotto: string) => perchéNonImpilabile(id, sotto),
      impilabileSopra: (id: string) => { const x = scat(id); if (!x?.vanoId || !corrente?.nodi.get(id)) return null; const su = x.posizione?.sopraId; if (su) { const p = perchéNonImpilabile(su, su); void p; const mesh = corrente.nodi.get(id)!; return (mesh.userData.cima as number) * 100 > spazioVano(x.vanoId) + 0.5 ? 'pila troppo alta' : null; } return perchéNonSulRipiano(id, x.vanoId); },
      fantasma: () => (drag && 'ghost' in drag ? { x: drag.ghost.position.x, y: drag.ghost.position.y, z: drag.ghost.position.z, meta: drag.meta, problema: drag.problema } : null),
      pos: (id: string) => { const n = corrente?.nodi.get(id); if (!n) return null; const c = new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3()); return { x: c.x, y: c.y, z: c.z }; },
      etichetta: (id: string) => { const n = corrente?.nodi.get(id); if (!n) return null; let lab: THREE.Object3D | undefined; corrente!.radice.traverse((o) => { if (o.userData.etichetta === id) lab = o; }); return lab ? versoSchermo(lab.getWorldPosition(new THREE.Vector3())) : null; },
      cam: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z, tx: controls.target.x, ty: controls.target.y, tz: controls.target.z, W: corrente?.W, P: corrente?.P, H: corrente?.H, nascosti: nascosti.size }),
      pavimento: (x: number, z: number) => versoSchermo(new THREE.Vector3(x, 0, z)),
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
  $effect(() => { if (!sel) muovendo = false; });
  // appena si entra in una modalità di spostamento, le scatole "automatiche" vengono fissate al loro posto
  $effect(() => { if ((muovendo || sistema) && corrente) untrack(() => fissaVicine()); });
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
      return { titolo: nomeScatola(s), sotto: (() => { const n = og.length + scatoleDentro(s.id).length; return n ? `${n} ${n === 1 ? 'cosa' : 'cose'} dentro · tocca Apri per vederle` : 'Vuota'; })(), elenco: [...[...og].sort((x, y) => +(y.id === trovato) - +(x.id === trovato)).map((o) => (o.id === trovato ? '★ ' : '') + o.nome + (o.quantita ? ` ×${o.quantita}` : '')), ...scatoleDentro(s.id).map((d) => `Scatola ${d.numero}`)], suggerimento: 'Per spostarla premi Muovi.' };
    }
    if (c.tipo === 'oggetto') {
      const o = ogg(c.id); if (!o) return null;
      return { titolo: o.nome, sotto: o.scatolaId ? `Nella scatola ${scat(o.scatolaId)?.numero ?? '?'}` : (o.quantita ? `Quantità ${o.quantita}` : ''), elenco: [], suggerimento: 'Per spostarlo premi Muovi.' };
    }
    if (c.tipo === 'vano') {
      const v = vano(c.id); if (!v) return null;
      const sc = scatoleIn(v.id), og = oggettiIn({ vanoId: v.id });
      return { titolo: v.nome, sotto: (() => { const mm = mob(v.mobileId); return mm ? nomeMobile(mm) : ''; })(), elenco: [...sc.map((s) => { const den = v.tipo === 'cassetto' ? oggettiIn({ scatolaId: s.id }).map((o) => o.nome) : []; return `Scatola ${s.numero}${s.scritta ? ' ' + s.scritta : ''}${den.length ? ': ' + den.slice(0, 4).join(', ') + (den.length > 4 ? '…' : '') : ''}`; }), ...og.map((o) => o.nome + (o.quantita ? ` ×${o.quantita}` : ''))], suggerimento: v.tipo === 'cassetto' ? 'Cassetto aperto: qui c\'è solo l\'elenco, non serve sistemare le cose dentro.' : 'Puoi aggiungere qui una scatola o un oggetto.' };
    }
    if (c.tipo === 'mobile') {
      const mm = mob(c.id); if (!mm) return null;
      return { titolo: nomeMobile(mm) + (mm.nome ? ` · ${mm.nome}` : ''), sotto: mag(mm.magazzinoId)?.nome ?? '', elenco: [], suggerimento: 'Per spostarlo premi Muovi.' };
    }
    const a = arredo(c.id); if (!a) return null;
    return { titolo: a.nome || TIPI_ARREDO[a.tipo].nome, sotto: (() => { const d = dimArredo(a); return `${d.l}×${d.p}×${d.h} cm`; })(), elenco: [], suggerimento: 'Per spostarlo premi Muovi.' };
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
    sistema && !muovendo ? 'Tocca una scatola per sceglierla, poi trascinala. Con due dita ti sposti.'
    : modo === 'nuovaScatola' ? 'Tocca il ripiano dove mettere la nuova scatola'
      : modo === 'nuovoOggetto' ? 'Tocca il ripiano dove mettere il nuovo oggetto'
        : muovendo ? (sel?.tipo === 'mobile' || sel?.tipo === 'arredo' ? 'Trascina con il dito, o tocca il pavimento dove metterlo' : 'Trascina con il dito, o tocca il ripiano (o la scatola) dove metterla') : '',
  );
</script>

<div class="mondo" class:pieno bind:this={box} style="height:{pieno ? '100dvh' : altezza}">
  {#if errore}<div class="err">{errore}</div>{/if}

  <!-- comandi in alto (indietro, titolo…) forniti dalla pagina -->
  {#if comandi}<div class="testa3d">{@render comandi()}</div>{/if}

  <!-- ricerca: si apre dall'icona -->
  {#if cercaAperta || q}
  <div class="cerca3d">
    <div class="campo3d">
      <Icona n="cerca" s={18} />
      <input type="search" placeholder="Cerca qui…" bind:value={q} aria-label="Cerca nel magazzino" use:focalizza onblur={() => { if (!q) setTimeout(() => (cercaAperta = false), 150); }} />
      <button class="x" onclick={() => { q = ''; cercaAperta = false; }} aria-label="Chiudi la ricerca"><Icona n="x" s={18} /></button>
    </div>
    {#if risultati.length}
      <div class="risultati">
        {#each risultati as r (r.chiave)}
          <button onclick={() => vaiA(r.id, r.tipo)}><b>{r.titolo}</b><span>{r.tipo === 'scatola' ? 'Scatola' : r.tipo === 'oggetto' ? 'Oggetto' : r.tipo === 'mobile' ? 'Mobile' : ''}{r.nota ? ' · ' + r.nota : ''}</span></button>
        {/each}
      </div>
    {/if}
  </div>
  {/if}

  <!-- comandi a destra, piccoli -->
  <div class="lato">
    <button onclick={() => (cercaAperta = !cercaAperta)} aria-label="Cerca in questo magazzino" title="Cerca" class:attivo={cercaAperta}><Icona n="cerca" s={20} /></button>
    <button onclick={() => inquadraTutto()} aria-label="Vedi tutto" title="Vedi tutto (ogni tocco cambia angolo)"><Icona n="magazzino" s={20} /></button>
    {#if sel}<button onclick={() => sel && sel.tipo !== 'vano' && inquadra(sel.id)} aria-label="Avvicinati" title="Avvicinati"><Icona n="mirino" s={20} /></button>{/if}
    <button class:attivo={sistema} onclick={() => { sistema = !sistema; muovendo = false; modo = 'naviga'; }} aria-label="Sposta scatole" aria-pressed={sistema} title="Sposta scatole"><Icona n="croce" s={20} /></button>
  </div>

  {#if tagliata}
    <div class="modo muovi incolla" role="status">
      <span class="mt"><b>✂ {tagliata}</b><span>{incollaStato.problema ?? (incollaStato.pronta ? 'Va bene qui? Puoi toccare un altro punto' : 'Gira la vista e tocca il ripiano (o la scatola) dove metterla')}</span></span>
      <span class="pulsanti">
        {#if incollaStato.pronta && !incollaStato.problema}<button class="ok" onclick={confermaIncolla}>Metti qui</button>{/if}
        <button onclick={() => annullaIncolla()}>Annulla</button>
      </span>
    </div>
  {:else if suggerimentoModo}
    {#if sistema && !muovendo}
      <!-- modalità sposta: solo una piccola etichetta in basso, per non coprire la scena -->
      <div class="pillola" role="status">
        <Icona n="croce" s={16} />
        <span>{sel && (sel.tipo === 'scatola' || sel.tipo === 'oggetto') ? 'Trascina la scatola scelta' : 'Tocca una scatola, poi trascinala'}</span>
        {#if sel && (sel.tipo === 'scatola' || sel.tipo === 'oggetto')}<button onclick={taglia} aria-label="Taglia"><Icona n="forbici" s={16} /></button>{/if}
        <button class="fatto" onclick={() => (sistema = false)}>Fatto</button>
      </div>
    {:else}
    <div class="modo" class:muovi={muovendo}><span class="mt">{#if muovendo}<b>Muovi: {info?.titolo}</b>{/if}<span>{suggerimentoModo}</span></span>
      {#if muovendo}<button onclick={() => (muovendo = false)}>Fatto</button>{:else}<button onclick={() => (modo = 'naviga')}>Annulla</button>{/if}</div>
    {/if}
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
  {#if info && sel && !trascinando && !muovendo && !sistema && !tagliata}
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
          <button onclick={() => (muovendo = true)}><Icona n="croce" s={17} /> Muovi</button>
          <button onclick={taglia}><Icona n="forbici" s={17} /> Taglia</button>
          <button onclick={() => apri({ k: 'scatola', id })}>Modifica</button>
        {:else if sel.tipo === 'oggetto'}
          {@const id = sel.id}
          <button onclick={() => apri({ k: 'oggetto', id })}>Apri</button>
          <button onclick={() => (muovendo = true)}><Icona n="croce" s={17} /> Muovi</button>
          <button onclick={taglia}><Icona n="forbici" s={17} /> Taglia</button>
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
            <button onclick={() => (muovendo = true)}><Icona n="croce" s={17} /> Muovi</button>
            <button onclick={() => ruota()}>↻ Ruota</button>
            <button onclick={() => apri({ k: 'mobile', id })}>Misure</button>
          {/if}
        {:else}
          {@const id = sel.id}
          {#if !S.modalitaSemplice}
            <button onclick={() => (muovendo = true)}><Icona n="croce" s={17} /> Muovi</button>
            <button onclick={() => ruota('y')}>↻ Gira</button>
            <button onclick={() => ruota('x')}>⤵ Ribalta</button>
            <button onclick={() => ruota('z')}>⟲ Sul fianco</button>
            <button onclick={() => apri({ k: 'arredo', id })}>Modifica</button>
          {/if}
        {/if}
      </div>
    </div>
  {:else if !sel && !suggerimentoModo && !trascinando}
    <div class="aiuto" class:via={!aiutoVisibile}>Un dito: gira · Due dita: zoom e sposta · Tocca il pavimento per andarci · Tocca una lettera per vedere il mobile</div>
  {/if}
</div>

<style>
  /* comandi in "vetro" sopra il 3D (stile Apple), chiari o scuri secondo il tema */
  .mondo { --alto: 12px; --basso: 12px; position: relative; width: 100%; overflow: hidden; background: var(--fill); border-radius: 24px; user-select: none; -webkit-user-select: none; }
  /* a tutto schermo: i comandi stanno sotto la barra in alto e sopra quella delle sezioni in basso */
  .mondo.pieno { position: fixed; inset: 0; z-index: 1; border-radius: 0; --alto: calc(env(safe-area-inset-top) + 64px); --basso: calc(env(safe-area-inset-bottom) + 84px); }
  .testa3d { position: absolute; left: 0; right: 0; top: 0; z-index: 6; padding: calc(env(safe-area-inset-top) + 10px) 12px 0; display: flex; align-items: center; gap: 8px; pointer-events: none; }
  .testa3d :global(> *) { pointer-events: auto; }
  .err { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ink2); padding: 20px; text-align: center; }
  .cerca3d { position: absolute; top: var(--alto); left: 12px; right: 62px; z-index: 5; }
  .campo3d, .lato button, .menu button, .barra3d, .risultati, .aiuto, .modo { background: var(--glass); -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); border: 1px solid var(--glass-line); }
  .campo3d { display: flex; align-items: center; gap: 6px; border-radius: 16px; padding: 4px 8px 4px 12px; box-shadow: 0 6px 20px rgba(0,0,0,.12); color: var(--ink2); }
  .campo3d input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 17px; padding: 8px 0; color: var(--ink); }
  .campo3d input::-webkit-search-cancel-button { display: none; }
  .campo3d .x { border: 0; background: none; width: 36px; height: 36px; display: grid; place-items: center; color: var(--ink2); }
  .risultati { margin-top: 6px; border-radius: 16px; box-shadow: var(--shadow-alta); overflow: hidden; }
  .risultati button { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 11px 14px; border-top: 1px solid var(--line); color: var(--ink); }
  .risultati button:first-child { border-top: 0; }
  .risultati b { display: block; font-size: 16px; font-weight: 600; }
  .risultati span { font-size: 13px; color: var(--ink2); }
  .lato { position: absolute; top: var(--alto); right: 12px; display: flex; flex-direction: column; gap: 8px; z-index: 3; }
  .lato button { width: 42px; height: 42px; border-radius: 14px; display: grid; place-items: center; color: var(--ink); box-shadow: 0 6px 20px rgba(0,0,0,.12); }
  .lato button.attivo { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
  .piu { position: absolute; right: 12px; bottom: var(--basso); z-index: 4; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
  .fab { width: 50px; height: 50px; border-radius: 50%; border: 0; background: var(--accent); color: var(--accent-ink); box-shadow: 0 10px 24px rgba(0,0,0,.22); display: grid; place-items: center; }
  .fab.aperto { background: var(--ink); color: var(--bg); }
  .menu { display: flex; flex-direction: column; gap: 6px; align-items: flex-end; }
  .menu button { border-radius: 16px; padding: 10px 14px; font-weight: 600; display: flex; align-items: center; gap: 8px; box-shadow: 0 6px 20px rgba(0,0,0,.14); color: var(--ink); }
  .barra3d { position: absolute; left: 10px; right: 10px; bottom: var(--basso); z-index: 5; border-radius: 26px; padding: 14px 16px; box-shadow: var(--shadow-alta); color: var(--ink); }
  .testa { display: flex; align-items: flex-start; gap: 8px; }
  .tt { flex: 1; min-width: 0; }
  .t1 { font-weight: 700; font-size: 19px; letter-spacing: -0.01em; }
  .t2 { font-size: 13px; color: var(--ink2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chiudi { border: 0; background: var(--press); color: var(--ink); width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; flex: none; }
  .elenco { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 2px; }
  .elenco span { background: var(--fill); border-radius: 999px; padding: 4px 10px; font-size: 13px; font-weight: 600; }
  .elenco span.on { background: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .azioni3d { display: flex; gap: 8px; margin-top: 12px; overflow-x: auto; scrollbar-width: none; }
  .azioni3d button { flex: none; border: 0; background: var(--fill); color: var(--ink); border-radius: 14px; padding: 11px 14px; font-weight: 600; font-size: 15px; display: inline-flex; align-items: center; gap: 5px; }
  .azioni3d button:first-child, .azioni3d button.primo { background: var(--accent); color: var(--accent-ink); }
  .aiuto.via { opacity: 0; }
  .sugg { font-size: 13px; color: var(--ink2); margin-top: 8px; }
  .aiuto { position: absolute; left: 12px; right: 76px; bottom: var(--basso); z-index: 2; font-size: 12.5px; transition: opacity .6s; color: var(--ink2); border-radius: 12px; padding: 7px 11px; pointer-events: none; }
  .modo { position: absolute; left: 12px; right: 12px; top: var(--alto); z-index: 4; color: var(--ink); border-radius: 18px; padding: 12px 14px; font-weight: 600; display: flex; align-items: center; gap: 10px; justify-content: space-between; box-shadow: var(--shadow-alta); }
  .mt { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 14px; color: var(--ink2); font-weight: 500; }
  .mt b { font-size: 16px; color: var(--ink); font-weight: 700; }
  .pillola { position: absolute; left: 50%; bottom: var(--basso); transform: translateX(-50%); z-index: 4; display: flex; align-items: center; gap: 8px; max-width: calc(100% - 100px);
    padding: 5px 5px 5px 12px; border-radius: 999px; font-size: 13.5px; font-weight: 600; color: var(--ink); white-space: nowrap;
    background: var(--glass); -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); border: 1px solid var(--glass-line); box-shadow: var(--shadow-alta); }
  .pillola span { overflow: hidden; text-overflow: ellipsis; }
  .pillola button { flex: none; border: 0; border-radius: 999px; height: 34px; min-width: 34px; padding: 0 10px; display: grid; place-items: center; background: var(--fill); color: var(--ink); font-weight: 650; }
  .pillola button.fatto { background: var(--accent); color: var(--accent-ink); }
  .modo.incolla .pulsanti { display: flex; flex-direction: column; gap: 6px; }
  .modo.muovi { top: auto; bottom: var(--basso); right: 74px; border-color: color-mix(in srgb, var(--accent) 60%, transparent); }
  .modo button { flex: none; border: 0; background: var(--fill); color: var(--ink); border-radius: 12px; padding: 9px 12px; font-weight: 600; }
  .modo.muovi button:last-child { background: var(--accent); color: var(--accent-ink); }
  .modo.incolla button.ok { background: var(--accent); color: var(--accent-ink); }
  .modo.incolla .pulsanti button:last-child:not(.ok) { background: var(--fill); color: var(--ink); }
</style>
