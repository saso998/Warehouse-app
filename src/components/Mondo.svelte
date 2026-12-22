<script lang="ts">
  // Il "mondo" 3D del magazzino: qui si guarda, si cerca, si seleziona e si sposta tutto.
  //  - un dito: gira attorno al punto guardato · due dita: zoom e spostamento
  //  - tocco sul pavimento vuoto: ci si sposta lì
  //  - tocco: seleziona (scatola, oggetto, mobile toccandone la struttura o un ripiano, cassetto, elemento)
  //  - scatole e oggetti: si toccano per sceglierli, poi si trascinano col dito (sui ripiani, a terra,
  //    sopra altre scatole; una pila si sposta tutta insieme)
  //  - mobili ed elementi: si spostano solo dopo aver premuto "Muovi" (sono grandi: niente spostamenti per sbaglio)
  //  - lontano o in un altro magazzino: "Taglia" e poi si tocca dove metterlo
  //  - ciò che sta tra la telecamera e il punto guardato diventa trasparente
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { versiRotazione } from '../lib/orbita';
    import Icona from './Icona.svelte';
  import {
    S, mag, mob, scat, ogg, vano, mobiliDi, layoutPezzi, misurePezzo, nomePezzo, sopraA, posizionaPezzo, nomeMobile, nomeScatola,
    oggettiIn, scatoleIn, scatoleDentro, DIM_SCATOLA, posizionaScatola, spostaSoloScatola, salvaPosizioni, posizionaOggetto,
    salvaMobile, salvaOggetto, eliminaOggetto, spostaScatola, togliDallaPila, spostaOggetto, impronta, dimMagazzino, magazzinoDi, pavimentoDi, vaniDi,
  } from '../lib/store.svelte';
  import type { Oggetto, Scatola } from '../lib/types';
  import { costruisciScena } from '../lib/scena3d';
  import { cerca } from '../lib/ricerca';
  import { dimMobile, ingombroOggetto } from '../lib/geometria';
  import { nav, apri, vai, avvisa, chiedi } from '../lib/nav.svelte';
  import Foto from './Foto.svelte';
  import { inRicerca, cercabilePredefinito } from '../lib/catalogo';

  let { magazzinoId, focus, altezza = '70dvh', pieno = false, comandi }: { magazzinoId: string; focus?: string; altezza?: string; pieno?: boolean; comandi?: import('svelte').Snippet } = $props();
  // ricerca compatta: un'icona che si apre in una casella; il suggerimento sparisce da solo dopo pochi secondi
  let cercaAperta = $state(false);
  let aiutoVisibile = $state(true);
  setTimeout(() => (aiutoVisibile = false), 7000);
  const focalizza = (el: HTMLInputElement) => { el.focus(); };

  /** Punto toccato su un piano (ripiano, piano del tavolo, zona, pavimento): serve per "aggiungi qui". */
  type Qui = { vanoId: string; punto: { x: number; z: number } };
  type Sel =
    | { tipo: 'scatola' | 'oggetto'; id: string }
    | { tipo: 'mobile'; id: string; qui?: Qui }
    | { tipo: 'vano'; id: string }; // cassetto (aperto, con l'elenco)
  let sel = $state<Sel | null>(null);
  let modo = $state<'naviga' | 'nuovaScatola' | 'nuovoOggetto'>('naviga');
  /** "Muovi" premuto su un mobile o un elemento: il dito lo sposta invece di girare la scena */
  let muovendo = $state(false);
  /** spostando una scatola si portano con sé anche quelle impilate sopra */
  let conPila = $state(true);
  /** interruttore "Spostamento" (a destra): solo quando è acceso scatole e oggetti si trascinano col dito,
   *  così non si spostano mai per sbaglio. Spento: il dito gira soltanto la vista. */
  let spostamento = $state(false);
  let menuPiu = $state(false);
  let menuAltro = $state(false); // il menu ⋯ con le cose che si fanno di rado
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
  let contorni: THREE.Object3D[] = [];
  let primaVolta = true;
  let sporco = true;
  let girato = false; // si è mossa solo la telecamera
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
      magazzino: g, mobili: [...mobiliDi(magazzinoId), ...(pavimentoDi(magazzinoId) ? [pavimentoDi(magazzinoId)!] : [])], vani: S.vani, scatole: S.scatole,
      layout: (vanoId, larghezza, profondita) => layoutPezzi(vanoId, larghezza, undefined, profondita),
      evidVano: sel?.tipo === 'vano' ? sel.id : undefined, // un cassetto selezionato si apre
    });
    scene.add(corrente.radice);
    corrente.radice.updateMatrixWorld(true); // le misure (Box3) devono vedere le posizioni vere
    nascosti.clear();
    // mobili e cose grandi a terra (auto, frigorifero, pilastri…) che possono diventare trasparenti (con tutto quello che contengono)
    scatole3 = new Map();
    for (const n of corrente.nodi.values()) if (n.userData.nodoMobile || grandeATerra(n)) scatole3.set(n, new THREE.Box3().setFromObject(n));
    // cose che possono diventare trasparenti: i mobili (non il pavimento) e tutto ciò che sta a terra, scatole comprese
    velabili = new Map();
    for (const [n, bb] of scatole3) if (!(n.userData.nodoMobile && mob(n.userData.nodoMobile)?.tipo === 'pavimento')) velabili.set(n, bb);
    for (const n of corrente.nodi.values())
      if ((n.userData.scatolaId || n.userData.oggettoId) && !velabili.has(n) && aTerra(n)) velabili.set(n, new THREE.Box3().setFromObject(n));
    if (primaVolta) { primaVolta = false; inquadraTutto(false); }
    if (incolla) annullaIncolla(false); // la scena è nuova: l'anteprima va rifatta
    evidenzia();
    cadendo = [];
    avviaCadute();
    sporco = true;
  }

  /** Sta appoggiato sul pavimento della stanza (anche impilato su altre cose a terra)? */
  function aTerra(n: THREE.Object3D) { for (let a: THREE.Object3D | null = n.parent; a; a = a.parent) if (a.userData.nodoPavimento) return true; return false; }
  /** Un oggetto grande a terra (o appeso al muro): come i mobili, copre la vista e fa da ostacolo. */
  function grandeATerra(n: THREE.Object3D) {
    const id = n.userData.oggettoId as string | undefined, d = n.userData.dim as { w: number; h: number; d: number } | undefined;
    if (!id || !d || !n.userData.dim) return false;
    const o = ogg(id);
    return !!o && !o.posizione?.sopraId && mob(vano(o.vanoId)?.mobileId)?.tipo === 'pavimento' && (d.h >= 0.5 || Math.max(d.w, d.d) >= 1.2);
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
  function tingi(nodo: THREE.Object3D, soloStruttura = false) {
    nodo.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.superficie) return;
      // per un mobile si tinge solo la struttura, non le scatole appoggiate
      if (soloStruttura && (mesh.userData.scatolaId || mesh.userData.oggettoId)) return;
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
  /** Evidenzia il piano toccato (dove andrà ciò che si aggiunge). */
  function evidenziaPiano(vanoId: string, punto?: { x: number; z: number }) {
    let surf: THREE.Object3D | undefined;
    corrente?.radice.traverse((o) => { if (o.userData.superficieDi === vanoId) surf = o; });
    const piano = surf?.children.find((c) => c.userData.superficie) as THREE.Mesh | undefined;
    if (!surf || !piano) return;
    if (piano.userData.terra && punto) {
      // a terra si segna solo un cerchio nel punto toccato, non tutto il pavimento
      const c = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 32), new THREE.MeshBasicMaterial({ color: '#e8951c', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
      c.rotation.x = -Math.PI / 2; c.position.set(punto.x / 100, 0.006, -punto.z / 100); c.renderOrder = 5;
      surf.add(c); contorni.push(c);
      return;
    }
    const evid = new THREE.Mesh(piano.geometry, new THREE.MeshBasicMaterial({ color: '#e8951c', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    evid.position.copy(piano.position); evid.position.y += 0.004; evid.rotation.copy(piano.rotation);
    evid.renderOrder = 5; evid.userData.nonColpire = true;
    surf.add(evid); contorni.push(evid);
  }
  function evidenzia() {
    togliFantasmi(); // prima si tolgono le trasparenze, poi si tinge (si ricalcolano al fotogramma dopo)
    for (const c of contorni) c.parent?.remove(c);
    contorni = [];
    for (const [mesh, orig] of tinte) {
      const now = mesh.material;
      (Array.isArray(now) ? now : [now]).forEach((x) => x.dispose());
      mesh.material = orig;
    }
    tinte = [];
    if (!corrente || !sel) { sporco = true; return; }
    if (sel.tipo === 'vano') {
      // cassetto: contorno sul frontale (è già aperto)
      const vid = sel.id;
      let fr: THREE.Object3D | undefined;
      corrente.radice.traverse((o) => { if (o.userData.vanoId === vid && !o.userData.superficie && (o as THREE.Mesh).isMesh && !o.userData.scatolaId && !o.userData.oggettoId) fr ??= o; });
      if (fr) { const h = new THREE.BoxHelper(fr, 0xe8951c); scene.add(h); contorni.push(h); }
    } else {
      const nodo = corrente.nodi.get(sel.id);
      if (nodo) { const h = new THREE.BoxHelper(nodo, 0xe8951c); scene.add(h); contorni.push(h); tingi(nodo, sel.tipo === 'mobile'); }
      if (sel.tipo === 'mobile' && sel.qui) evidenziaPiano(sel.qui.vanoId, sel.qui.punto);
    }
    sporco = true;
  }

  // Mobili ed elementi tra la telecamera e il punto guardato diventano trasparenti, a ogni movimento:
  // così ciò che sta "davanti" non si sovrappone mai a quello che si vuole vedere.
  const nascosti = new Map<THREE.Object3D, [THREE.Mesh, THREE.Material | THREE.Material[]][]>();
  let scatole3 = new Map<THREE.Object3D, THREE.Box3>(); // ingombri dei mobili (si calcolano una volta per scena)
  let velabili = new Map<THREE.Object3D, THREE.Box3>(); // tutto ciò che può coprire la vista (mobili e cose a terra)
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
      // resta un "fantasma" leggero: si capisce che c'è, ma si vede attraverso (e il dito ci passa attraverso)
      const cl = (mt: THREE.Material) => { const c = mt.clone(); c.transparent = true; c.opacity = 0.22; c.depthWrite = false; c.userData = { ...c.userData, temp: true, velato: true }; return c; };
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
      if (u.nodoMobile === id || u.scatolaId === id || u.oggettoId === id) return true;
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
    if (drag && drag.tipo === 'mobile') return;
    if (velabili.size === 0) return;
    const cp = camera.position, tg = controls.target;
    // C'è qualcosa di scelto? Allora diventa trasparente tutto ciò che sta tra l'occhio e QUELLO,
    // da qualunque lato lo si guardi (anche ruotando): raggi verso il centro, gli spigoli e le facce della cosa scelta.
    // (non la cosa che si sta spostando: lì conta dove la si mette)
    const scelto = sel && !trascinando && !muovendo && sel.id !== nav.appunti?.id ? corrente.nodi.get(sel.id) : undefined;
    if (scelto) {
      camera.updateMatrixWorld();
      // riquadro sullo schermo di un ingombro (coordinate -1…1); null se è (anche in parte) dietro l'occhio
      const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), raggio = new THREE.Raycaster();
      const riquadro = (b: THREE.Box3) => {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const sx of [b.min.x, b.max.x]) for (const sy of [b.min.y, b.max.y]) for (const sz of [b.min.z, b.max.z]) {
          _p.set(sx, sy, sz).applyMatrix4(camera.matrixWorldInverse);
          if (_p.z > -0.05) return null;
          _p.applyMatrix4(camera.projectionMatrix);
          x0 = Math.min(x0, _p.x); x1 = Math.max(x1, _p.x); y0 = Math.min(y0, _p.y); y1 = Math.max(y1, _p.y);
        }
        return { x0, x1, y0, y1 };
      };
      const tb = new THREE.Box3().setFromObject(scelto);
      const rt = riquadro(tb);
      const dt = tb.distanceToPoint(cp), ct = tb.getCenter(new THREE.Vector3()).distanceTo(cp);
      const voglio = new Set<THREE.Object3D>();
      for (const [n, bb] of velabili) {
        if (protetto(n)) continue;
        if (bb.containsPoint(cp)) { voglio.add(n); continue; }
        // almeno un pezzo deve stare più vicino all'occhio della cosa scelta
        if (!(bb.distanceToPoint(cp) < dt - 0.02)) continue;
        const rc = riquadro(bb);
        if (!rc || !rt) { voglio.add(n); continue; } // è tra l'occhio e la cosa, così vicino da uscire dallo schermo
        // sullo schermo i due riquadri si sovrappongono?
        const ox0 = Math.max(rc.x0, rt.x0), ox1 = Math.min(rc.x1, rt.x1), oy0 = Math.max(rc.y0, rt.y0), oy1 = Math.min(rc.y1, rt.y1);
        if (ox1 - ox0 <= 0.01 || oy1 - oy0 <= 0.01) continue;
        // nella zona sovrapposta, chi si incontra prima guardando? (qualche raggio sparso)
        let davanti = false, provati = 0;
        for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
          raggio.setFromCamera(new THREE.Vector2(ox0 + (ox1 - ox0) * fx, oy0 + (oy1 - oy0) * fy), camera);
          const hc = raggio.ray.intersectBox(bb, _a), ht = raggio.ray.intersectBox(tb, _b);
          if (!hc || !ht) continue;
          provati++;
          if (hc.distanceTo(cp) < ht.distanceTo(cp) - 0.02) { davanti = true; break; }
        }
        if (davanti || (!provati && bb.getCenter(_v).distanceTo(cp) < ct)) voglio.add(n);
      }
      applicaVeli(voglio);
      return;
    }
    const dist = cp.distanceTo(tg);
    const destra = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    const su = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    const r = 0.25;
    const mete = [tg.clone(), tg.clone().addScaledVector(destra, r), tg.clone().addScaledVector(destra, -r), tg.clone().addScaledVector(su, r), tg.clone().addScaledVector(su, -r)];
    const raggi = mete.map((p) => new THREE.Ray(cp.clone(), p.clone().sub(cp).normalize()));
    const voglio = new Set<THREE.Object3D>();
    const hit = new THREE.Vector3();
    for (const [n, bb] of velabili) {
      if (protetto(n)) continue;
      if (bb.containsPoint(cp)) { voglio.add(n); continue; } // la telecamera ci è dentro
      // ciò che sta vicino al punto guardato è quello che si vuole vedere: mai trasparente
      // (prima uno scaffale col punto guardato appena dietro, sul muro, spariva tutto)
      if (bb.distanceToPoint(tg) < 0.9) continue;
      for (const ry of raggi) {
        // solo ciò che sta tra la telecamera e il punto guardato: davvero "davanti"
        if (ry.intersectBox(bb, hit) && hit.distanceTo(cp) < dist * 0.6) { voglio.add(n); break; }
      }
    }
    applicaVeli(voglio);
  }
  function applicaVeli(voglio: Set<THREE.Object3D>) {
    if (!corrente) return;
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
  function dentro(p: THREE.Vector3, mg = 1.2) {
    if (!corrente) return p;
    p.x = Math.min(corrente.W + mg, Math.max(-mg, p.x));
    p.z = Math.min(corrente.P + mg, Math.max(-mg, p.z));
    p.y = Math.min(corrente.H + 2, Math.max(0.5, p.y));
    return p;
  }
  /** Porta la telecamera in `pos` a guardare `verso`, con un movimento morbido. */
  function vola(pos: THREE.Vector3, verso: THREE.Vector3, dur = 650, mg = 1.2) {
    animazione = { da: [controls.target.clone(), camera.position.clone()], a: [verso.clone(), dentro(pos.clone(), mg)], t0: performance.now(), dur };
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
  function punto(centro: THREE.Vector3, direzioni: THREE.Vector3[], dist: number, alzo: number, mg = 1.2) {
    let migliore: THREE.Vector3 | null = null, best = -Infinity;
    const r = new THREE.Ray(), hit = new THREE.Vector3();
    for (const d of direzioni) {
      const p = dentro(centro.clone().addScaledVector(d.clone().setY(0).normalize(), dist).add(new THREE.Vector3(0, alzo, 0)), mg);
      const reale = Math.hypot(p.x - centro.x, p.z - centro.z);
      // quanti mobili o elementi starebbero in mezzo (quelli vicini al punto non diventano trasparenti: meglio evitarli)
      r.set(p, centro.clone().sub(p).normalize());
      const lung = p.distanceTo(centro);
      let coperto = 0;
      for (const bb of scatole3.values()) if (!bb.containsPoint(centro) && r.intersectBox(bb, hit) && hit.distanceTo(p) < lung - 0.05) coperto++;
      // si preferisce la prima direzione (il davanti) se c'è abbastanza spazio e niente in mezzo
      const punteggio = (reale >= dist * 0.85 ? 1000 - direzioni.indexOf(d) : reale) - coperto * 2000;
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
      // tutto il mobile deve stare nello schermo, sopra la barra in basso (che ne copre circa un terzo):
      // in altezza c'è circa il 60% dello schermo, in larghezza tutto. Se serve, l'occhio va oltre il muro
      // (che diventa trasparente) e ciò che sta in mezzo diventa trasparente.
      // fascia libera: dall'8% (sotto i pulsanti in alto) al 72% (sopra la barra) dello schermo
      const VIS = 0.62, SU = 0.1; // altezza della fascia; quanto il suo centro sta sopra il centro dello schermo
      const dist = Math.max((Hm * 1.08 / 2) / Math.tan(fov / 2) / VIS, (L * 1.1 / 2) / Math.tan(fovO / 2)) + Pm / 2;
      const y = Math.min(corrente.H + 0.5, Math.max(0.6, centro.y + 0.3)) - centro.y;
      const p = punto(centro, [fronte], dist, y, dist + 1);
      // si guarda più in basso del centro: così il mobile sale nella parte libera dello schermo
      const giu = SU * 2 * p.distanceTo(centro) * Math.tan(fov / 2);
      vola(p, centro.clone().add(new THREE.Vector3(0, -giu, 0)), 650, dist + 1);
    } else {
      const centro = base.clone().add(new THREE.Vector3(0, Hm, 0));
      const dist = Math.max(L, Pm) * 1.25 + 1.0;
      const diag = [fronte.clone().add(lato), fronte.clone().sub(lato), lato.clone().sub(fronte), lato.clone().negate().sub(fronte)];
      vola(punto(centro, diag, dist, dist * 0.85), centro);
    }
  }
  /** Avvicina la telecamera a un elemento: i mobili con il loro preset, scatole e oggetti dal davanti del loro mobile. */
  function inquadra(id: string) {
    if (mob(id)) return presetMobile(id);
    const nodo = corrente?.nodi.get(id);
    if (!nodo || !corrente) return;
    const b = new THREE.Box3().setFromObject(nodo);
    const c = b.getCenter(new THREE.Vector3());
    let mobileNodo: THREE.Object3D | null = nodo;
    while (mobileNodo && !mobileNodo.userData.nodoMobile) mobileNodo = mobileNodo.parent;
    const q = mobileNodo ? mobileNodo.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q), l = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const tipo = mobileNodo ? mob(mobileNodo.userData.nodoMobile)?.tipo : undefined;
    const dist = Math.max(2.6, b.getSize(new THREE.Vector3()).length() * 1.3 + 0.8);
    // a terra (o su tavoli e zone): dall'alto, di sbieco, dal lato con più spazio
    if (!mobileNodo || (tipo && !TIPI_FRONTALI.has(tipo))) {
      const giro = [f, f.clone().add(l), l, l.clone().sub(f), f.clone().negate(), l.clone().negate().sub(f), l.clone().negate(), f.clone().sub(l)];
      // si guarda un po' sotto: la cosa scelta resta sopra la barra in basso
      vola(punto(c, giro, dist, dist * 0.8), c.clone().add(new THREE.Vector3(0, -dist * 0.2, 0)));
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
  function colpi(e: PointerEvent) {
    ray.setFromCamera(ndc(e), camera);
    return ray.intersectObject(corrente!.radice, true).filter((h) => {
      const mt = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (h.object.userData.nonColpire || contorni.includes(h.object)) return false;
      if (mt && !Array.isArray(mt) && ((mt.transparent && mt.opacity < 0.3) || mt.userData.velato) && !h.object.userData.superficie) return false; // muri e mobili trasparenti
      if (Array.isArray(mt) && mt.some((x) => x.userData.velato)) return false;
      return true;
    });
  }
  /** Mobile che contiene un oggetto della scena. */
  function mobileDi(o: THREE.Object3D | null): string | undefined {
    for (let a = o; a; a = a.parent) if (a.userData.nodoMobile) return a.userData.nodoMobile;
    return undefined;
  }
  /** Primo elemento significativo sotto il dito. */
  type Colpo =
    | { tipo: 'scatola' | 'oggetto'; id: string }
    | { tipo: 'mobile'; id: string; qui?: Qui }
    | { tipo: 'vano'; id: string }
    | { tipo: 'pavimento'; punto3d: THREE.Vector3; qui?: Qui };
  function scegli(e: PointerEvent): Colpo | null {
    if (!corrente) return null;
    // toccando lo spazio vuoto sopra un ripiano (il dito "attraversa" lo scaffale e arriva al muro o al pavimento)
    // si intende quel ripiano
    let vuoto: ReturnType<typeof pianoSotto> | undefined;
    const ripianoVuoto = (dist: number): Colpo | null => {
      vuoto ??= pianoSotto(superfici(), true);
      if (!vuoto || vuoto.t > dist) return null;
      const mid = mobileDi(vuoto.s.rif);
      return mid ? { tipo: 'mobile', id: mid, qui: { vanoId: vuoto.s.vanoId, punto: { x: Math.max(0, Math.min(vuoto.s.wcm, vuoto.x)), z: Math.max(0, Math.min(vuoto.s.dcm, vuoto.z)) } } } : null;
    };
    const lista = colpi(e);
    for (const h of lista) {
      const u = h.object.userData;
      if ((h.object as THREE.Line).isLine) continue;
      if (u.superficie) {
        const loc = (u.rif as THREE.Object3D).worldToLocal(h.point.clone());
        const qui = { vanoId: u.vanoId as string, punto: { x: loc.x * 100, z: -loc.z * 100 } };
        if (u.pavimento) return ripianoVuoto(h.distance) ?? { tipo: 'pavimento', punto3d: h.point.clone(), qui };
        const mid = mobileDi(h.object);
        if (mid) return { tipo: 'mobile', id: mid, qui };
        continue;
      }
      if (u.pavimento) return ripianoVuoto(h.distance) ?? { tipo: 'pavimento', punto3d: h.point.clone() };
      if (u.scatolaId) return { tipo: 'scatola', id: u.scatolaId };
      if (u.oggettoId) return { tipo: 'oggetto', id: u.oggettoId };
      if (u.vanoId && vano(u.vanoId)?.tipo === 'cassetto') return { tipo: 'vano', id: u.vanoId }; // frontale di un cassetto
      if (u.mobileId) return { tipo: 'mobile', id: u.mobileId };
      // un muro, una porta…: forse si puntava lo spazio di un ripiano davanti
      const r = ripianoVuoto(h.distance);
      if (r) return r;
    }
    return ripianoVuoto(Infinity);
  }

  // --- trascinamento ---
  type Meta = null | { vanoId: string; x: number; z: number } | { vanoId: string; sopraId: string; dx: number; dz: number };
  type DragS = {
    tipo: 'scatola' | 'oggetto'; id: string; w: number; h: number; d: number; ghost: THREE.Mesh; esclusi: Set<string>; celati: THREE.Object3D[]; meta: Meta;
    superfici: Superficie[]; tetti: THREE.Object3D[]; ostacoli: [THREE.Box3, string][]; ostacoliTerra: THREE.Box3[]; corrente: Superficie | null;
    vecchia: { vanoId: string; x: number; profondita: number } | { vanoId: string; sopraId: string } | null; sopra: Set<string>; pila: boolean;
    meta2: THREE.Vector3; quat: THREE.Quaternion; problema: string | null; ultimo: PointerEvent | null;
  };
  type DragM = { tipo: 'mobile'; id: string; nodo: THREE.Object3D; da: THREE.Vector3; offset: THREE.Vector3; w: number; h: number; x: number; y: number };
  type Drag = DragS | DragM;
  let drag: Drag | null = null;
  const pavimento = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  /** Ingombro (nel mondo) di una scatola o di un oggetto secondo le sue misure: etichette e maniglie non contano. */
  function boxDi(o: THREE.Object3D) {
    const d = o.userData.dim as { w: number; h: number; d: number };
    const v = new THREE.Vector3(d.w, d.h, d.d).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
    return new THREE.Box3().setFromCenterAndSize(o.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)));
  }
  /** Id della scatola o dell'oggetto a cui appartiene un nodo della scena. */
  const idPezzo = (o: THREE.Object3D): string | undefined => o.userData.scatolaId ?? o.userData.oggettoId;
  /** La scatola (o l'oggetto) e tutto ciò che le sta impilato sopra (non si può impilare su sé stessi). */
  function sopraDi(id: string): Set<string> {
    const out = new Set([id]);
    let cambiato = true;
    while (cambiato) {
      cambiato = false;
      for (const s of [...S.scatole, ...S.oggetti]) if (s.posizione?.sopraId && out.has(s.posizione.sopraId) && !out.has(s.id)) { out.add(s.id); cambiato = true; }
    }
    return out;
  }
  const quanteSopra = (id: string) => sopraDi(id).size - 1;

  /** Le scatole messe "in automatico" (senza posizione salvata) vengono fissate dove sono ora, così
   *  spostando o aggiungendo una scatola le vicine non si ridispongono da sole. */
  function fissaVicine() {
    if (!corrente) return;
    const fisse: Scatola[] = [], fissi: Oggetto[] = [];
    for (const sup of superfici()) {
      for (const b of layoutPezzi(sup.vanoId, sup.wcm, undefined, sup.dcm)) {
        const posizione = { x: Math.round(b.x), profondita: Math.round(b.z) };
        if (b.s && !b.s.posizione && !b.s.dentroScatolaId) fisse.push({ ...b.s, posizione });
        if (b.o && !b.o.posizione) fissi.push({ ...b.o, posizione });
      }
    }
    if (fisse.length || fissi.length) salvaPosizioni(fisse, fissi);
  }

  /** Prepara la "sagoma" per spostare una scatola (con la sua pila, se c'è) o un oggetto, trascinando o con taglia e incolla.
   *  `nascondi`: l'originale sparisce mentre si sposta; con taglia e incolla resta visibile (trasparente). */
  function preparaScatola(tipo: 'scatola' | 'oggetto', id: string, nascondi: boolean): DragS | null {
    if (!corrente) return null;
    const nodo = corrente.nodi.get(id);
    if (tipo === 'scatola' ? !scat(id) : !ogg(id)) return null;
    const pila = conPila && quanteSopra(id) > 0;
    const { w, h: h1, d } = misurePezzo(id);
    const h = pila ? altezzaTorre(id) : h1;
    // il "fantasma" si disegna sempre sopra a tutto: non sparisce mai dietro altri mobili
    const ghost = new THREE.Mesh(new THREE.BoxGeometry(m(w), m(h), m(d)), new THREE.MeshStandardMaterial({ color: '#e8951c', transparent: true, opacity: 0.6, emissive: new THREE.Color('#e8951c'), emissiveIntensity: 0.35, depthTest: false, depthWrite: false }));
    ghost.renderOrder = 20;
    if (nodo) {
      // il centro della sagoma: per una pila è a metà della torre
      ghost.position.copy(new THREE.Box3().setFromObject(nodo).getCenter(new THREE.Vector3())).add(new THREE.Vector3(0, m(h - h1) / 2, 0));
      ghost.quaternion.copy(nodo.getWorldQuaternion(new THREE.Quaternion()));
    }
    ghost.visible = nascondi; // con taglia e incolla compare solo quando si sceglie dove metterla
    scene.add(ghost);
    // con la pila si spostano tutte; altrimenti quelle sopra restano e cadono nel posto che si libera
    const esclusi = pila ? sopraDi(id) : new Set([id]);
    const sopra = !pila ? sopraDi(id) : new Set<string>();
    sopra.delete(id);
    const vecchia = posizioneAttuale(id);
    const celati: THREE.Object3D[] = [];
    if (nascondi) {
      corrente.radice.traverse((o) => { if (esclusi.has(o.userData.scatolaId) || esclusi.has(o.userData.oggettoId)) { o.visible = false; celati.push(o); } });
      for (const c of contorni) c.visible = false;
    }
    // bersagli calcolati una volta sola: piani dei ripiani e scatole su cui impilare
    const tetti: THREE.Object3D[] = [];
    corrente.radice.traverse((o) => { const pid = idPezzo(o); if (pid && o.userData.dim && !esclusi.has(pid)) tetti.push(o); });
    // ingombri delle altre scatole: la sagoma non può sovrapporsi a nessuna
    const ostacoli = tetti.map((t) => {
      const b = boxDi(t).expandByScalar(-0.004);
      if (sopra.has(idPezzo(t)!)) b.translate(new THREE.Vector3(0, -m(h1), 0)); // dove cadranno
      return [b, idPezzo(t)!] as [THREE.Box3, string];
    });
    // a terra non si può finire dentro un mobile o un elemento (le zone a terra invece sì: sono solo un'area)
    const ostacoliTerra: THREE.Box3[] = [];
    for (const [n, bb] of scatole3) {
      if (n.userData.nodoMobile && mob(n.userData.nodoMobile)?.tipo === 'zona') continue;
      if (esclusi.has(idPezzo(n) ?? '') || sopra.has(idPezzo(n) ?? '')) continue; // ciò che si sta spostando
      ostacoliTerra.push(bb.clone().expandByScalar(-0.01));
    }
    return { tipo, id, w, h, d, ghost, esclusi, meta: null, celati, superfici: superfici(), tetti, ostacoli, ostacoliTerra, corrente: null, vecchia, sopra, pila,
      meta2: ghost.position.clone(), quat: ghost.quaternion.clone(), problema: null, ultimo: null };
  }

  // --- taglia e incolla ---
  // (variabile normale, non reattiva: la scena si ricostruisce leggendola e non deve dipenderne)
  let incolla: DragS | null = null;
  /** dove va con "Metti qui" quando non è un punto di un piano: in un cassetto/pannello (elenco) o dentro una scatola */
  let incollaAlt: null | { vanoId: string } | { scatolaId: string } = null;
  let incollaStato = $state<{ pronta: boolean; problema: string | null; testo: string | null; dentro: { id: string; numero: number } | null }>({ pronta: false, problema: null, testo: null, dentro: null });
  const tagliata = $derived(nav.appunti ? (nav.appunti.tipo === 'scatola' ? (() => { const x = scat(nav.appunti!.id); return x ? `Scatola ${x.numero}${x.scritta ? ' · ' + x.scritta : ''}` : null; })() : ogg(nav.appunti.id)?.nome ?? null) : null);
  function taglia() {
    if (!sel || (sel.tipo !== 'scatola' && sel.tipo !== 'oggetto')) return;
    fissaVicine();
    nav.appunti = { tipo: sel.tipo, id: sel.id };
    muovendo = false; sel = null; evidenzia();
  }
  function annullaIncolla(tutto = true) {
    if (incolla) { scene.remove(incolla.ghost); incolla.ghost.geometry.dispose(); (incolla.ghost.material as THREE.Material).dispose(); }
    incolla = null; incollaAlt = null; incollaStato = { pronta: false, problema: null, testo: null, dentro: null };
    for (const c of contorni.filter((x) => x.userData.incolla)) { c.parent?.remove(c); }
    contorni = contorni.filter((x) => !x.userData.incolla);
    if (tutto) { nav.appunti = null; togliFantasmi(); }
    sporco = true;
  }
  function provaIncolla(e: PointerEvent) {
    const ap = nav.appunti;
    if (!ap) return;
    if (!incolla) incolla = preparaScatola(ap.tipo, ap.id, false);
    if (!incolla) { avvisa('Non c\'è più'); annullaIncolla(); return; }
    const hit = scegli(e);
    // dentro un cassetto o appeso a un pannello: nessun punto da scegliere, va nell'elenco
    const vElenco = hit?.tipo === 'vano' ? hit.id : hit?.tipo === 'mobile' && mob(hit.id)?.tipo === 'pannello' ? vaniDi(hit.id)[0]?.id : undefined;
    incollaAlt = null;
    if (vElenco) {
      incollaAlt = { vanoId: vElenco };
      incolla.ghost.visible = false;
      const v = vano(vElenco);
      incollaStato = { pronta: true, problema: null, testo: v?.tipo === 'cassetto' ? 'Nel cassetto' : 'Sul pannello', dentro: null };
      sporco = true;
      return;
    }
    calcolaTrascina(e, incolla, true);
    if (incolla.meta) { incolla.ghost.visible = true; incolla.ghost.position.copy(incolla.meta2); incolla.ghost.quaternion.copy(incolla.quat); }
    // toccando una scatola: si può anche mettere dentro invece che sopra
    const sotto = hit?.tipo === 'scatola' && hit.id !== ap.id && !sopraDi(ap.id).has(hit.id) && !(ap.tipo === 'scatola' && contieneScatolaQui(ap.id, hit.id)) ? scat(hit.id) : undefined;
    incollaStato = { pronta: !!incolla.meta, problema: incolla.problema, testo: incolla.meta && 'sopraId' in incolla.meta ? `Sopra ${nomePezzo(incolla.meta.sopraId)}` : null, dentro: sotto ? { id: sotto.id, numero: sotto.numero } : null };
    sporco = true;
  }
  /** `dentroId` sta dentro `id` (o è lei)? Una scatola non può finire dentro sé stessa. */
  function contieneScatolaQui(id: string, dentroId: string) {
    let x = scat(dentroId), g = 0;
    while (x && g++ < 30) { if (x.id === id) return true; x = scat(x.dentroScatolaId); }
    return false;
  }
  async function confermaIncolla(dentro = false) {
    const ap = nav.appunti;
    if (!ap) return;
    const alt = dentro && incollaStato.dentro ? { scatolaId: incollaStato.dentro.id } : incollaAlt;
    try {
      if (alt) {
        if (ap.tipo === 'scatola') {
          // le scatole che aveva sopra restano qui e cadono al suo posto
          await spostaScatola(ap.id, 'scatolaId' in alt ? { dentroScatolaId: alt.scatolaId } : { vanoId: alt.vanoId });
        } else await spostaOggetto(ap.id, 'scatolaId' in alt ? { scatolaId: alt.scatolaId } : { vanoId: alt.vanoId });
        annullaIncolla();
        avvisa('Spostato');
        return;
      }
      if (!incolla?.meta || incolla.problema) return;
      drag = incolla; incolla = null; incollaStato = { pronta: false, problema: null, testo: null, dentro: null };
      nav.appunti = null;
      await fineTrascina();
    } catch (err) { avvisa((err as Error).message); }
  }

  /** Dove sta ora una scatola (anche se è stata messa in automatico, senza posizione salvata). */
  function posizioneAttuale(id: string) {
    const x = scat(id) ?? ogg(id);
    if (!x?.vanoId || ('scatolaId' in x && x.scatolaId)) return null;
    if (x.posizione?.sopraId) return { vanoId: x.vanoId, sopraId: x.posizione.sopraId };
    const sup = superfici().find((q) => q.vanoId === x.vanoId);
    const b = sup ? layoutPezzi(x.vanoId, sup.wcm, undefined, sup.dcm).find((q) => q.id === id) : undefined;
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
  type Superficie = { mesh: THREE.Mesh; rif: THREE.Object3D; vanoId: string; wcm: number; dcm: number; altcm: number; terra: boolean };
  function superfici(): Superficie[] {
    const out: Superficie[] = [];
    corrente?.radice.traverse((o) => { const u = o.userData; if (u.superficie) out.push({ mesh: o as THREE.Mesh, rif: u.rif, vanoId: u.vanoId, wcm: u.wcm, dcm: u.dcm, altcm: u.altcm, terra: !!u.terra }); });
    return out;
  }
  const dimS = misurePezzo;
  /** Altezza (cm) di una scatola con tutte quelle impilate sopra. */
  function altezzaTorre(id: string, g = 0): number {
    const su = sopraA(id);
    return dimS(id).h + (su.length && g < 20 ? Math.max(...su.map((q) => altezzaTorre(q.id, g + 1))) : 0);
  }
  /** Quanto spazio serve in altezza per spostare `id`: con la pila conta tutta la torre. */
  function altezzaPila(id: string) { return conPila && quanteSopra(id) > 0 ? altezzaTorre(id) : dimS(id).h; }
  /** Spazio libero in altezza su un ripiano (cm). */
  const spazioVano = (vanoId: string, lista = superfici()) => lista.find((x) => x.vanoId === vanoId)?.altcm ?? Infinity;
  /** null se la scatola `id` (con la sua pila) può stare sopra `sottoId`, altrimenti il motivo. */
  function perchéNonImpilabile(id: string, sottoId: string, lista = superfici()): string | null {
    if (sottoId === id) return 'Non si può mettere sopra sé stessa';
    if (sopraDi(id).has(sottoId)) return 'Fa parte della sua pila';
    const og = ogg(sottoId);
    if (og && !og.sacco && ['sfera', 'ovale', 'cono'].includes(og.forma ?? '') && !og.rotX && !og.rotZ) return `Sopra ${nomePezzo(sottoId)} non sta niente: non è piatto`;
    const a = dimS(id), b = dimS(sottoId);
    const sta = (w: number, d: number) => w <= b.w + 10 && d <= b.d + 10; // al massimo 5 cm di sporgenza per lato
    if (!sta(a.w, a.d) && !sta(a.d, a.w)) return `È più grande di ${nomePezzo(sottoId)} (${a.w}×${a.d} su ${b.w}×${b.d} cm)`;
    const mesh = corrente?.nodi.get(sottoId);
    const vanoId = scat(sottoId)?.vanoId ?? og?.vanoId;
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

  /** Il dito parte sopra qualcosa che si può trascinare? (la scatola o l'oggetto scelti, o il mobile con "Muovi" attivo) */
  function trascinabile(e: PointerEvent): boolean {
    if (!corrente || !sel) return false;
    if (sel.tipo === 'scatola' || sel.tipo === 'oggetto') {
      // una scatola (o un oggetto) già scelta si trascina partendo col dito sopra di lei;
      // partendo da un'altra parte la scena gira: così non si sposta niente per sbaglio
      if (!spostamento) return false;
      const h = scegli(e);
      return !!h && h.tipo === sel.tipo && h.id === sel.id && !!corrente.nodi.get(sel.id);
    }
    return sel.tipo === 'mobile' && muovendo;
  }
  function iniziaTrascina(e: PointerEvent): boolean {
    if (!corrente || !sel) return false;
    if (sel.tipo === 'scatola' || sel.tipo === 'oggetto') {
      fissaVicine();
      const d = preparaScatola(sel.tipo, sel.id, true);
      if (!d) return false;
      drag = d;
    } else if (sel.tipo === 'mobile' && muovendo) {
      const nodo = corrente.nodi.get(sel.id);
      if (!nodo) return false;
      ray.setFromCamera(ndc(e), camera);
      const p = ray.ray.intersectPlane(pavimento, new THREE.Vector3());
      if (!p) return false;
      const f = impronta(mob(sel.id)!);
      drag = { tipo: sel.tipo, id: sel.id, nodo, da: nodo.position.clone(), offset: nodo.position.clone().sub(p).setY(0), w: f.w, h: f.h, x: nodo.position.x * 100, y: nodo.position.z * 100 };
    } else return false;
    trascinando = true;
    return true;
  }

  function muoviTrascina(e: PointerEvent) {
    if (!drag || !corrente) return;
    if (drag.tipo === 'scatola' || drag.tipo === 'oggetto') {
      // si elabora un solo movimento per fotogramma (nel ciclo di disegno): niente scatti
      drag.ultimo = e;
      return;
    }
    ray.setFromCamera(ndc(e), camera);
    const p = ray.ray.intersectPlane(pavimento, new THREE.Vector3());
    if (!p) return;
    const dim = dimMagazzino(mag(magazzinoId));
    const snap = (v: number) => Math.round(v / 5) * 5;
    const dm = drag as DragM;
    const x = Math.min(dim.l - dm.w / 2, Math.max(dm.w / 2, snap((p.x + dm.offset.x) * 100)));
    const y = Math.min(dim.p - dm.h / 2, Math.max(dm.h / 2, snap((p.z + dm.offset.z) * 100)));
    dm.x = x; dm.y = y;
    dm.nodo.position.x = m(x); dm.nodo.position.z = m(y);
    for (const c of contorni) (c as THREE.BoxHelper).update?.();
    sporco = true;
  }
  /** Dove va la scatola sotto il dito. Ogni ripiano è trattato come un "volume" (larghezza × spazio in altezza ×
   *  profondità): vince il primo volume attraversato dal raggio, cioè quello che si vede. A terra (pavimento e zone)
   *  conta il punto del pavimento indicato dal dito. Se il dito passa su un montante o tra due scaffali si resta sul
   *  ripiano attuale invece di saltare. */
  function calcolaTrascina(e: PointerEvent, dd: DragS | null = drag && 'ghost' in drag ? drag : null, tocco = false) {
    if (!dd) return;
    ray.setFromCamera(ndc(e), camera);
    const q = new THREE.Quaternion(), loc = new THREE.Ray();
    let scelto = pianoSotto(dd.superfici);
    if (!scelto && dd.corrente && !dd.corrente.terra) {
      // nel vuoto: si resta sul ripiano di prima, seguendo il dito di lato
      const s = dd.corrente;
      s.rif.getWorldQuaternion(q);
      loc.origin.copy(s.rif.worldToLocal(ray.ray.origin.clone()));
      loc.direction.copy(ray.ray.direction).applyQuaternion(q.invert());
      const t = Math.abs(loc.direction.z) > 1e-4 ? -loc.origin.z / loc.direction.z : 0;
      const pf = loc.origin.clone().addScaledVector(loc.direction, Math.max(0, t));
      scelto = { s, t: 0, x: pf.x * 100, z: 0 };
    }
    // impilare: si guarda dove il raggio incontra il PIANO DI SOPRA di ogni scatola. Se cade dentro la sua faccia
    // la sagoma va lì sopra, nel punto indicato (così scorre sopra la scatola). Il margine è piccolo: basta
    // spostare il dito oltre il bordo per scendere dalla pila.
    {
      let migliore: { sotto: THREE.Object3D; t: number; lx: number; lz: number; hs: number; w: number; d: number } | null = null;
      const pl = new THREE.Plane(), hit = new THREE.Vector3(), cen = new THREE.Vector3();
      for (const sotto of dd.tetti) {
        if (nascosti.has(sotto)) continue; // trasparente perché sta davanti: ci si guarda attraverso
        const g = misure(sotto);
        sotto.getWorldPosition(cen);
        pl.set(new THREE.Vector3(0, 1, 0), -(cen.y + g.height / 2));
        if (!ray.ray.intersectPlane(pl, hit)) continue;
        const t = hit.distanceTo(ray.ray.origin);
        if (t < 0.3) continue;
        const lp = sotto.worldToLocal(hit.clone());
        const sopraQui = !!(dd.meta && 'sopraId' in dd.meta && dd.meta.sopraId === idPezzo(sotto));
        const marg = sopraQui ? 0.03 : 0;
        if (Math.abs(lp.x) > g.width / 2 + marg || Math.abs(lp.z) > g.depth / 2 + marg) continue;
        if (!migliore || t < migliore.t) migliore = { sotto, t, lx: lp.x, lz: lp.z, hs: g.height, w: g.width, d: g.depth };
      }
      // con un tocco (senza trascinare) basta toccare la scatola, anche sul davanti
      if (!migliore && tocco) {
        const h = ray.intersectObjects(dd.tetti.filter((t) => !nascosti.has(t)), true)[0];
        let sotto: THREE.Object3D | null = h?.object ?? null;
        while (sotto && !dd.tetti.includes(sotto)) sotto = sotto.parent;
        if (h && sotto) { const g = misure(sotto); migliore = { sotto, t: h.distance, lx: 0, lz: 0, hs: g.height, w: g.width, d: g.depth }; }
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
        const sid = idPezzo(sotto)!;
        dd.meta = { vanoId: sotto.userData.vanoId, sopraId: sid, dx, dz };
        dd.problema = perchéNonImpilabile(dd.id, sid, dd.superfici);
        if (!dd.problema) {
          const urto = urtoPila(dd, pos, sid);
          if (urto) dd.problema = `Toccherebbe ${nomePezzo(urto)}`;
        }
        colora(dd, dd.problema ? '#c23a2b' : '#2f8a4c');
        sporco = true;
        return;
      }
    }
    if (!scelto) return;
    const s = scelto.s;
    dd.corrente = s;
    // sui ripiani il centro della scatola resta sul piano (può sporgere un po'); a terra resta tutta dentro la stanza
    const xmin = s.terra ? 0 : -dd.w / 2, xmax = s.terra ? s.wcm - dd.w : s.wcm - dd.w / 2;
    let x = Math.round(Math.max(xmin, Math.min(xmax, scelto.x - dd.w / 2)));
    let z = Math.round(Math.max(0, Math.min(Math.max(0, s.dcm - dd.d), scelto.z - dd.d / 2)));
    // mai sovrapposta a un'altra scatola (o, a terra, a un mobile): si cerca il posto libero più vicino al dito
    const libero = postoLibero(dd, s, x, z);
    if (libero) { x = libero.x; z = libero.z; }
    const dove = s.rif.localToWorld(new THREE.Vector3(m(x + dd.w / 2), m(dd.h) / 2 + 0.003, -m(z + Math.min(dd.d, s.dcm) / 2)));
    // mai in un punto che non si vede (fuori dallo schermo o alle spalle): si resta dov'era
    if (!visibile(dove)) return;
    dd.meta2.copy(dove);
    dd.quat.copy(s.rif.getWorldQuaternion(new THREE.Quaternion()));
    dd.meta = { vanoId: s.vanoId, x, z };
    dd.problema = !libero ? (s.terra ? 'Qui non c\'è spazio libero a terra' : 'Qui non c\'è spazio libero: sposta prima le altre scatole') : perchéNonSulRipiano(dd.id, s.vanoId, dd.superfici);
    colora(dd, dd.problema ? '#c23a2b' : '#e8951c');
    sporco = true;
  }
  /** Il piano "puntato" dal raggio attuale (`ray`): ogni ripiano è un volume (larghezza × spazio in altezza × profondità)
   *  e vince il primo attraversato; a terra conta il punto del pavimento. */
  function pianoSotto(lista: Superficie[], senzaTerra = false): { s: Superficie; t: number; x: number; z: number } | null {
    const q = new THREE.Quaternion(), loc = new THREE.Ray(), vol = new THREE.Box3(), entra = new THREE.Vector3();
    const prova = (s: Superficie) => {
      if (senzaTerra && s.terra) return null;
      s.rif.getWorldQuaternion(q);
      loc.origin.copy(s.rif.worldToLocal(ray.ray.origin.clone()));
      loc.direction.copy(ray.ray.direction).applyQuaternion(q.invert());
      if (s.terra) {
        if (loc.direction.y > -1e-4) return null;
        const tf = -loc.origin.y / loc.direction.y;
        if (tf < 0.3) return null;
        const pf = loc.origin.clone().addScaledVector(loc.direction, tf);
        if (pf.x < 0 || pf.x > s.wcm / 100 || pf.z > 0 || -pf.z > s.dcm / 100) return null;
        return { s, t: tf, x: pf.x * 100, z: -pf.z * 100 };
      }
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
    for (const s of lista) { const r = prova(s); if (r && (!scelto || r.t < scelto.t)) scelto = r; }
    return scelto;
  }
  /** Ingombro della sagoma in (x, z) cm sul ripiano `s` (in coordinate del mondo). */
  function ingombro(dd: { w: number; h: number; d: number }, s: Superficie, x: number, z: number) {
    const a = s.rif.localToWorld(new THREE.Vector3(m(x), 0.006, -m(z)));
    const b = s.rif.localToWorld(new THREE.Vector3(m(x + dd.w), m(dd.h), -m(z + Math.min(dd.d, s.dcm))));
    return new THREE.Box3().setFromPoints([a, b]);
  }
  function urta(dd: DragS, b: THREE.Box3, salvo?: string, terra = false) {
    for (const [o, id] of dd.ostacoli) if (id !== salvo && o.intersectsBox(b)) return id;
    if (terra) for (const o of dd.ostacoliTerra) if (o.intersectsBox(b)) return 'mobile';
    return null;
  }
  /** Misure vere (m) di una scatola nella scena: le geometrie arrotondate non le riportano. */
  function misure(mesh: THREE.Object3D) {
    const d = mesh.userData.dim as { w: number; h: number; d: number } | undefined;
    if (d) return { width: d.w, height: d.h, depth: d.d };
    return ((mesh as THREE.Mesh).geometry as THREE.BoxGeometry).parameters;
  }
  /** Il punto si vede sullo schermo (davanti alla telecamera, dentro l'inquadratura)? */
  function visibile(p: THREE.Vector3) {
    const v = p.clone().project(camera);
    return v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02;
  }
  /** Una pila (sagoma con centro `c` sopra `sottoId`) non deve toccare le scatole vicine. */
  function urtoPila(dd: DragS, c: THREE.Vector3, sottoId: string) {
    const dim = new THREE.Vector3(m(dd.w), m(dd.h), m(dd.d)).applyQuaternion(dd.quat);
    const b = new THREE.Box3().setFromCenterAndSize(c, new THREE.Vector3(Math.abs(dim.x), Math.abs(dim.y), Math.abs(dim.z)).addScalar(-0.008));
    return urta(dd, b, sottoId);
  }
  /** Posto libero più vicino a (x, z) sullo stesso piano; null se non ce n'è vicino. */
  function postoLibero(dd: DragS, s: Superficie, x: number, z: number) {
    if (!urta(dd, ingombro(dd, s, x, z), undefined, s.terra)) return { x, z };
    const xmin = s.terra ? 0 : Math.round(-dd.w / 2), xmax = Math.round(s.terra ? s.wcm - dd.w : s.wcm - dd.w / 2), zmax = Math.max(0, Math.round(s.dcm - dd.d));
    const prove: [number, number, number][] = [];
    for (let cx = Math.max(xmin, x - 80); cx <= Math.min(xmax, x + 80); cx++) {
      for (let cz = Math.max(0, z - 40 - ((z - 40) % 5 + 5) % 5); cz <= Math.min(zmax, z + 40); cz += 5) {
        // si preferisce restare dentro il ripiano (senza sporgere) e alla stessa profondità
        const sporge = Math.max(0, -cx, cx + dd.w - s.wcm);
        const costo = Math.abs(cx - x) + 2 * Math.abs(cz - z) + 3 * sporge;
        if (costo <= 80) prove.push([costo, cx, cz]);
      }
    }
    prove.sort((a, b) => a[0] - b[0]);
    for (const [, cx, cz] of prove) if (!urta(dd, ingombro(dd, s, cx, cz), undefined, s.terra)) return { x: cx, z: cz };
    return null;
  }

  function colora(dd: { ghost: THREE.Mesh }, c: string) {
    const mat = dd.ghost.material as THREE.MeshStandardMaterial;
    mat.color.set(c); mat.emissive.set(c);
  }

  /** Sposta un mobile con il centro in un punto del pavimento. */
  async function mettiSulPavimento(id: string, p: THREE.Vector3) {
    const dim = dimMagazzino(mag(magazzinoId));
    const f = impronta(mob(id)!);
    const snap = (v: number) => Math.round(v / 5) * 5;
    const x = Math.min(dim.l - f.w / 2, Math.max(f.w / 2, snap(p.x * 100)));
    const y = Math.min(dim.p - f.h / 2, Math.max(f.h / 2, snap(p.z * 100)));
    const mm = mob(id); if (mm) await salvaMobile({ ...mm, x, y });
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
          const pos = 'sopraId' in dd.meta ? { sopraId: dd.meta.sopraId, dx: dd.meta.dx, dz: dd.meta.dz } : { x: dd.meta.x, profondita: dd.meta.z };
          if (dd.pila || !dd.sopra.size) await posizionaPezzo(dd.id, dd.meta.vanoId, pos); // la pila si sposta tutta insieme
          else {
            // ciò che stava sopra cade (con una breve animazione) nel posto lasciato libero
            for (const id of dd.sopra) { const n = corrente?.nodi.get(id); if (n) cadute.set(id, n.getWorldPosition(new THREE.Vector3())); }
            await spostaSoloScatola(dd.id, dd.meta.vanoId, pos, dd.vecchia);
          }
        } else { for (const o of dd.celati) o.visible = true; for (const c of contorni) c.visible = true; sporco = true; }
      } else if (!annulla) {
        const dm = dd as DragM;
        const mm = mob(dm.id); if (mm) await salvaMobile({ ...mm, x: dm.x, y: dm.y });
      } else { (dd as DragM).nodo.position.copy((dd as DragM).da); for (const c of contorni) (c as THREE.BoxHelper).update?.(); sporco = true; }
    } catch (err) { avvisa((err as Error).message); ricostruisci(); }
  }

  /** Toccando la struttura di un mobile (un montante, il bordo di un ripiano): il piano più vicino al punto toccato. */
  function quiSuMobile(e: PointerEvent, mobileId: string): Qui | undefined {
    ray.setFromCamera(ndc(e), camera);
    const q = new THREE.Quaternion(), loc = new THREE.Ray();
    let best: { t: number; qui: Qui } | undefined;
    for (const s of superfici()) {
      if (mobileDi(s.rif) !== mobileId) continue;
      s.rif.getWorldQuaternion(q);
      loc.origin.copy(s.rif.worldToLocal(ray.ray.origin.clone()));
      loc.direction.copy(ray.ray.direction).applyQuaternion(q.invert());
      if (Math.abs(loc.direction.y) < 1e-4) continue;
      const t = -loc.origin.y / loc.direction.y;
      if (t < 0) continue;
      const pf = loc.origin.clone().addScaledVector(loc.direction, t);
      // un po' di tolleranza: il bordo davanti del ripiano o poco oltre i lati
      if (pf.x < -0.1 || pf.x > s.wcm / 100 + 0.1 || pf.z > 0.12 || -pf.z > s.dcm / 100 + 0.05) continue;
      const qui = { vanoId: s.vanoId, punto: { x: Math.max(0, Math.min(s.wcm, pf.x * 100)), z: Math.max(0, Math.min(s.dcm, -pf.z * 100)) } };
      if (!best || t < best.t) best = { t, qui };
    }
    return best?.qui;
  }
  /** Con "+ Scatola" / "+ Oggetto": il tocco sceglie dove (un piano, un cassetto, una scatola). */
  function aggiungiDove(hit: Colpo | null, e: PointerEvent) {
    const scatola = modo === 'nuovaScatola';
    modo = 'naviga';
    const qui = hit && (hit.tipo === 'mobile' || hit.tipo === 'pavimento') ? hit.qui ?? (hit.tipo === 'mobile' ? quiSuMobile(e, hit.id) : undefined) : undefined;
    if (qui) {
      fissaVicine();
      const w = scatola ? DIM_SCATOLA.l : 10;
      const posizione = { x: Math.max(0, Math.round(qui.punto.x - w / 2)), profondita: Math.max(0, Math.round(qui.punto.z - w / 2)) };
      apri({ k: scatola ? 'scatola' : 'oggetto', vanoId: qui.vanoId, posizione, daMondo: true });
      return;
    }
    if (hit?.tipo === 'vano') { apri({ k: scatola ? 'scatola' : 'oggetto', vanoId: hit.id, daMondo: true }); return; }
    if (hit?.tipo === 'mobile' && mob(hit.id)?.tipo === 'pannello') { apri({ k: scatola ? 'scatola' : 'oggetto', vanoId: vaniDi(hit.id)[0]?.id, daMondo: true }); return; }
    if (hit?.tipo === 'scatola') {
      const sotto = scat(hit.id)!;
      if (!scatola) { apri({ k: 'oggetto', scatolaId: sotto.id, daMondo: true }); return; }
      fissaVicine();
      apri({ k: 'scatola', vanoId: sotto.vanoId, posizione: { sopraId: sotto.id }, daMondo: true });
      return;
    }
    modo = scatola ? 'nuovaScatola' : 'nuovoOggetto';
    avvisa('Tocca un ripiano, il pavimento, un cassetto o una scatola');
  }

  function tocca(e: PointerEvent) {
    // con una scatola tagliata, il tocco sceglie dove incollarla (la vista resta libera di girare)
    if (nav.appunti && modo === 'naviga' && !muovendo) { provaIncolla(e); return; }
    const hit = scegli(e);
    trovato = null;
    menuPiu = false;
    if (modo === 'nuovaScatola' || modo === 'nuovoOggetto') { aggiungiDove(hit, e); return; }
    if (muovendo && sel?.tipo === 'mobile') {
      // in modalità "Muovi" un tocco sul pavimento indica dove metterlo
      if (hit?.tipo === 'pavimento') mettiSulPavimento(sel.id, hit.punto3d);
      else avvisa('Tocca il pavimento, oppure trascina');
      return;
    }
    const prima = sel;
    if (hit?.tipo === 'pavimento') {
      // tocco sul pavimento vuoto: ci si sposta (e si toglie la selezione)
      vaiAlPunto(hit.punto3d);
      sel = null;
    } else if (hit?.tipo === 'mobile') {
      sel = { tipo: 'mobile', id: hit.id, qui: hit.qui };
      // toccando un mobile la telecamera va davanti a lui, per vederlo bene (solo la prima volta che lo si sceglie)
      if (prima?.tipo !== 'mobile' || prima.id !== hit.id) inquadra(hit.id);
    }
    else sel = hit ? { tipo: hit.tipo, id: hit.id } : null;
    // aprire/chiudere un cassetto richiede di ricostruire la scena
    const cassetto = (s: Sel | null) => s?.tipo === 'vano';
    if (cassetto(prima) || cassetto(sel)) ricostruisci(); else evidenzia();
  }

  // ---------------------------------------------------------------------------
  onMount(() => {
    try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
    catch { errore = 'Questo dispositivo non riesce a mostrare il 3D.'; return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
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
    controls.addEventListener('change', () => (girato = true));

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
    // il trascinamento parte solo quando il dito si muove davvero (un semplice tocco resta un tocco)
    let inAttesa: PointerEvent | null = null;
    const down = (e: PointerEvent) => {
      if (e.target !== tela) return;
      dita.add(e.pointerId);
      // le dita arrivano sempre anche alla telecamera: così con due dita si zooma e ci si sposta
      // anche mentre si sta muovendo qualcosa (con un dito solo, invece, la scena non gira)
      if (dita.size > 1) { multi = true; inAttesa = null; if (drag) fineTrascina(true); controls.enableRotate = true; return; }
      inizio = { x: e.clientX, y: e.clientY, t: performance.now() };
      mosso = false; multi = false; inAttesa = null;
      if (trascinabile(e)) { controls.enableRotate = false; inAttesa = e; }
    };
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) > 7) mosso = true;
      if (inAttesa && mosso) { const ev = inAttesa; inAttesa = null; iniziaTrascina(ev); }
      if (drag && mosso) muoviTrascina(e);
    };
    const up = (e: PointerEvent) => {
      if (!dita.has(e.pointerId)) return;
      dita.delete(e.pointerId);
      controls.enableRotate = true;
      if (drag) { fineTrascina(); return; }
      const eraInAttesa = !!inAttesa; inAttesa = null;
      if (!multi && !mosso && dita.size === 0 && (eraInAttesa || performance.now() - inizio.t < 700)) tocca(e);
    };
    const cancel = (e: PointerEvent) => { dita.delete(e.pointerId); inAttesa = null; if (drag) fineTrascina(true); controls.enableRotate = true; };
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
        girato = true;
      }
      if (controls.update()) girato = true;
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
      if ((!sporco && !girato) || !corrente) return;
      // le ombre non dipendono da dove si guarda: si rifanno solo quando cambia qualcosa nella scena
      renderer!.shadowMap.needsUpdate = sporco;
      sporco = girato = false;
      // il punto guardato resta nel magazzino, a un'altezza sensata; la telecamera mai sotto il pavimento
      const tg = controls.target;
      tg.x = Math.min(corrente.W, Math.max(0, tg.x));
      tg.z = Math.min(corrente.P, Math.max(0, tg.z));
      tg.y = Math.min(corrente.H - 0.2, Math.max(0.2, tg.y));
      if (camera.position.y < 0.35) camera.position.y = 0.35;
      // un muro diventa trasparente quando la telecamera sta dalla sua parte esterna (fuori dalla stanza, a qualunque
      // altezza): così dall'esterno si vede sempre dentro. Da dentro i muri restano pieni (sono lo sfondo).
      const cp = camera.position;
      for (const w of corrente.muri) {
        const fuori = w.normale.dot(_v.subVectors(cp, w.mesh.position)) < 0.1;
        for (const mt of w.materiali) {
          const mm = mt as THREE.MeshStandardMaterial;
          const op = (mm.userData.op as number) ?? 1;
          mm.opacity = fuori ? op * 0.1 : op; mm.depthWrite = !fuori && op >= 1;
          // pieni = opachi: così il vetro delle finestre si disegna sempre dopo il muro (prima l'ordine cambiava ruotando e sfarfallava)
          const tr = fuori || op < 1;
          // cambiare "transparent" richiede di ricompilare il materiale: senza, three.js continua a disegnarlo
          // pieno (il muro risultava trasparente "nei dati" ma restava solido a schermo)
          if (mm.transparent !== tr) { mm.transparent = tr; mm.needsUpdate = true; }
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
      sovrapposte: () => { const l: [THREE.Box3, string][] = []; corrente?.radice.traverse((o) => { if (idPezzo(o) && o.userData.dim && o.visible) l.push([boxDi(o).expandByScalar(-0.005), idPezzo(o)!]); }); const out: string[] = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i][0].intersectsBox(l[j][0])) out.push((scat(l[i][1])?.numero ?? ogg(l[i][1])?.nome ?? '?') + '/' + (scat(l[j][1])?.numero ?? ogg(l[j][1])?.nome ?? '?')); return out; },
      impilabile: (id: string, sotto: string) => perchéNonImpilabile(id, sotto),
      impilabileSopra: (id: string) => { const x = scat(id); if (!x?.vanoId || !corrente?.nodi.get(id)) return null; const su = x.posizione?.sopraId; if (su) { const p = perchéNonImpilabile(su, su); void p; const mesh = corrente.nodi.get(id)!; return (mesh.userData.cima as number) * 100 > spazioVano(x.vanoId) + 0.5 ? 'pila troppo alta' : null; } return perchéNonSulRipiano(id, x.vanoId); },
      fantasma: () => (drag && 'ghost' in drag ? { x: drag.ghost.position.x, y: drag.ghost.position.y, z: drag.ghost.position.z, meta: drag.meta, problema: drag.problema } : null),
      pos: (id: string) => { const n = corrente?.nodi.get(id); if (!n) return null; const c = new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3()); return { x: c.x, y: c.y, z: c.z }; },
      seleziona: (id: string) => seleziona(id),
      muriVisibili: (v: boolean) => { corrente?.muri.forEach((w) => { if (!v && w.materiali.some((x) => (x as THREE.MeshStandardMaterial).opacity < ((x.userData.op as number) ?? 1) * 0.5)) w.mesh.visible = false; if (v) w.mesh.visible = true; }); sporco = true; },
      colpiCentro: () => { ray.setFromCamera(new THREE.Vector2(0, -0.2), camera); return ray.intersectObject(scene, true).slice(0, 6).map((h) => { const mt = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial; return { d: +h.distance.toFixed(2), tipo: h.object.type, op: Array.isArray(mt) ? 'arr' : mt?.opacity, tr: Array.isArray(mt) ? '' : mt?.transparent, col: Array.isArray(mt) ? '' : mt?.color?.getHexString(), u: Object.keys(h.object.userData).join(','), par: h.object.parent?.type, vis: h.object.visible }; }); },
      muriTrasparenti: () => corrente?.muri.filter((w) => w.materiali.some((x) => (x as THREE.MeshStandardMaterial).opacity < ((x.userData.op as number) ?? 1) * 0.5)).map((w) => w.normale.toArray().map(Math.round).join(',')) ?? [],
      velati: () => [...nascosti.keys()].map((n) => n.userData.nodoMobile ?? n.userData.oggettoId ?? n.userData.scatolaId ?? '?'),
      pezzi: (vanoId: string) => { const sup = superfici().find((q) => q.vanoId === vanoId); return sup ? layoutPezzi(vanoId, sup.wcm, undefined, sup.dcm).map((b) => ({ id: b.s ? 'S' + b.s.numero : b.o?.nome, x: b.x, z: b.z, y: b.y, w: b.w, d: b.d, h: b.h, pos: (b.s ?? b.o)?.posizione })) : null; },
      scat: (id: string) => { const x = scat(id); return x && JSON.parse(JSON.stringify(x)); },
      ogg: (id: string) => { const x = ogg(id); return x && JSON.parse(JSON.stringify(x)); },
      posa: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { animazione = null; camera.position.set(x, y, z); controls.target.set(tx, ty, tz); controls.update(); sporco = true; },
      sel: () => sel && { ...sel },
      conPila: (v: boolean) => (conPila = v),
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
  let trovato = $state<string | null>(null); // ciò che si cercava, se sta dentro qualcosa: evidenziato nella barra
  function seleziona(id: string) {
    trovato = null;
    const o = ogg(id);
    // ciò che sta dentro una scatola: si inquadra la scatola più esterna (e nella barra si evidenzia ciò che si cercava)
    let s = o ? scat(o.scatolaId) : scat(id);
    if (o?.scatolaId || scat(id)?.dentroScatolaId) trovato = id;
    for (let g = 0; s?.dentroScatolaId && scat(s.dentroScatolaId) && g < 20; g++) s = scat(s.dentroScatolaId);
    const prima = sel;
    // nei cassetti e sui pannelli le cose non sono disegnate: si apre il cassetto (o si sceglie il pannello) con l'elenco
    const v = vano(s ? s.vanoId : o?.vanoId);
    if ((s || o) && v?.tipo === 'cassetto') { trovato = id; sel = { tipo: 'vano', id: v.id }; ricostruisci(); inquadra(v.mobileId); return; }
    if ((s || o) && v?.tipo === 'pannello') { trovato = id; sel = { tipo: 'mobile', id: v.mobileId }; evidenzia(); inquadra(v.mobileId); return; }
    if (s) sel = { tipo: 'scatola', id: s.id };
    else if (o) sel = { tipo: 'oggetto', id };
    else if (mob(id)) sel = { tipo: 'mobile', id };
    else return;
    if (prima?.tipo === 'vano') ricostruisci(); else evidenzia();
    inquadra(sel.id);
  }

  // dati cambiati → scena nuova (la telecamera resta dov'è)
  $effect(() => {
    S.rev;
    if (renderer && !drag) ricostruisci();
  });
  // elemento appena creato da qui (o scelto nella pianta): selezionalo
  $effect(() => {
    const x = nav.selezione3d;
    if (x && renderer) { nav.selezione3d = null; setTimeout(() => seleziona(x.id), 60); }
  });
  $effect(() => { if (sel?.tipo !== 'mobile') muovendo = false; });
  // se la selezione sparisce (eliminata), deselezionala
  $effect(() => {
    S.rev;
    if (!sel) return;
    const c = sel;
    const esiste = c.tipo === 'scatola' ? scat(c.id) : c.tipo === 'oggetto' ? ogg(c.id) : c.tipo === 'mobile' ? mob(c.id) : vano(c.id);
    if (!esiste) sel = null;
  });

  // ---------------------------------------------------------------------------
  // dati per la barra in basso
  // ---------------------------------------------------------------------------
  const qta = (o: { quantita?: number }) => (o.quantita ? ` ×${o.quantita}` : '');
  /** Cosa c'è in un cassetto o su un pannello: le scatole (con dentro cosa) e gli oggetti. */
  type Riga = { t: string; q?: string; on?: boolean };
  function elencoVano(vanoId: string): Riga[] {
    return [
      ...scatoleIn(vanoId).map((s) => {
        const den = oggettiIn({ scatolaId: s.id });
        return { t: `Scatola ${s.numero}${s.scritta ? ' · ' + s.scritta : ''}`, q: den.length ? `${den.length} cose` : 'vuota',
          on: !!trovato && (trovato === s.id || den.some((o) => o.id === trovato)) };
      }),
      ...oggettiIn({ vanoId }).map((o) => ({ t: o.nome, q: qta(o).trim(), on: o.id === trovato })),
    ];
  }
  const info = $derived.by(() => {
    S.rev;
    const c = sel;
    if (!c) return null;
    if (c.tipo === 'scatola') {
      const s = scat(c.id); if (!s) return null;
      const og = oggettiIn({ scatolaId: s.id }), den = scatoleDentro(s.id);
      const n = og.length + den.length;
      const pila = quanteSopra(s.id);
      const v = vano(s.vanoId), mm = mob(v?.mobileId);
      const dove = mm ? (mm.tipo === 'pavimento' ? 'A terra' : nomeMobile(mm)) : '';
      return {
        titolo: s.scritta || `Scatola ${s.numero}`, numero: s.numero as number | undefined, fotoId: undefined as string | undefined,
        sotto: [dove, n ? `${n} ${n === 1 ? 'cosa' : 'cose'}` : 'vuota'].filter(Boolean).join(' · '), pila,
        elenco: [...[...og].sort((x, y) => +(y.id === trovato) - +(x.id === trovato)).map((o) => ({ t: o.nome, q: qta(o).trim(), on: o.id === trovato }) as Riga),
          ...den.map((d) => ({ t: `Scatola ${d.numero}${d.scritta ? ' · ' + d.scritta : ''}`, q: `${oggettiIn({ scatolaId: d.id }).length} cose`,
            on: d.id === trovato || oggettiIn({ scatolaId: d.id }).some((o) => o.id === trovato) }))],
        aiuto: spostamento ? 'Trascinala col dito per spostarla' : 'Per spostarla col dito accendi ✥ a destra',
      };
    }
    if (c.tipo === 'oggetto') {
      const o = ogg(c.id); if (!o) return null;
      const sc = scat(o.scatolaId), v = vano(sc ? sc.vanoId : o.vanoId), mm = mob(v?.mobileId);
      const dove = sc ? `Nella scatola ${sc.numero}` : mm ? (mm.tipo === 'pavimento' ? ((o.quota ?? 0) > 0 ? 'Appeso al muro' : 'A terra') : nomeMobile(mm)) : '';
      return { titolo: o.nome + qta(o), numero: undefined, fotoId: o.fotoId, sotto: [dove, o.note?.split('\n')[0]].filter(Boolean).join(' · '), pila: quanteSopra(o.id), elenco: [] as Riga[],
        aiuto: spostamento ? 'Trascinalo col dito: anche sopra una scatola o un altro oggetto' : 'Per spostarlo col dito accendi ✥ a destra' };
    }
    if (c.tipo === 'vano') {
      const v = vano(c.id); if (!v) return null;
      const mm = mob(v.mobileId);
      const el = elencoVano(v.id);
      return { titolo: 'Cassetto', numero: undefined, fotoId: undefined, sotto: (mm ? nomeMobile(mm) + ' · ' : '') + (el.length ? `${el.length} ${el.length === 1 ? 'cosa' : 'cose'}` : 'vuoto'), pila: 0, elenco: el, aiuto: '' };
    }
    if (c.tipo === 'mobile') {
      const mm = mob(c.id); if (!mm) return null;
      if (mm.tipo === 'pannello') {
        const el = vaniDi(mm.id)[0] ? elencoVano(vaniDi(mm.id)[0].id) : [];
        return { titolo: nomeMobile(mm), numero: undefined, fotoId: undefined, sotto: el.length ? `${el.length} ${el.length === 1 ? 'cosa appesa' : 'cose appese'}` : 'Niente appeso', pila: 0, elenco: el, aiuto: '' };
      }
      const d = dimMobile(mm);
      return { titolo: nomeMobile(mm), numero: undefined, fotoId: undefined, sotto: `${d.l}×${d.p}×${d.h} cm`, pila: 0, elenco: [] as Riga[], aiuto: c.qui ? 'Puoi aggiungere qualcosa dove hai toccato' : '' };
    }
    return null;
  });

  const piu90 = (r?: number) => (((r ?? 0) + 90) % 360) as 0 | 90 | 180 | 270;
  /** Gira (sull'asse verticale) o corica (in piedi → in avanti → sul fianco → in piedi) l'oggetto o l'elemento scelto. */
  async function ruota(come: 'gira' | 'corica') {
    if (!sel) return;
    const corica = <T extends { rotX?: number; rotZ?: number }>(x: T) => {
      const n = ((x.rotX ? 1 : x.rotZ ? 2 : 0) + 1) % 3;
      return { ...x, rotX: n === 1 ? 90 : undefined, rotZ: n === 2 ? 90 : undefined };
    };
    try {
      if (sel.tipo === 'mobile') { const mm = mob(sel.id); if (mm) await salvaMobile({ ...mm, rotazione: piu90(mm.rotazione) }); }
      if (sel.tipo === 'oggetto') {
        const o = ogg(sel.id); if (!o) return;
        await salvaOggetto(come === 'gira' ? { ...o, rotazione: piu90(o.rotazione) || undefined } : (corica(o) as typeof o));
      }
    } catch (err) { avvisa((err as Error).message); }
  }
  /** "Aggiungi qui" dal punto toccato su un piano. */
  function aggiungiQui(scatola: boolean) {
    if (sel?.tipo !== 'mobile' || !sel.qui) return;
    fissaVicine();
    const w = scatola ? DIM_SCATOLA.l : 10;
    const posizione = { x: Math.max(0, Math.round(sel.qui.punto.x - w / 2)), profondita: Math.max(0, Math.round(sel.qui.punto.z - w / 2)) };
    apri({ k: scatola ? 'scatola' : 'oggetto', vanoId: sel.qui.vanoId, posizione, daMondo: true });
  }
  /** Azioni del menu ⋯ */
  function accendiSpostamento() { menuAltro = false; if (!spostamento) { spostamento = true; avvisa('Spostamento acceso: trascina col dito'); } }
  async function cambiaRicerca() {
    if (sel?.tipo !== 'oggetto') return;
    const o = ogg(sel.id); if (!o) return;
    const nuovo = !inRicerca(o);
    await salvaOggetto({ ...o, cercabile: nuovo === cercabilePredefinito(o.modello) ? undefined : nuovo });
    avvisa(nuovo ? 'Ora compare nella ricerca' : 'Non compare più nella ricerca');
  }
  async function eliminaSel() {
    if (sel?.tipo !== 'oggetto') return;
    const o = ogg(sel.id); if (!o) return;
    menuAltro = false;
    if (!(await chiedi(`Eliminare "${o.nome}"?`, 'Elimina'))) return;
    try { await eliminaOggetto(o.id); sel = null; avvisa('Oggetto eliminato'); } catch (err) { avvisa((err as Error).message); }
  }
  $effect(() => { if (!sel) menuAltro = false; });
  function chiudiSel() {
    const era = sel; sel = null;
    if (era?.tipo === 'vano') ricostruisci(); else evidenzia();
  }
  const vanoPannello = $derived(sel?.tipo === 'mobile' && mob(sel.id)?.tipo === 'pannello' ? vaniDi(sel.id)[0]?.id : undefined);

  // ricerca dentro il mondo
  const risultati = $derived((S.rev, q.trim() ? cerca(q).filter((r) => r.tipo !== 'magazzino').slice(0, 6) : []));
  function vaiA(id: string) {
    q = ''; cercaAperta = false;
    const magId = magazzinoDi(id);
    if (magId && magId !== magazzinoId) { vai({ k: 'magazzino', id: magId, focus: id }); return; }
    seleziona(id);
  }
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
      <input type="search" placeholder="Cerca in questo magazzino…" bind:value={q} aria-label="Cerca nel magazzino" use:focalizza onblur={() => { if (!q) setTimeout(() => (cercaAperta = false), 150); }} />
      <button class="x" onclick={() => { q = ''; cercaAperta = false; }} aria-label="Chiudi la ricerca"><Icona n="x" s={18} /></button>
    </div>
    {#if risultati.length}
      <div class="risultati">
        {#each risultati as r (r.chiave)}
          <button onclick={() => vaiA(r.id)}><b>{r.titolo}</b><span>{r.dove}</span></button>
        {/each}
      </div>
    {:else if q.trim()}
      <div class="risultati"><div class="niente">Niente trovato</div></div>
    {/if}
  </div>
  {/if}

  <!-- comandi a destra, piccoli -->
  <div class="lato">
    <button onclick={() => (cercaAperta = !cercaAperta)} aria-label="Cerca in questo magazzino" title="Cerca" class:attivo={cercaAperta}><Icona n="cerca" s={20} /></button>
    <button onclick={() => inquadraTutto()} aria-label="Vedi tutto" title="Vedi tutto (ogni tocco cambia lato)"><Icona n="magazzino" s={20} /></button>
    {#if sel}<button onclick={() => sel && inquadra(sel.tipo === 'vano' ? (vano(sel.id)?.mobileId ?? '') : sel.id)} aria-label="Avvicinati" title="Avvicinati"><Icona n="mirino" s={20} /></button>{/if}
    <!-- interruttore dello spostamento col dito: acceso = arancione -->
    <button class="interr" class:attivo={spostamento} onclick={() => { spostamento = !spostamento; avvisa(spostamento ? 'Spostamento acceso: scegli una scatola e trascinala' : 'Spostamento spento'); }} aria-label="Spostamento" aria-pressed={spostamento} title="Spostamento col dito"><Icona n="croce" s={20} /></button>
  </div>

  {#if tagliata}
    <!-- taglia e incolla: si tocca dove metterla -->
    <div class="modo muovi incolla" role="status">
      <span class="mt"><b><Icona n="forbici" s={16} /> {tagliata}</b><span>{incollaStato.problema ?? (incollaStato.pronta ? (incollaStato.testo ?? 'Va bene qui?') + ' · puoi toccare un altro punto' : 'Tocca dove metterla: un ripiano, il pavimento, una scatola o un cassetto')}</span>
        {#if !incollaStato.pronta && !spostamento}<small class="suggerimento">Oppure annulla e trascinala col dito: accendi ✥ a destra</small>{/if}</span>
      <span class="pulsanti">
        {#if incollaStato.pronta && !incollaStato.problema}<button class="ok" onclick={() => confermaIncolla()}>Metti qui</button>{/if}
        {#if incollaStato.dentro}<button onclick={() => confermaIncolla(true)}>Dentro la {incollaStato.dentro.numero}</button>{/if}
        <button onclick={() => annullaIncolla()}>Annulla</button>
      </span>
    </div>
  {:else if modo !== 'naviga'}
    <div class="modo" role="status"><span class="mt"><b>{modo === 'nuovaScatola' ? 'Nuova scatola' : 'Nuovo oggetto'}</b><span>Tocca dove metterl{modo === 'nuovaScatola' ? 'a' : 'o'}: un ripiano, il pavimento, un cassetto o {modo === 'nuovaScatola' ? 'sopra' : 'dentro'} una scatola</span></span>
      <button onclick={() => (modo = 'naviga')}>Annulla</button></div>
  {:else if muovendo && info}
    <div class="modo muovi" role="status"><span class="mt"><b>Muovi: {info.titolo}</b><span>Trascinalo col dito, o tocca il pavimento dove metterlo</span></span>
      <button onclick={() => (muovendo = false)}>Fatto</button></div>
  {/if}

  <!-- pulsante + -->
  {#if !sel && !tagliata && modo === 'naviga'}
    <div class="piu">
      {#if menuPiu}
        <div class="menu">
          <button onclick={() => { modo = 'nuovaScatola'; menuPiu = false; }}><Icona n="scatola" s={20} /> Scatola</button>
          <button onclick={() => { modo = 'nuovoOggetto'; menuPiu = false; }}><Icona n="oggetto" s={20} /> Oggetto</button>
          {#if !S.modalitaSemplice}
            <button onclick={() => { menuPiu = false; apri({ k: 'mobile', magazzinoId, daMondo: true }); }}><Icona n="scaffale" s={20} /> Mobile</button>
          {/if}
        </div>
      {/if}
      <button class="fab" class:aperto={menuPiu} onclick={() => (menuPiu = !menuPiu)} aria-label="Aggiungi"><Icona n={menuPiu ? 'x' : 'piu'} s={28} /></button>
    </div>
  {/if}

  <!-- barra della selezione -->
  {#if info && sel && !trascinando && !muovendo && !tagliata && modo === 'naviga'}
    <div class="barra3d">
      <div class="testa">
        {#if info.numero != null}<div class="num" aria-hidden="true">{info.numero}</div>
        {:else if info.fotoId}<span class="fotino"><Foto id={info.fotoId} alt="" /></span>{/if}
        <div class="tt">
          <div class="t1">{info.titolo}</div>
          {#if info.sotto}<div class="t2">{info.sotto}</div>{/if}
        </div>
        {#if sel.tipo === 'scatola' || sel.tipo === 'oggetto'}
          <button class="chiudi puntini" onclick={() => (menuAltro = true)} aria-label="Altre azioni"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg></button>
        {/if}
        <button class="chiudi" onclick={chiudiSel} aria-label="Chiudi"><Icona n="x" s={20} /></button>
      </div>
      {#if info.elenco.length}
        {@const apriElenco = () => { if (!sel) return; if (sel.tipo === 'scatola') apri({ k: 'contenuto', id: sel.id, inMondo: true }); else if (sel.tipo === 'vano') apri({ k: 'elenco', vanoId: sel.id }); else if (vanoPannello) apri({ k: 'elenco', vanoId: vanoPannello }); }}
        <div class="righe">
          <!-- tutte le righe, alla stessa altezza: se sono tante si scorrono qui dentro -->
          <div class="scorri-righe" class:lunga={info.elenco.length > 3}>
            {#each [...info.elenco.filter((r) => r.on), ...info.elenco.filter((r) => !r.on)] as r}
              <button class="riga" class:on={r.on} onclick={apriElenco}><span>{r.t}</span>{#if r.q}<b>{r.q}</b>{/if}</button>
            {/each}
          </div>
          <button class="tutte" onclick={apriElenco}>{sel.tipo === 'scatola' ? 'Apri la scatola' : 'Apri'} ›</button>
        </div>
      {/if}
      <div class="azioni3d">
        {#if sel.tipo === 'scatola'}
          {@const id = sel.id}
          <button class="primo" onclick={() => apri({ k: 'contenuto', id, inMondo: true, aggiungi: true })}><Icona n="piu" s={18} /> Aggiungi dentro</button>
          <button onclick={taglia}>Sposta</button>
        {:else if sel.tipo === 'oggetto'}
          {@const id = sel.id}
          <button class="primo" onclick={() => apri({ k: 'oggetto', id })}>Apri</button>
          <button onclick={taglia}>Sposta</button>
          {#if spostamento}
            <button class="tondino" onclick={() => ruota('gira')} aria-label="Gira di 90 gradi" title="Gira">↻</button>
            <button class="tondino" onclick={() => ruota('corica')} aria-label="Corica o rialza" title="Corica">⤵</button>
          {/if}
        {:else if sel.tipo === 'vano'}
          {@const vid = sel.id}
          <button class="primo" onclick={() => apri({ k: 'oggetto', vanoId: vid, daMondo: true })}><Icona n="piu" s={18} /> Oggetto</button>
          <button onclick={() => apri({ k: 'scatola', vanoId: vid, daMondo: true })}><Icona n="piu" s={18} /> Scatola</button>
        {:else if sel.tipo === 'mobile'}
          {@const id = sel.id}
          {#if sel.qui}
            <button class="primo" onclick={() => aggiungiQui(true)}><Icona n="piu" s={18} /> Scatola qui</button>
            <button onclick={() => aggiungiQui(false)}><Icona n="piu" s={18} /> Oggetto qui</button>
          {:else if vanoPannello}
            {@const vp = vanoPannello}
            <button class="primo" onclick={() => apri({ k: 'oggetto', vanoId: vp, daMondo: true })}><Icona n="piu" s={18} /> Oggetto</button>
          {/if}
          {#if !S.modalitaSemplice}
            <button onclick={() => (muovendo = true)}><Icona n="croce" s={17} /> Muovi</button>
            <button onclick={() => ruota('gira')}>↻ Ruota</button>
            <button onclick={() => apri({ k: 'mobile', id })}>Modifica</button>
          {/if}
        {/if}
      </div>
      {#if info.pila || info.aiuto}
        <div class="aiuto-barra">
          {#if info.pila && spostamento}
            <label class="pila"><input type="checkbox" bind:checked={conPila} /> Sposta anche {info.pila === 1 ? 'quella sopra' : `le ${info.pila} sopra`}</label>
          {/if}
          {#if info.aiuto}<span>{info.aiuto}</span>{/if}
        </div>
      {/if}
    </div>
    {#if menuAltro}
      <!-- menu ⋯: le cose che si fanno di rado -->
      <div class="velo-menu" role="presentation" onclick={() => (menuAltro = false)}></div>
      <div class="menu-altro" role="menu" aria-label="Altre azioni">
        <div class="ma-titolo">{info.titolo}</div>
        {#if sel.tipo === 'scatola'}
          {@const id = sel.id}
          <div class="gruppo">
            <button role="menuitem" onclick={() => { menuAltro = false; apri({ k: 'contenuto', id, inMondo: true }); }}>Apri la scatola</button>
            <button role="menuitem" onclick={() => { menuAltro = false; apri({ k: 'scatola', id }); }}>Foto, misure e note</button>
            <button role="menuitem" onclick={() => { menuAltro = false; apri({ k: 'scatola', dentroScatolaId: id }); }}>Metti una scatola dentro</button>
          </div>
          <div class="gruppo"><button role="menuitem" onclick={accendiSpostamento}>✥ Sposta col dito</button></div>
        {:else if sel.tipo === 'oggetto'}
          {@const id = sel.id}
          {@const o = ogg(id)}
          <div class="gruppo">
            <div class="etich">Posizione nel 3D</div>
            <button role="menuitem" onclick={() => { menuAltro = false; ruota('gira'); }}>↻ Gira di 90°</button>
            <button role="menuitem" onclick={() => { menuAltro = false; ruota('corica'); }}>⤵ Corica / rialza</button>
            <button role="menuitem" onclick={accendiSpostamento}>✥ Sposta col dito</button>
          </div>
          <div class="gruppo">
            <div class="etich">Aspetto e ricerca</div>
            <button role="menuitem" onclick={() => { menuAltro = false; apri({ k: 'oggetto', id }); }}>Forma, misure e colore</button>
            {#if o}<label class="voce-check"><span>Compare nella ricerca</span><input type="checkbox" checked={inRicerca(o)} onchange={cambiaRicerca} /></label>{/if}
          </div>
          <div class="gruppo"><button role="menuitem" class="rosso" onclick={eliminaSel}>Elimina</button></div>
        {/if}
        <button class="chiudi-menu" onclick={() => (menuAltro = false)}>Chiudi</button>
      </div>
    {/if}
  {:else if !sel && modo === 'naviga' && !tagliata && !trascinando}
    <div class="aiuto" class:via={!aiutoVisibile}>Un dito: gira · Due dita: zoom e sposta · Per spostare le scatole accendi ✥</div>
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
  .lato .interr.attivo { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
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
  .testa { align-items: center; }
  .num { flex: none; min-width: 44px; height: 44px; padding: 0 6px; box-sizing: border-box; border-radius: 12px; background: var(--accent); color: var(--accent-ink); display: grid; place-items: center; font-weight: 900; font-size: 21px; }
  .fotino { flex: none; width: 44px; height: 44px; border-radius: 12px; overflow: hidden; }
  .fotino :global(img) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .righe { display: flex; flex-direction: column; margin-top: 10px; background: var(--card); border-radius: 14px; overflow: hidden; }
  /* tre righe e mezza: la mezza riga fa capire che si scorre */
  .scorri-righe { display: flex; flex-direction: column; max-height: 147px; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
  .scorri-righe.lunga { mask-image: linear-gradient(#000 calc(100% - 14px), #0008); -webkit-mask-image: linear-gradient(#000 calc(100% - 14px), #0008); }
  .riga { flex: none; min-height: 0; height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 8px; justify-content: space-between; border: 0; background: none; color: var(--ink); font: inherit; font-size: 16px; text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--line); }
  .riga span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .riga b { flex: none; font-weight: 600; color: var(--ink2); font-size: 14px; }
  .riga.on { background: var(--accent-soft); font-weight: 700; }
  .tutte { border: 0; border-top: 1px solid var(--line); background: none; text-align: left; padding: 9px 12px; font: inherit; font-size: 15px; font-weight: 650; color: var(--accent-text); }
  .azioni3d button { white-space: nowrap; }
  .azioni3d button.tondino { width: 44px; padding: 0; justify-content: center; font-size: 19px; }
  .azioni3d button:not(.tondino) { flex: 1; justify-content: center; }
  .velo-menu { position: absolute; inset: 0; z-index: 7; background: #0000004d; }
  .menu-altro { position: absolute; left: 10px; right: 10px; bottom: var(--basso); z-index: 8; background: var(--bg); border-radius: 24px; padding: 14px; max-height: calc(100% - var(--basso) - var(--alto)); overflow-y: auto; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 -10px 30px #00000033; }
  .ma-titolo { text-align: center; font-size: 14px; color: var(--ink2); font-weight: 600; }
  .gruppo { display: flex; flex-direction: column; background: var(--card); border-radius: 14px; overflow: hidden; }
  .gruppo .etich { font-size: 12px; color: var(--ink2); letter-spacing: .04em; text-transform: uppercase; padding: 10px 14px 2px; font-weight: 600; }
  .gruppo button, .voce-check { border: 0; background: none; color: var(--ink); font: inherit; font-size: 16px; text-align: left; padding: 13px 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .gruppo > button + button, .gruppo > button + .voce-check { border-top: 1px solid var(--line); }
  .voce-check input { width: 22px; height: 22px; accent-color: var(--accent); margin: 0; }
  .gruppo button.rosso { color: var(--danger, #b3261e); }
  .chiudi-menu { border: 0; background: var(--fill); color: var(--ink); border-radius: 14px; padding: 14px; font: inherit; font-weight: 650; font-size: 16px; }
  .azioni3d { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .azioni3d button { flex: none; border: 0; background: var(--fill); color: var(--ink); border-radius: 14px; padding: 11px 14px; font-weight: 600; font-size: 15px; display: inline-flex; align-items: center; gap: 5px; }
  .azioni3d button.primo { background: var(--accent); color: var(--accent-ink); }
  .aiuto.via { opacity: 0; }
  .aiuto-barra { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin-top: 10px; font-size: 13px; color: var(--ink2); }
  .pila { display: inline-flex; align-items: center; gap: 7px; font-weight: 650; color: var(--ink); background: var(--fill); border-radius: 999px; padding: 6px 12px 6px 8px; }
  .pila input { width: 18px; height: 18px; accent-color: var(--accent); margin: 0; }
  .niente { padding: 12px 14px; color: var(--ink2); font-size: 15px; }
  .aiuto { position: absolute; left: 12px; right: 76px; bottom: var(--basso); z-index: 2; font-size: 12.5px; transition: opacity .6s; color: var(--ink2); border-radius: 12px; padding: 7px 11px; pointer-events: none; }
  .modo { position: absolute; left: 12px; right: 12px; top: var(--alto); z-index: 4; color: var(--ink); border-radius: 18px; padding: 12px 14px; font-weight: 600; display: flex; align-items: center; gap: 10px; justify-content: space-between; box-shadow: var(--shadow-alta); }
  .mt { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 14px; color: var(--ink2); font-weight: 500; }
  .mt b { font-size: 16px; color: var(--ink); font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }
  .suggerimento { font-size: 12.5px; color: var(--ink2); font-weight: 500; margin-top: 2px; }
  .modo.incolla .pulsanti { display: flex; flex-direction: column; gap: 6px; }
  .modo.muovi { top: auto; bottom: var(--basso); border-color: color-mix(in srgb, var(--accent) 60%, transparent); }
  .modo button { flex: none; border: 0; background: var(--fill); color: var(--ink); border-radius: 12px; padding: 9px 12px; font-weight: 600; }
  .modo.muovi button:last-child { background: var(--accent); color: var(--accent-ink); }
  .modo.incolla button.ok { background: var(--accent); color: var(--accent-ink); }
  .modo.incolla .pulsanti button:last-child:not(.ok) { background: var(--fill); color: var(--ink); }
</style>
