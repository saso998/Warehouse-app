<script lang="ts">
  // Il "mondo" 3D del magazzino: qui si guarda, si cerca, si seleziona e si sposta tutto.
  //  - un dito: gira attorno al punto guardato · due dita: zoom e spostamento
  //  - tocco sul pavimento vuoto: ci si sposta lì
  //  - tocco: seleziona (scatola, oggetto, mobile toccandone la struttura o un ripiano, cassetto, elemento)
  //  - scatole e oggetti: si toccano per sceglierli, poi si trascinano col dito (sui ripiani, a terra,
  //    sopra altre scatole; una pila si sposta tutta insieme)
  //  - mobili ed elementi: si spostano solo dopo aver premuto "Muovi" (sono grandi: niente spostamenti per sbaglio)
  //  - lontano o in un altro magazzino: "Taglia" e poi si tocca dove metterlo
  //  - si vede solo ciò che sta nella direzione in cui si guarda: la parete dalla parte di chi guarda sparisce con tutto
  //    ciò che le è appoggiato (regole in lib/visibilita.ts), e ricompare girando
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { versiRotazione } from '../lib/orbita';
    import Icona from './Icona.svelte';
  import {
    S, mag, mob, scat, ogg, vano, mobiliDi, sporgenzaMax, limitiZ, layoutPezzi, misurePezzo, nomePezzo, sopraA, posizionaPezzo, nomeMobile, nomeScatola,
    oggettiIn, scatoleIn, scatoleDentro, DIM_SCATOLA, posizionaScatola, spostaSoloScatola, salvaPosizioni, posizionaOggetto,
    salvaMobile, setImpostazione, salvaOggetto, salvaScatolaEFigli, spostaScatola, togliDallaPila, spostaOggetto, impronta, dimMagazzino, magazzinoDi, pavimentoDi, vaniDi,
  } from '../lib/store.svelte';
  import type { Oggetto, Scatola } from '../lib/types';
  import { costruisciScena } from '../lib/scena3d';
  import { cerca } from '../lib/ricerca';
  import { Vista, paretiDi, pareteDi } from '../lib/visibilita';
  import { dimMobile, ingombroOggetto, capovolto } from '../lib/geometria';
  import { nav, apri, vai, avvisa, chiedi } from '../lib/nav.svelte';
  import Foto from './Foto.svelte';
  import { inRicerca, cercabilePredefinito } from '../lib/catalogo';

  let { magazzinoId, focus, altezza = '70dvh', pieno = false, comandi, altri }: { magazzinoId: string; focus?: string; altezza?: string; pieno?: boolean; comandi?: import('svelte').Snippet; altri?: import('svelte').Snippet } = $props();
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
  let menuPiu = $state(false); // "Aggiungi" aperto: si sceglie cosa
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
    via.clear();
    // ingombri dei mobili e delle cose grandi a terra (auto, frigorifero, pilastri…)
    scatole3 = new Map();
    for (const n of corrente.nodi.values()) if (n.userData.nodoMobile || grandeATerra(n)) scatole3.set(n, new THREE.Box3().setFromObject(n));
    // tutto ciò che può sparire: i mobili (non il pavimento) con quello che contengono, e ogni cosa a terra
    vistaOra = new Vista(paretiDi(corrente.muri, corrente.W, corrente.P));
    cose = new Map();
    const fronteDi = (n: THREE.Object3D) => new THREE.Vector3(0, 0, 1).applyQuaternion(n.getWorldQuaternion(new THREE.Quaternion()));
    for (const n of corrente.nodi.values()) {
      const mobile = n.userData.nodoMobile ? mob(n.userData.nodoMobile) : undefined;
      if (mobile ? mobile.tipo === 'pavimento' : !((n.userData.scatolaId || n.userData.oggettoId) && aTerra(n))) continue;
      const bb = scatole3.get(n) ?? new THREE.Box3().setFromObject(n);
      cose.set(n, { bb, parete: pareteDi(bb, vistaOra.pareti, fronteDi(n)) });
    }
    // una pila segue quello che ha sotto: le scatole in cima non restano mai sospese
    for (const [n, c] of cose) {
      const base = n.userData.nodoMobile ? undefined : corrente.nodi.get(basePila(idPezzo(n) ?? ''));
      if (base && base !== n && cose.has(base)) c.parete = cose.get(base)!.parete;
    }
    if (primaVolta) { primaVolta = false; inquadraTutto(false); }
    if (incolla) annullaIncolla(false); // la scena è nuova: l'anteprima va rifatta
    evidenzia();
    aggiornaVista(true);
    cadendo = [];
    avviaCadute();
    sporco = true;
  }

  /** Sta appoggiato sul pavimento della stanza (anche impilato su altre cose a terra)? */
  function aTerra(n: THREE.Object3D) { for (let a: THREE.Object3D | null = n.parent; a; a = a.parent) if (a.userData.nodoPavimento) return true; return false; }
  /** Il primo pezzo in basso della pila in cui sta `id`. */
  function basePila(id: string) { let x = id; for (let g = 0; g < 20; g++) { const su = (scat(x) ?? ogg(x))?.posizione?.sopraId; if (!su) break; x = su; } return x; }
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
        if ('emissive' in c) { c.emissive = new THREE.Color('#e8951c'); c.emissiveIntensity = 0.06; }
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
    svela(protetto); // prima si rimettono i materiali veri, poi si tinge
    for (const c of contorni) c.parent?.remove(c);
    contorni = [];
    for (const [mesh, orig] of tinte) {
      const now = mesh.material;
      (Array.isArray(now) ? now : [now]).forEach((x) => x.dispose());
      mesh.material = orig;
    }
    tinte = [];
    if (!corrente || !sel) {
      // la cosa che si sta spostando resta segnata finché non si sceglie dove metterla
      const nodo = corrente && nav.appunti ? corrente.nodi.get(nav.appunti.id) : undefined;
      if (nodo) { const h = new THREE.BoxHelper(nodo, 0xe8951c); h.userData.diCosa = nodo; scene.add(h); contorni.push(h); }
      sporco = true; return;
    }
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

  // ---------------------------------------------------------------------------
  // cosa si vede: solo ciò che sta nella direzione in cui si guarda
  // ---------------------------------------------------------------------------
  let scatole3 = new Map<THREE.Object3D, THREE.Box3>(); // ingombri dei mobili (si calcolano una volta per scena)
  let cose = new Map<THREE.Object3D, { bb: THREE.Box3; parete: number }>(); // tutto ciò che può sparire, con la sua parete
  let vistaOra: Vista | null = null;
  /** Cose sparite o che stanno sparendo/ricomparendo: k = quanto si vedono (0…1), meta = dove vanno. */
  type Via = { k: number; meta: 0 | 1; /** arrivata: niente più da animare */ ferma?: boolean; veli?: THREE.Mesh[]; lista: [THREE.Mesh, THREE.Material | THREE.Material[]][] | null };
  const via = new Map<THREE.Object3D, Via>();
  const DURATA = 170; // ms della dissolvenza
  // Tasto "Nascondi" spento: invece di sparire, le stesse cose restano come un velo leggero
  const VELO = 0.2, VELO_MURO = 0.09;
  const minimo = () => (S.nascondi ? 0 : VELO);
  // Velo pulito: prima si segna solo la profondità, poi si disegna la superficie più vicina. Così di uno scaffale
  // con venti pezzi si vede UN velo uniforme, non venti trasparenze una sull'altra.
  const soloFondo = new THREE.MeshBasicMaterial({ colorWrite: false });
  /** Materiali provvisori per la dissolvenza (quelli veri si rimettono alla fine). */
  function sfuma(n: THREE.Object3D) {
    const lista: NonNullable<Via['lista']> = [];
    n.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.superficie || mesh.userData.velo) return;
      lista.push([mesh, mesh.material]);
      const cl = (mt: THREE.Material) => { const c = mt.clone(); c.userData = { ...c.userData, temp: true, op0: mt.opacity }; c.transparent = true; return c; };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cl) : cl(mesh.material);
    });
    return lista;
  }
  function rimetti(v: Via) {
    for (const f of v.veli ?? []) f.parent?.remove(f);
    v.veli = undefined;
    for (const [mesh, orig] of v.lista ?? []) {
      const ora = mesh.material; (Array.isArray(ora) ? ora : [ora]).forEach((x) => x.dispose());
      mesh.material = orig; mesh.renderOrder = 0;
      if (mesh.userData.ombra) { mesh.castShadow = true; delete mesh.userData.ombra; }
    }
    v.lista = null;
  }
  const tingiVelo = (v: Via) => { for (const [mesh] of v.lista ?? []) for (const mt of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) mt.opacity = (mt.userData.op0 as number) * v.k; };
  function velo(v: Via) {
    v.veli = [];
    for (const [mesh] of v.lista ?? []) {
      const f = new THREE.Mesh(mesh.geometry, soloFondo);
      f.renderOrder = 30; f.userData = { velo: true, nonColpire: true }; f.raycast = () => {};
      mesh.add(f); v.veli.push(f); mesh.renderOrder = 31;
      if (mesh.castShadow) { mesh.userData.ombra = true; mesh.castShadow = false; }
      for (const mt of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) { mt.opacity = (mt.userData.op0 as number) * VELO; mt.depthWrite = false; }
    }
  }
  function fine(n: THREE.Object3D, v: Via) {
    if (v.meta === 1) { rimetti(v); n.visible = true; via.delete(n); }
    else if (S.nascondi) { rimetti(v); v.k = 0; n.visible = false; v.ferma = true; }
    else { v.lista ??= sfuma(n); v.k = VELO; n.visible = true; if (!v.veli) velo(v); v.ferma = true; }
    sporco = true; // le ombre cambiano
  }
  /** Rimette subito i materiali veri a ciò che sta per essere scelto (prima di tingerlo). */
  function svela(serve: (n: THREE.Object3D) => boolean) { for (const [n, v] of [...via]) if (serve(n)) { v.meta = 1; fine(n, v); } }
  /** Un passo delle dissolvenze (mobili, cose e muri). Vero se qualcosa si è mosso. */
  function dissolvi(dt: number) {
    let mosso = false;
    for (const [n, v] of [...via]) {
      if (v.ferma) continue;
      mosso = true;
      const meta = v.meta || minimo();
      v.k = v.meta ? Math.min(1, v.k + dt / DURATA) : Math.max(meta, v.k - dt / DURATA);
      if (v.k === meta) { fine(n, v); continue; }
      tingiVelo(v);
    }
    corrente?.muri.forEach((w, i) => {
      const meta = vistaOra?.muri.has(i) ? muroVia() : 1, k0 = (w.mesh.userData.k as number) ?? 1;
      if (k0 === meta) return;
      mosso = true;
      muro(i, k0 < meta ? Math.min(meta, k0 + dt / DURATA) : Math.max(meta, k0 - dt / DURATA));
    });
    return mosso;
  }
  const muroVia = () => (S.nascondi ? 0 : VELO_MURO);
  /** Quanto si vede una parete: 1 piena, 0 non si disegna. */
  function muro(i: number, k: number) {
    const w = corrente!.muri[i];
    w.mesh.userData.k = k; w.mesh.visible = k > 0;
    for (const mt of w.materiali) {
      const mm = mt as THREE.MeshStandardMaterial, op = (mm.userData.op as number) ?? 1, tr = k < 1 || op < 1;
      mm.opacity = op * k; mm.depthWrite = k === 1 && op >= 1;
      // pieni = opachi: così il vetro delle finestre si disegna sempre dopo il muro.
      // Cambiare "transparent" richiede di ricompilare il materiale, altrimenti three.js lo ignora
      if (mm.transparent !== tr) { mm.transparent = tr; mm.needsUpdate = true; }
    }
    if (k === muroVia() || k === 1) sporco = true;
  }
  /** Si vede (o sta per ricomparire)? Ciò che è sparito non riceve tocchi e non è un posto dove mettere le cose. */
  function visto(o: THREE.Object3D) {
    for (let a: THREE.Object3D | null = o; a; a = a.parent) if (via.get(a)?.meta === 0 || a.userData.k < 0.5 || !a.visible) return false;
    return true;
  }
  /** Fa sparire (o velare) le cose in `voglio` e ricomparire le altre. */
  function applicaVia(voglio: Set<THREE.Object3D>, subito: boolean) {
    const verso = (n: THREE.Object3D, v: Via, meta: 0 | 1) => {
      v.meta = meta; v.ferma = false; n.visible = true;
      if (v.veli) { rimetti(v); }
      if (subito) fine(n, v); else { v.lista ??= sfuma(n); tingiVelo(v); }
      girato = true;
    };
    for (const n of voglio) {
      let v = via.get(n);
      if (v?.meta === 0 && !(subito && !v.ferma)) continue;
      if (!v) via.set(n, (v = { k: 1, meta: 0, lista: null }));
      verso(n, v, 0);
    }
    for (const [n, v] of [...via]) if (!voglio.has(n) && v.meta === 0) verso(n, v, 1);
  }
  /** La cosa scelta, il mobile che la contiene e la pila di cui fa parte si vedono sempre, da qualunque lato. */
  function protetto(n: THREE.Object3D) {
    const id = sel?.id;
    if (!id) return false;
    if (sel!.tipo === 'vano') return n.userData.nodoMobile === vano(id)?.mobileId;
    const suo = idPezzo(n);
    if (suo) return suo === id || basePila(suo) === basePila(id);
    if (n.userData.nodoMobile === id) return true;
    const nodo = corrente?.nodi.get(id);
    for (let a = nodo?.parent ?? null; a; a = a.parent) if (a === n) return true;
    return false;
  }
  const _v = new THREE.Vector3();
  function aggiornaVista(subito = false) {
    if (!corrente || !camera || !controls || !vistaOra) return;
    if (drag) return; // mentre si trascina la scena resta com'è
    const cp = camera.position, tg = controls.target;
    vistaOra.aggiorna(cp, tg);
    if (subito) corrente.muri.forEach((_, i) => muro(i, vistaOra!.muri.has(i) ? 0 : 1));
    const voglio = new Set<THREE.Object3D>();
    // C'è qualcosa di scelto? I suoi vicini restano: chi gli sta accanto non è "davanti", anche se un po' lo sfiora
    const idS = sel ? (sel.tipo === 'vano' ? vano(sel.id)?.mobileId : sel.id) : undefined;
    const nodoS = idS ? corrente.nodi.get(idS) : undefined;
    let casa: THREE.Object3D | undefined; // la cosa scelta, o il mobile in cui sta
    for (let a: THREE.Object3D | null = nodoS ?? null; a; a = a.parent) if (cose.has(a)) casa = a;
    const cS = casa ? cose.get(casa)! : undefined;
    const guardo = new THREE.Vector3();
    if (cS) cS.bb.getCenter(guardo).sub(cp).setY(0).normalize();
    /** Quanto dista un ingombro nella direzione in cui si guarda: [il punto più vicino, il più lontano]. */
    const fondo = (b: THREE.Box3) => {
      const mz = (Math.abs(guardo.x) * (b.max.x - b.min.x) + Math.abs(guardo.z) * (b.max.z - b.min.z)) / 2, c = b.getCenter(_v).sub(cp).dot(guardo);
      return [c - mz, c + mz];
    };
    const vicinoS = cS ? fondo(cS.bb)[0] : 0;
    /** Metri tra un ingombro e la cosa scelta, in pianta. */
    const distaccoS = (b: THREE.Box3) => (!cS ? Infinity : Math.hypot(Math.max(0, b.min.x - cS.bb.max.x, cS.bb.min.x - b.max.x), Math.max(0, b.min.z - cS.bb.max.z, cS.bb.min.z - b.max.z)));
    const accanto = (c: { bb: THREE.Box3; parete: number }) => {
      if (!cS) return false;
      if (cS.parete >= 0 && c.parete === cS.parete) return true; // stessa parete
      return distaccoS(c.bb) < 0.6 && fondo(c.bb)[1] > vicinoS + 0.12; // a fianco o dietro, non davanti
    };
    for (const [n, c] of cose) {
      if (protetto(n)) continue;
      if (c.bb.containsPoint(cp)) voglio.add(n);
      else if (vistaOra.cose.has(c.parete) && !accanto(c)) voglio.add(n);
    }
    // C'è qualcosa di scelto? Allora sparisce anche ciò che, da questo lato, lo copre.
    const scelto = sel && !muovendo && sel.tipo !== 'vano' ? corrente.nodi.get(sel.id) : undefined;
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
      for (const [n, c] of cose) {
        const { bb } = c;
        if (voglio.has(n) || protetto(n) || accanto(c)) continue;
        if (fondo(bb)[1] > vicinoS + 0.25) continue; // non sta tutto davanti: non lo copre davvero
        // almeno un pezzo deve stare più vicino all'occhio della cosa scelta
        if (!(bb.distanceToPoint(cp) < dt - 0.02)) continue;
        const rc = riquadro(bb);
        if (!rc || !rt) { voglio.add(n); continue; } // è tra l'occhio e la cosa, così vicino da uscire dallo schermo
        // sullo schermo i due riquadri si sovrappongono?
        const ox0 = Math.max(rc.x0, rt.x0), ox1 = Math.min(rc.x1, rt.x1), oy0 = Math.max(rc.y0, rt.y0), oy1 = Math.min(rc.y1, rt.y1);
        if (ox1 - ox0 <= 0.01 || oy1 - oy0 <= 0.01) continue;
        // un vicino che ne sfiora solo un bordo resta dov'è (con un margine diverso per sparire e ricomparire)
        if (distaccoS(bb) < 1 && ox1 - ox0 < (rt.x1 - rt.x0) * (via.get(n)?.meta === 0 ? 0.22 : 0.3)) continue;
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
    } else {
      // In mezzo alla stanza (un'auto, un tavolo): sparisce solo ciò che sta davvero tra l'occhio e il punto guardato
      const dist = cp.distanceTo(tg), r = 0.25, hit = new THREE.Vector3();
      const destra = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      const su = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      const raggi = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => new THREE.Ray(cp.clone(), tg.clone().addScaledVector(destra, a).addScaledVector(su, b).sub(cp).normalize()));
      for (const [n, { bb, parete }] of cose) {
        if (parete >= 0 || voglio.has(n) || bb.distanceToPoint(tg) < 0.9) continue;
        const lim = dist * (via.get(n)?.meta === 0 ? 0.68 : 0.6);
        if (raggi.some((ry) => ry.intersectBox(bb, hit) && hit.distanceTo(cp) < lim)) voglio.add(n);
      }
    }
    applicaVia(voglio, subito);
    for (const c of contorni) if (c.userData.diCosa) c.visible = visto(c.userData.diCosa);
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
    // quasi di fronte a ogni parete: si vedono quella in fondo e le due di lato
    const dirs = [[0.14, 0.75], [0.75, -0.14], [-0.14, -0.75], [-0.75, 0.14]];
    const d = dirs[angolo++ % 4];
    // tanto lontano da far stare tutta la stanza nello schermo (sotto i pulsanti in alto e sopra la barra in basso)
    const prova = camera.clone(), ang = new THREE.Vector3(), h = Math.min(H, 2.2);
    let p = new THREE.Vector3(), dist = 2;
    for (; dist < 60; dist *= 1.04) {
      p = new THREE.Vector3(W / 2 + dist * d[0], 0.5 + dist * 0.85, P / 2 + dist * d[1]);
      prova.position.copy(p); prova.lookAt(t); prova.updateMatrixWorld(true);
      let ok = true;
      for (const x of [0, W]) for (const y of [0, h]) for (const z of [0, P]) { ang.set(x, y, z).project(prova); if (Math.abs(ang.x) > 0.95 || ang.y > 0.8 || ang.y < -0.72 || ang.z > 1) ok = false; }
      if (ok) break;
    }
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
      for (const [n, bb] of scatole3) if (!bb.containsPoint(centro) && !vistaOra?.sparirebbe(cose.get(n)?.parete ?? -1, p, centro) && r.intersectBox(bb, hit) && hit.distanceTo(p) < lung - 0.05) coperto++;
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
      if (!visto(h.object)) return false; // ciò che è sparito non riceve tocchi
      if (mt && !Array.isArray(mt) && mt.transparent && mt.opacity < 0.3 && !h.object.userData.superficie) return false;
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
  type Meta = null | { vanoId: string; x: number; z: number; oltre?: boolean } | { vanoId: string; sopraId: string; dx: number; dz: number };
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
    if (tutto && nav.appunti) { nav.appunti = null; evidenzia(); }
    sporco = true;
  }
  /** Annulla lo spostamento: la cosa resta dov'era, e resta scelta (se è in questo magazzino). */
  function lasciaDov() { const ap = nav.appunti; annullaIncolla(); if (ap && corrente?.nodi.get(ap.id)) { sel = { ...ap }; evidenzia(); } }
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
      sel = { tipo: ap.tipo, id: ap.id }; // appena messa resta scelta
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
  type Superficie = { mesh: THREE.Mesh; rif: THREE.Object3D; vanoId: string; wcm: number; dcm: number; altcm: number; terra: boolean; dietro: boolean };
  function superfici(): Superficie[] {
    const out: Superficie[] = [];
    corrente?.radice.traverse((o) => { const u = o.userData; if (u.superficie) out.push({ mesh: o as THREE.Mesh, rif: u.rif, vanoId: u.vanoId, wcm: u.wcm, dcm: u.dcm, altcm: u.altcm, terra: !!u.terra, dietro: !!u.dietro }); });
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
    // anche una cosa più grande può stare sopra una più piccola: sporge quanto si vuole (vedi calcolaTrascina)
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
    if (!corrente) return false;
    // "Sposta" premuto su una scatola o un oggetto: oltre a toccare dove metterlo, lo si può trascinare
    if (nav.appunti && modo === 'naviga') { const h = scegli(e); return !!h && 'id' in h && h.id === nav.appunti.id && !!corrente.nodi.get(h.id); }
    if (!sel) return false;
    if (sel.tipo === 'scatola' || sel.tipo === 'oggetto') {
      // una scatola (o un oggetto) già scelta si trascina partendo col dito sopra di lei;
      // partendo da un'altra parte la scena gira: così non si sposta niente per sbaglio
      if (!spostamento) return false;
      const h = scegli(e);
      return !!h && h.tipo === sel.tipo && h.id === sel.id && !!corrente.nodi.get(sel.id);
    }
    if (sel.tipo !== 'mobile') return false;
    return muovendo; // i mobili si spostano solo da "Sposta", mai con "Trascina"
  }
  function iniziaTrascina(e: PointerEvent): boolean {
    if (corrente && nav.appunti) { const ap = nav.appunti; annullaIncolla(false); sel = { tipo: ap.tipo, id: ap.id }; }
    if (!corrente || !sel) return false;
    if (sel.tipo === 'scatola' || sel.tipo === 'oggetto') {
      fissaVicine();
      const d = preparaScatola(sel.tipo, sel.id, true);
      if (!d) return false;
      drag = d;
    } else if (sel.tipo === 'mobile') {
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
    // la sagoma va lì sopra, nel punto indicato (così scorre sopra la scatola). Si scende
    // portandola oltre il bordo, quando non lo tocca più.
    {
      let migliore: { sotto: THREE.Object3D; t: number; lx: number; lz: number; hs: number; w: number; d: number; bordo: boolean } | null = null;
      // su cosa sta adesso (all'inizio del trascinamento: dov'era)
      const suChi: { sopraId?: string; dx?: number; dz?: number } | undefined = dd.meta ? ('sopraId' in dd.meta ? dd.meta : undefined) : (scat(dd.id) ?? ogg(dd.id))?.posizione;
      const pl = new THREE.Plane(), hit = new THREE.Vector3(), cen = new THREE.Vector3();
      for (const sotto of dd.tetti) {
        if (!visto(sotto)) continue; // non si vede: non ci si appoggia niente
        const g = misure(sotto);
        sotto.getWorldPosition(cen);
        const sopraQui = suChi?.sopraId === idPezzo(sotto);
        // vista quasi orizzontale: il piano di sopra è di taglio. Chi è già lì sopra segue il dito di lato, alla stessa profondità
        if (sopraQui && !tocco && Math.abs(ray.ray.direction.y) < 0.35) {
          sotto.getWorldQuaternion(q);
          loc.origin.copy(sotto.worldToLocal(ray.ray.origin.clone()));
          loc.direction.copy(ray.ray.direction).applyQuaternion(q.invert());
          const x0 = (suChi?.dx ?? 0) / 100, z0 = -(suChi?.dz ?? 0) / 100, diFronte = Math.abs(loc.direction.z) >= Math.abs(loc.direction.x);
          const t = diFronte ? (z0 - loc.origin.z) / loc.direction.z : (x0 - loc.origin.x) / loc.direction.x;
          const pf = loc.origin.clone().addScaledVector(loc.direction, t);
          const lx = diFronte ? pf.x : x0, lz = diFronte ? z0 : pf.z;
          if (t > 0.3 && pf.y > g.height / 2 - 0.03 && Math.abs(lx) <= sporgenzaMax(g.width * 100, dd.w) / 100 && Math.abs(lz) <= sporgenzaMax(g.depth * 100, dd.d) / 100
            && (!migliore || migliore.bordo)) migliore = { sotto, t, lx, lz, hs: g.height, w: g.width, d: g.depth, bordo: Math.abs(lx) > g.width / 2 || Math.abs(lz) > g.depth / 2 };
          continue;
        }
        pl.set(new THREE.Vector3(0, 1, 0), -(cen.y + g.height / 2));
        if (!ray.ray.intersectPlane(pl, hit)) continue;
        const t = hit.distanceTo(ray.ray.origin);
        if (t < 0.3) continue;
        const lp = sotto.worldToLocal(hit.clone());
        // trascinando, chi è già lì sopra può scorrere finché ne tocca almeno un bordo: poi scende. Col tocco vale il punto toccato.
        const fuoriBordo = Math.abs(lp.x) > g.width / 2 || Math.abs(lp.z) > g.depth / 2;
        if (fuoriBordo && (tocco || !sopraQui || Math.abs(lp.x) > sporgenzaMax(g.width * 100, dd.w) / 100 || Math.abs(lp.z) > sporgenzaMax(g.depth * 100, dd.d) / 100)) continue;
        // la cosa proprio sotto il dito vince su quella da cui si sta sporgendo
        if (!migliore || (migliore.bordo && !fuoriBordo) || (migliore.bordo === fuoriBordo && t < migliore.t)) migliore = { sotto, t, lx: lp.x, lz: lp.z, hs: g.height, w: g.width, d: g.depth, bordo: fuoriBordo };
      }
      // con un tocco (senza trascinare) basta toccare la scatola, anche sul davanti
      if (!migliore && tocco) {
        const h = ray.intersectObjects(dd.tetti.filter(visto), true)[0];
        let sotto: THREE.Object3D | null = h?.object ?? null;
        while (sotto && !dd.tetti.includes(sotto)) sotto = sotto.parent;
        if (h && sotto) { const g = misure(sotto); migliore = { sotto, t: h.distance, lx: 0, lz: 0, hs: g.height, w: g.width, d: g.depth, bordo: false }; }
      }
      if (migliore && (!scelto || migliore.sotto.userData.vanoId === scelto.s.vanoId || migliore.t < scelto.t)) {
        const { sotto, hs } = migliore;
        // libera di sporgere quanto si vuole, anche col solo bordo appoggiato: niente regole di equilibrio
        const mx = sporgenzaMax(migliore.w * 100, dd.w), mz = sporgenzaMax(migliore.d * 100, dd.d);
        let dx = Math.round(Math.max(-mx, Math.min(mx, migliore.lx * 100))), dz = Math.round(Math.max(-mz, Math.min(mz, -migliore.lz * 100)));
        // col tocco si preferisce non sporgere dal ripiano; trascinando si sporge quanto si vuole (dietro solo se è aperto). A terra resta nella stanza
        const sup = dd.superfici.find((q) => q.vanoId === sotto.userData.vanoId);
        const c0 = sup?.rif.worldToLocal(sotto.getWorldPosition(new THREE.Vector3())), lz = sup ? limitiZ(dd.d, sup.dcm) : null;
        const tieni = (v: number, da: number, a: number) => (da > a ? (da + a) / 2 : Math.max(da, Math.min(a, v)));
        const dentro = (x: number, z: number, libera: boolean): [number, number] => !sup || !c0 || !lz ? [x, z] : [
          sup.terra ? Math.round(tieni(c0.x * 100 + x, dd.w / 2, sup.wcm - dd.w / 2) - c0.x * 100) : x,
          Math.round(tieni(-c0.z * 100 + z, (libera && !sup.terra ? -1e4 : lz.dentro) + dd.d / 2, (libera && sup.dietro ? 1e4 : lz.fondo) + dd.d / 2) + c0.z * 100)];
        const punto = (x: number, z: number) => sotto.localToWorld(new THREE.Vector3(x / 100, hs / 2 + m(dd.h) / 2 + 0.005, -z / 100));
        [dx, dz] = dentro(dx, dz, !tocco);
        const sid = idPezzo(sotto)!;
        dd.quat.copy(sotto.getWorldQuaternion(new THREE.Quaternion()));
        let problema = perchéNonImpilabile(dd.id, sid, dd.superfici);
        const urto = problema ? null : urtoPila(dd, punto(dx, dz), sid);
        if (urto) {
          // tocca qualcosa: si cerca lì sopra il punto libero più vicino, come sui ripiani
          const prove: [number, number, number][] = [];
          for (let x = -Math.floor(mx); x <= mx; x += 2) for (let z = -Math.floor(mz); z <= mz; z += 4) {
            const [px, pz] = dentro(x, z, true);
            prove.push([Math.abs(px - dx) + 2 * Math.abs(pz - dz), px, pz]);
          }
          const libero = prove.sort((a, b) => a[0] - b[0]).find(([, x, z]) => !urtoPila(dd, punto(x, z), sid));
          if (libero) [, dx, dz] = libero;
          else problema = urto === 'muro' ? 'Toccherebbe il muro' : `Toccherebbe ${nomePezzo(urto)}`;
        }
        const pos = punto(dx, dz);
        if (!visibile(pos)) return;
        dd.meta2.copy(pos);
        dd.meta = { vanoId: sotto.userData.vanoId, sopraId: sid, dx, dz };
        dd.problema = problema;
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
    // in profondità: col tocco si preferisce non sporgere; trascinando si può tirare fuori dal lato verso chi guarda
    // (dal davanti sempre, da dietro se lo scaffale è aperto). Se sporgeva già, resta com'è.
    const lz = limitiZ(dd.d, s.dcm);
    let zmin = lz.dentro, zmax = lz.fondo;
    if (!tocco && !s.terra) {
      const prima = dd.meta ? ('x' in dd.meta && dd.meta.vanoId === s.vanoId ? dd.meta.z : null) : dd.vecchia && 'x' in dd.vecchia && dd.vecchia.vanoId === s.vanoId ? dd.vecchia.profondita : null;
      if (prima != null) { zmin = Math.min(zmin, prima); zmax = Math.max(zmax, prima); }
      const giu = -ray.ray.direction.y, versoFondo = ray.ray.direction.clone().applyQuaternion(s.rif.getWorldQuaternion(new THREE.Quaternion()).invert()).z < 0;
      if (giu > 0.12 && (versoFondo || giu > 0.75)) zmin = lz.min;
      if (s.dietro && giu > 0.12 && (!versoFondo || giu > 0.75)) zmax = lz.oltre;
    }
    let z = Math.round(Math.max(zmin, Math.min(zmax, scelto.z - dd.d / 2)));
    if (Math.abs(z - lz.dentro) < 4) z = Math.round(lz.dentro); else if (Math.abs(z - lz.fondo) < 4) z = Math.round(lz.fondo); // a filo del bordo è comodo
    if (z > lz.fondo && nelMuro(ingombro(dd, s, x, z))) z = Math.round(lz.fondo);
    // mai sovrapposta a un'altra scatola (o, a terra, a un mobile): si cerca il posto libero più vicino al dito
    const libero = postoLibero(dd, s, x, z);
    if (libero) { x = libero.x; z = libero.z; }
    const dove = s.rif.localToWorld(new THREE.Vector3(m(x + dd.w / 2), m(dd.h) / 2 + 0.003, -m(z + dd.d / 2)));
    // mai in un punto che non si vede (fuori dallo schermo o alle spalle): si resta dov'era
    if (!visibile(dove)) return;
    dd.meta2.copy(dove);
    dd.quat.copy(s.rif.getWorldQuaternion(new THREE.Quaternion()));
    dd.meta = { vanoId: s.vanoId, x, z, oltre: z > lz.fondo + 0.5 };
    dd.problema = !libero ? (s.terra ? 'Qui non c\'è spazio libero a terra' : 'Qui non c\'è spazio libero: sposta prima le altre scatole') : perchéNonSulRipiano(dd.id, s.vanoId, dd.superfici);
    colora(dd, dd.problema ? '#c23a2b' : '#e8951c');
    sporco = true;
  }
  /** Il piano "puntato" dal raggio attuale (`ray`): ogni ripiano è un volume (larghezza × spazio in altezza × profondità)
   *  e vince il primo attraversato; a terra conta il punto del pavimento. */
  function pianoSotto(lista: Superficie[], senzaTerra = false): { s: Superficie; t: number; x: number; z: number } | null {
    const q = new THREE.Quaternion(), loc = new THREE.Ray(), vol = new THREE.Box3(), entra = new THREE.Vector3();
    const prova = (s: Superficie) => {
      if ((senzaTerra && s.terra) || !visto(s.rif)) return null;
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
    const b = s.rif.localToWorld(new THREE.Vector3(m(x + dd.w), m(dd.h), -m(z + dd.d)));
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
  function nelMuro(b: THREE.Box3) { return !!corrente && (b.min.x < -0.02 || b.min.z < -0.02 || b.max.x > corrente.W + 0.02 || b.max.z > corrente.P + 0.02); }
  function urtoPila(dd: DragS, c: THREE.Vector3, sottoId: string) {
    const dim = new THREE.Vector3(m(dd.w), m(dd.h), m(dd.d)).applyQuaternion(dd.quat);
    const b = new THREE.Box3().setFromCenterAndSize(c, new THREE.Vector3(Math.abs(dim.x), Math.abs(dim.y), Math.abs(dim.z)).addScalar(-0.008));
    if (nelMuro(b)) return 'muro';
    return urta(dd, b, sottoId);
  }
  /** Posto libero più vicino a (x, z) sullo stesso piano; null se non ce n'è vicino. */
  function postoLibero(dd: DragS, s: Superficie, x: number, z: number) {
    if (!urta(dd, ingombro(dd, s, x, z), undefined, s.terra)) return { x, z };
    const xmin = s.terra ? 0 : Math.round(-dd.w / 2), xmax = Math.round(s.terra ? s.wcm - dd.w : s.wcm - dd.w / 2), lz = limitiZ(dd.d, s.dcm);
    const zmin = Math.round(s.terra ? lz.dentro : Math.min(z, lz.min)), zmax = Math.round(Math.max(z, lz.fondo));
    const profonditaDaProvare = [z, Math.round(lz.dentro)];
    for (let cz = Math.max(zmin, Math.floor((z - 40) / 5) * 5); cz <= Math.min(zmax, z + 40); cz += 5) profonditaDaProvare.push(cz);
    const prove: [number, number, number][] = [];
    for (let cx = Math.max(xmin, x - 80); cx <= Math.min(xmax, x + 80); cx++) {
      for (const cz of profonditaDaProvare) {
        // si preferisce restare dentro il ripiano (senza sporgere) e alla stessa profondità
        const sporge = Math.max(0, -cx, cx + dd.w - s.wcm) + Math.max(0, lz.dentro - cz, cz - lz.fondo);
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
          nav.appunti = null;
          const pos = 'sopraId' in dd.meta ? { sopraId: dd.meta.sopraId, dx: dd.meta.dx, dz: dd.meta.dz } : { x: dd.meta.x, profondita: dd.meta.z, oltre: dd.meta.oltre };
          if (dd.pila || !dd.sopra.size) await posizionaPezzo(dd.id, dd.meta.vanoId, pos); // la pila si sposta tutta insieme
          else {
            // ciò che stava sopra cade (con una breve animazione) nel posto lasciato libero
            for (const id of dd.sopra) { const n = corrente?.nodi.get(id); if (n) cadute.set(id, n.getWorldPosition(new THREE.Vector3())); }
            await spostaSoloScatola(dd.id, dd.meta.vanoId, pos, dd.vecchia);
          }
        } else {
          for (const o of dd.celati) o.visible = true;
          if (nav.appunti) { sel = null; evidenzia(); } // non ci stava: resta "in mano"
          for (const c of contorni) c.visible = true; sporco = true;
        }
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
    let tPrima = performance.now();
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
      const dt = Math.min(50, t - tPrima); tPrima = t;
      if (dissolvi(dt)) girato = true;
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
      // (al massimo 12 volte al secondo; se il fotogramma cade nella pausa, si rifà appena possibile)
      if (t - ultimiOst > 80) { ultimiOst = t; ostacoliDaFare = false; aggiornaVista(); } else ostacoliDaFare = true;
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
      colpiCentro: () => { ray.setFromCamera(new THREE.Vector2(0, -0.2), camera); return ray.intersectObject(scene, true).slice(0, 6).map((h) => { const mt = (h.object as THREE.Mesh).material as THREE.MeshStandardMaterial; return { d: +h.distance.toFixed(2), tipo: h.object.type, op: Array.isArray(mt) ? 'arr' : mt?.opacity, tr: Array.isArray(mt) ? '' : mt?.transparent, col: Array.isArray(mt) ? '' : mt?.color?.getHexString(), u: Object.keys(h.object.userData).join(','), par: h.object.parent?.type, vis: h.object.visible }; }); },
      muriVia: () => [...(vistaOra?.muri ?? [])].map((i) => ['sopra', 'sotto', 'sinistra', 'destra'][i]),
      via: () => [...via].filter(([, v]) => v.meta === 0).map(([n]) => n.userData.nodoMobile ?? idPezzo(n)),
      aMezzo: () => [...via.values()].filter((v) => !v.ferma).length,
      pezzi: (vanoId: string) => { const sup = superfici().find((q) => q.vanoId === vanoId); return sup ? layoutPezzi(vanoId, sup.wcm, undefined, sup.dcm).map((b) => ({ id: b.s ? 'S' + b.s.numero : b.o?.nome, x: b.x, z: b.z, y: b.y, w: b.w, d: b.d, h: b.h, pos: (b.s ?? b.o)?.posizione })) : null; },
      scat: (id: string) => { const x = scat(id); return x && JSON.parse(JSON.stringify(x)); },
      ogg: (id: string) => { const x = ogg(id); return x && JSON.parse(JSON.stringify(x)); },
      posa: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { animazione = null; camera.position.set(x, y, z); controls.target.set(tx, ty, tz); controls.update(); sporco = true; },
      piani: () => superfici().map((q) => ({ v: vano(q.vanoId)?.tipo, m: mobileDi(q.rif), alt: q.altcm, visto: visto(q.rif) })),
      sel: () => sel && { ...sel },
      conPila: (v: boolean) => (conPila = v),
      cam: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z, tx: controls.target.x, ty: controls.target.y, tz: controls.target.z, W: corrente?.W, P: corrente?.P, H: corrente?.H, nascosti: [...via.values()].filter((v) => v.meta === 0).length }),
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
  // "Nascondi" acceso o spento: si passa da spariti a velati (e viceversa)
  let nascondeva = S.nascondi;
  $effect(() => {
    if (S.nascondi === nascondeva) return;
    nascondeva = S.nascondi;
    for (const [n, v] of via) if (v.meta === 0) { rimetti(v); v.ferma = false; v.lista = sfuma(n); n.visible = true; }
    girato = sporco = true;
  });
  // elemento appena creato da qui (o scelto nella pianta): selezionalo
  $effect(() => {
    const x = nav.selezione3d;
    if (x && renderer) { nav.selezione3d = null; setTimeout(() => { seleziona(x.id); if (x.sposta && sel?.tipo === 'mobile') muovendo = true; }, 60); }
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
  type Riga = { t: string; q?: string; on?: boolean; apre: { k: 'scatola' | 'oggetto'; id: string } };
  function elencoVano(vanoId: string): Riga[] {
    return [
      ...scatoleIn(vanoId).map((s) => {
        const den = oggettiIn({ scatolaId: s.id });
        return { t: `Scatola ${s.numero}${s.scritta ? ' · ' + s.scritta : ''}`, q: den.length ? `${den.length} cose` : 'vuota', apre: { k: 'scatola' as const, id: s.id },
          on: !!trovato && (trovato === s.id || den.some((o) => o.id === trovato)) };
      }),
      ...oggettiIn({ vanoId }).map((o) => ({ t: o.nome, q: qta(o).trim(), on: o.id === trovato, apre: { k: 'oggetto' as const, id: o.id } })),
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
        elenco: [...[...og].sort((x, y) => +(y.id === trovato) - +(x.id === trovato)).map((o) => ({ t: o.nome, q: qta(o).trim(), on: o.id === trovato, apre: { k: 'oggetto', id: o.id } }) as Riga),
          ...den.map((d) => ({ t: `Scatola ${d.numero}${d.scritta ? ' · ' + d.scritta : ''}`, q: `${oggettiIn({ scatolaId: d.id }).length} cose`, apre: { k: 'scatola' as const, id: d.id },
            on: d.id === trovato || oggettiIn({ scatolaId: d.id }).some((o) => o.id === trovato) }))],
        aiuto: spostamento ? 'Trascinala col dito per spostarla' : '',
      };
    }
    if (c.tipo === 'oggetto') {
      const o = ogg(c.id); if (!o) return null;
      const sc = scat(o.scatolaId), v = vano(sc ? sc.vanoId : o.vanoId), mm = mob(v?.mobileId);
      const dove = sc ? `Nella scatola ${sc.numero}` : mm ? (mm.tipo === 'pavimento' ? ((o.quota ?? 0) > 0 ? 'Appeso al muro' : 'A terra') : nomeMobile(mm)) : '';
      return { titolo: o.nome + qta(o), numero: undefined, fotoId: o.fotoId, sotto: [dove, o.note?.split('\n')[0]].filter(Boolean).join(' · '), pila: quanteSopra(o.id), elenco: [] as Riga[],
        aiuto: spostamento ? 'Trascinalo col dito per spostarlo' : '' };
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
      return { titolo: nomeMobile(mm), numero: undefined, fotoId: undefined, sotto: `${d.l}×${d.p}×${d.h} cm`, pila: 0, elenco: [] as Riga[], aiuto: spostamento && !S.modalitaSemplice ? 'I mobili non si trascinano: per spostarlo premi Sposta' : '' };
    }
    return null;
  });

  const piu90 = (r?: number) => (((r ?? 0) + 90) % 360) as 0 | 90 | 180 | 270;
  /** Gira (sull'asse verticale) o capovolgi scelto. */
  async function ruota(come: 'gira' | 'capovolgi') {
    const cosa = sel ?? nav.appunti;
    if (!cosa) return;
    try {
      if (cosa.tipo === 'mobile') { const mm = mob(cosa.id); if (mm) await salvaMobile({ ...mm, rotazione: piu90(mm.rotazione) }); }
      if (cosa.tipo === 'oggetto') {
        const o = ogg(cosa.id); if (!o) return;
        await salvaOggetto(come === 'gira' ? { ...o, rotazione: piu90(o.rotazione) || undefined } : { ...o, rotX: capovolto(o).rotX || undefined, rotZ: capovolto(o).rotZ || undefined });
      }
      // una scatola gira scambiando larghezza e profondità
      if (cosa.tipo === 'scatola') { const x = scat(cosa.id); if (x) await salvaScatolaEFigli({ ...x, larghezza: x.profondita ?? DIM_SCATOLA.p, profondita: x.larghezza ?? DIM_SCATOLA.l }); }
    } catch (err) { avvisa((err as Error).message); }
  }
  /** "Aggiungi" dal punto toccato su un piano (o, se non se n'è toccato uno, scegliendo dove). */
  function aggiungiQui(scatola: boolean) {
    menuPiu = false;
    if (vanoPannello) { apri({ k: scatola ? 'scatola' : 'oggetto', vanoId: vanoPannello, daMondo: true }); return; }
    if (sel?.tipo !== 'mobile' || !sel.qui) { sel = null; evidenzia(); modo = scatola ? 'nuovaScatola' : 'nuovoOggetto'; return; }
    fissaVicine();
    const w = scatola ? DIM_SCATOLA.l : 10;
    const posizione = { x: Math.max(0, Math.round(sel.qui.punto.x - w / 2)), profondita: Math.max(0, Math.round(sel.qui.punto.z - w / 2)) };
    apri({ k: scatola ? 'scatola' : 'oggetto', vanoId: sel.qui.vanoId, posizione, daMondo: true });
  }
  // ---- le azioni sulla cosa scelta: sempre le stesse quattro, sempre nello stesso ordine ----
  function apriSel() {
    if (!sel) return;
    if (sel.tipo === 'vano') apri({ k: 'elenco', vanoId: sel.id });
    else apri({ k: sel.tipo, id: sel.id });
  }
  function aggiungiSel() {
    if (sel?.tipo === 'scatola') apri({ k: 'scatola', id: sel.id, aggiungi: true });
    else if (sel?.tipo === 'vano') apri({ k: 'elenco', vanoId: sel.id, aggiungi: true });
    else menuPiu = true;
  }
  function spostaSel() { if (sel?.tipo === 'mobile') muovendo = true; else taglia(); }
  const azioni = $derived.by(() => {
    const t = sel?.tipo, m3 = t === 'mobile', fermo = m3 && S.modalitaSemplice;
    return [
      { t: 'Apri', i: 'apri', f: apriSel, si: !fermo },
      { t: 'Aggiungi', i: 'piu', f: aggiungiSel, si: t !== 'oggetto' },
      { t: 'Sposta', i: 'croce', f: spostaSel, si: t !== 'vano' && !fermo },
    ].filter((a) => a.si);
  });
  // girare e capovolgere: piccoli, senza scritta, accanto alle azioni
  const piccole = $derived([
    { t: 'Gira', i: 'gira', f: () => ruota('gira'), si: !!sel && sel.tipo !== 'vano' && !(sel.tipo === 'mobile' && S.modalitaSemplice) },
    { t: 'Capovolgi', i: 'corica', f: () => ruota('capovolgi'), si: sel?.tipo === 'oggetto' },
  ].filter((a) => a.si));
  const muovendoCosa = $derived((S.rev, nav.appunti ? { oggetto: nav.appunti.tipo === 'oggetto', pila: quanteSopra(nav.appunti.id) } : { oggetto: false, pila: 0 }));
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

  <!-- comandi a destra: icona e nome, sempre gli stessi -->
  <div class="lato">
    <button onclick={() => (cercaAperta = !cercaAperta)} class:attivo={cercaAperta} aria-label="Cerca in questo magazzino"><Icona n="cerca" s={19} /><small>Cerca</small></button>
    <button onclick={() => inquadraTutto()} aria-label="Vedi tutto" title="Ogni tocco cambia lato"><Icona n="magazzino" s={19} /><small>Tutto</small></button>
    {#if sel}<button onclick={() => sel && inquadra(sel.tipo === 'vano' ? (vano(sel.id)?.mobileId ?? '') : sel.id)} aria-label="Avvicinati"><Icona n="mirino" s={19} /><small>Vicino</small></button>{/if}
    {#if altri}{@render altri()}{/if}
    <button class:attivo={S.nascondi} onclick={() => { const su = !S.nascondi; setImpostazione('nascondi', su); avvisa(su ? 'Ciò che sta davanti sparisce' : 'Ciò che sta davanti resta trasparente'); }} aria-label="Nascondi ciò che sta davanti" aria-pressed={S.nascondi}><Icona n="occhio" s={19} /><small>Nascondi</small></button>
    <!-- trascinare col dito scatole e oggetti (mai i mobili): acceso = arancione -->
    <button class="interr3d" class:attivo={spostamento} onclick={() => { spostamento = !spostamento; }} aria-label="Trascina scatole e oggetti" aria-pressed={spostamento}><Icona n="mano" s={19} /><small>Trascina</small></button>
  </div>

  {#if menuPiu && !tagliata && modo === 'naviga' && !muovendo}
    <!-- Aggiungi: lo stesso riquadro dappertutto -->
    <div class="riquadro" role="dialog" aria-label="Aggiungi">
      <div class="testa"><div class="tt"><div class="t1">Aggiungi</div><div class="t2">{sel ? (info?.titolo ?? '') + (sel.tipo === 'mobile' && sel.qui ? ', dove hai toccato' : '') : 'Poi tocchi dove metterlo'}</div></div>
        <button class="chiudi" onclick={() => (menuPiu = false)} aria-label="Chiudi"><Icona n="x" s={20} /></button></div>
      <div class="azioni3d">
        <button onclick={() => aggiungiQui(false)}><Icona n="oggetto" s={22} /><span>Oggetto</span></button>
        <button onclick={() => aggiungiQui(true)}><Icona n="scatola" s={22} /><span>Scatola</span></button>
        {#if !sel && !S.modalitaSemplice}<button onclick={() => { menuPiu = false; apri({ k: 'mobile', magazzinoId, daMondo: true }); }}><Icona n="scaffale" s={22} /><span>Mobile</span></button>{/if}
      </div>
    </div>
  {:else if tagliata || (muovendo && info) || modo !== 'naviga'}
    <!-- mettere o spostare qualcosa: lo stesso riquadro per scatole, oggetti e mobili -->
    <div class="riquadro posa" role="status">
      <div class="testa"><div class="tt">
        <div class="t1">{tagliata ? 'Sposta: ' + tagliata : modo === 'nuovaScatola' ? 'Nuova scatola' : modo === 'nuovoOggetto' ? 'Nuovo oggetto' : 'Sposta: ' + info!.titolo}</div>
        <div class="t2 lungo" class:no={!!(tagliata && incollaStato.problema)}>{tagliata
          ? incollaStato.problema ?? (incollaStato.pronta ? (incollaStato.testo ?? 'Va bene qui?') + ' · puoi toccare un altro punto' : 'Trascinalo col dito, oppure tocca dove metterlo')
          : modo !== 'naviga' ? `Tocca dove metterl${modo === 'nuovaScatola' ? 'a' : 'o'}: un ripiano, il pavimento, un cassetto o una scatola` : 'Trascinalo col dito, oppure tocca dove metterlo'}</div>
      </div></div>
      {#if tagliata && muovendoCosa.pila}
        <label class="interr"><span>{muovendoCosa.pila === 1 ? 'Anche quella sopra' : `Anche le ${muovendoCosa.pila} sopra`}</span><input type="checkbox" class="interruttore" bind:checked={conPila} onchange={() => annullaIncolla(false)} /></label>
      {/if}
      <div class="riga-p">
        {#if modo === 'naviga'}<button onclick={() => ruota('gira')}><Icona n="gira" s={18} /> Gira</button>{/if}
        {#if tagliata && muovendoCosa.oggetto}<button onclick={() => ruota('capovolgi')}><Icona n="corica" s={18} /> Capovolgi</button>{/if}
        {#if tagliata && incollaStato.dentro}<button onclick={() => confermaIncolla(true)}>Dentro la {incollaStato.dentro.numero}</button>{/if}
        {#if tagliata || modo !== 'naviga'}<button onclick={() => { if (tagliata) lasciaDov(); else modo = 'naviga'; }}>Annulla</button>{/if}
        {#if tagliata && incollaStato.pronta && !incollaStato.problema}<button class="ok" onclick={() => confermaIncolla()}>Metti qui</button>{/if}
        {#if muovendo && !tagliata}<button class="ok" onclick={() => (muovendo = false)}>Fatto</button>{/if}
      </div>
    </div>
  {:else if info && sel && !trascinando}
    <!-- la cosa scelta: in alto cos'è, sotto cosa contiene, poi le azioni (sempre le stesse) -->
    <div class="riquadro barra3d">
      <div class="testa">
        {#if info.numero != null}<div class="num" aria-hidden="true">{info.numero}</div>
        {:else if info.fotoId}<span class="fotino"><Foto id={info.fotoId} alt="" /></span>{/if}
        <div class="tt">
          <div class="t1">{info.titolo}</div>
          {#if info.sotto}<div class="t2">{info.sotto}</div>{/if}
        </div>
        <button class="chiudi" onclick={chiudiSel} aria-label="Chiudi"><Icona n="x" s={20} /></button>
      </div>
      {#if info.elenco.length}
        <div class="righe" class:lunga={info.elenco.length > 3}>
          {#each [...info.elenco.filter((r) => r.on), ...info.elenco.filter((r) => !r.on)] as r}
            <button class="riga" class:on={r.on} onclick={() => apri(r.apre)}><span>{r.t}</span>{#if r.q}<b>{r.q}</b>{/if}</button>
          {/each}
        </div>
      {/if}
      <div class="azioni3d">
        {#each azioni as a (a.t)}<button onclick={a.f}><Icona n={a.i} s={22} /><span>{a.t}</span></button>{/each}
        {#if piccole.length}<div class="piccole">{#each piccole as a (a.t)}<button onclick={a.f} aria-label={a.t} title={a.t}><Icona n={a.i} s={20} /></button>{/each}</div>{/if}
      </div>
      {#if spostamento && (info.pila || info.aiuto)}
        {#if info.pila}<label class="interr"><span>{info.pila === 1 ? 'Sposta anche quella sopra' : `Sposta anche le ${info.pila} sopra`}</span><input type="checkbox" class="interruttore" bind:checked={conPila} /></label>
        {:else}<div class="aiuto-barra">{info.aiuto}</div>{/if}
      {/if}
    </div>
  {:else if !sel && !trascinando}
    {#if spostamento}<div class="aiuto acceso"><b>Trascina è acceso.</b> Tocca una scatola o un oggetto, poi trascinalo. I mobili restano fermi.</div>
    {:else}<div class="aiuto" class:via={!aiutoVisibile}>Un dito: gira · Due dita: zoom e sposta · Tocca una cosa per aprirla o spostarla</div>{/if}
    <button class="fab" onclick={() => (menuPiu = true)} aria-label="Aggiungi"><Icona n="piu" s={28} /></button>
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
  .cerca3d { position: absolute; top: var(--alto); left: 12px; right: 70px; z-index: 5; }
  .campo3d, .riquadro, .risultati, .aiuto { background: var(--glass); -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); border: 1px solid var(--glass-line); }
  .campo3d { display: flex; align-items: center; gap: 6px; border-radius: 16px; padding: 4px 8px 4px 12px; box-shadow: 0 6px 20px rgba(0,0,0,.12); color: var(--ink2); }
  .campo3d input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 17px; padding: 8px 0; color: var(--ink); }
  .campo3d input::-webkit-search-cancel-button { display: none; }
  .campo3d .x { border: 0; background: none; width: 36px; height: 36px; display: grid; place-items: center; color: var(--ink2); }
  .risultati { margin-top: 6px; border-radius: 16px; box-shadow: var(--shadow-alta); overflow: hidden; }
  .risultati button { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 11px 14px; border-top: 1px solid var(--line); color: var(--ink); }
  .risultati button:first-child { border-top: 0; }
  .risultati b { display: block; font-size: 16px; font-weight: 600; }
  .risultati span { font-size: 13px; color: var(--ink2); }
  .lato { position: absolute; top: var(--alto); right: 10px; display: flex; flex-direction: column; gap: 6px; z-index: 3; }
  .lato :global(button) { width: 54px; height: 47px; padding: 0; border-radius: 15px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; color: var(--ink); background: var(--glass); -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4); border: 1px solid var(--glass-line); box-shadow: 0 6px 20px rgba(0,0,0,.12); }
  .lato :global(small) { font-size: 10.5px; font-weight: 600; line-height: 1.1; }
  .lato :global(button.attivo) { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
  .fab { position: absolute; right: 12px; bottom: var(--basso); z-index: 4; width: 56px; height: 56px; border-radius: 50%; border: 0; background: var(--accent); color: var(--accent-ink); box-shadow: 0 10px 24px rgba(0,0,0,.22); display: grid; place-items: center; }
  .riquadro { position: absolute; left: 10px; right: 10px; bottom: var(--basso); z-index: 5; border-radius: 26px; padding: 14px 16px; box-shadow: var(--shadow-alta); color: var(--ink); }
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
  .righe { max-height: 147px; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
  .righe.lunga { mask-image: linear-gradient(#000 calc(100% - 14px), #0008); -webkit-mask-image: linear-gradient(#000 calc(100% - 14px), #0008); }
  .riga { flex: none; min-height: 0; height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 8px; justify-content: space-between; border: 0; background: none; color: var(--ink); font: inherit; font-size: 16px; text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--line); }
  .riga span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .riga b { flex: none; font-weight: 600; color: var(--ink2); font-size: 14px; }
  .riga.on { background: var(--accent-soft); font-weight: 700; }
  /* le azioni: tutte uguali, icona sopra e nome sotto */
  .azioni3d { display: flex; gap: 8px; margin-top: 12px; }
  .azioni3d button { flex: 1; min-width: 0; border: 0; background: var(--card); color: var(--ink); border-radius: 15px; padding: 9px 4px 8px; display: flex; flex-direction: column; align-items: center; gap: 3px; font-weight: 600; font-size: 13.5px; }
  .azioni3d button :global(svg) { color: var(--accent-text); }
  .azioni3d button:active, .riga-p button:active { background: var(--accent-soft); }
  .piccole { flex: none; display: flex; gap: 6px; }
  .azioni3d .piccole button { flex: none; width: 42px; padding: 0; justify-content: center; }
  .riga-p { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .riga-p button { flex: 1 1 auto; border: 0; background: var(--card); color: var(--ink); border-radius: 14px; padding: 12px 12px; font-weight: 600; font-size: 15px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; }
  .riga-p button.ok { background: var(--accent); color: var(--accent-ink); }
  .posa { border-color: color-mix(in srgb, var(--accent) 60%, transparent); }
  .t2.lungo { white-space: normal; font-size: 14px; }
  .t2.no { color: var(--danger); font-weight: 600; }
  .riquadro .interr { margin: 8px 0 0; min-height: 40px; font-size: 15px; }
  .aiuto.via { opacity: 0; }
  .aiuto.acceso { color: var(--ink); border-color: color-mix(in srgb, var(--accent) 60%, transparent); }
  .aiuto-barra { margin-top: 10px; font-size: 13px; color: var(--ink2); }
  .niente { padding: 12px 14px; color: var(--ink2); font-size: 15px; }
  .aiuto { position: absolute; left: 12px; right: 80px; bottom: var(--basso); z-index: 2; font-size: 12.5px; transition: opacity .6s; color: var(--ink2); border-radius: 12px; padding: 7px 11px; pointer-events: none; }
</style>
