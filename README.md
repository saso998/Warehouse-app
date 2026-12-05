# Magazzini – Dove si trova?

App web installabile (PWA) per ritrovare oggetti in più magazzini. Questa è la **fase 1** del documento di progetto: dati, liste, ricerca e backup, ancora senza 3D.

## Cosa fa già

- Magazzini → mobili (scaffale, cassettiera, armadio, tavolo, pannello, zona) → vani generati in automatico (ripiani, cassetti) → scatole → oggetti.
- Scatole numerate in modo unico in tutti i magazzini (proposto il primo numero libero), con scritta, forma, materiale, misure, categoria e foto. Una scatola può stare dentro un'altra.
- Oggetti con quantità, foto, parole chiave, note; possono stare in una scatola o direttamente in un vano.
- **Ricerca** istantanea su tutto: tollera errori di battitura ("trapamo" trova "Trapano"), ignora gli accenti, cerca anche nelle parole chiave; un numero da solo apre la scatola con quel numero. **Ricerca vocale** con il microfono ("dov'è il trapano?").
- **Sposta** oggetti e scatole (anche con "dentro la scatola numero…") e **prestiti**. La quantità degli oggetti è facoltativa.
- **Backup** su file (con le foto) e **ripristino**: serve anche per passare i dati da un telefono all'altro.
- **Disegni per orientarsi**: pianta del magazzino (con l'ingresso e i mobili trascinabili, "Sposta mobili") e vista frontale di ogni mobile (scaffale, cassettiera, armadio, tavolo, pannello, zona) con ripiani, cassetti e scatole toccabili. La ricerca mostra subito i due disegni con il mobile e la scatola evidenziati; anche i moduli di creazione mostrano dove finirà la nuova scatola o il nuovo mobile.
- Funziona offline; il tasto indietro di Android chiude i fogli e torna alla schermata precedente.
- **Modalità semplice** (in Altro) per nascondere la creazione di magazzini e mobili.

## Avvio in sviluppo

```bash
npm install
npm run dev          # apre su http://localhost:5173
npm run dev -- --host  # per provarla dal telefono nella stessa rete Wi-Fi
```

## Build

```bash
npm run build            # PWA completa in dist/ (con funzionamento offline)
npm run build:anteprima  # un solo file dist-anteprima/index.html, senza offline
npm run check            # controllo dei tipi
```

## Metterla sul telefono di tuo padre

La PWA va servita via **HTTPS** una volta sola; dopo funziona offline e i dati restano sul telefono.

1. Pubblica la cartella `dist/` su un hosting statico gratuito, ad esempio **GitHub Pages**: crea un repository, carica il contenuto di `dist/` (o usa una GitHub Action che fa `npm run build`) e attiva Pages nelle impostazioni.
2. Apri l'indirizzo con **Chrome** sul telefono Android → menu ⋮ → **Installa app** / **Aggiungi a schermata Home**.
3. Gli aggiornamenti arrivano da soli: quando pubblichi una nuova versione, l'app si aggiorna alla riapertura.

> Importante: i dati vivono nel browser del telefono. Non cancellare i "dati del sito" di Chrome e fai backup regolari (l'app lo ricorda ogni 7 giorni).

## Struttura del codice

```
src/
  lib/
    types.ts          modello dei dati (Magazzino, Mobile, Vano, Scatola, Oggetto, …)
    store.svelte.ts   database locale (Dexie/IndexedDB), stato in memoria, tutte le operazioni
    ricerca.ts        indice di ricerca (MiniSearch) con tolleranza agli errori
    nav.svelte.ts     navigazione a pila + tasto indietro + fogli + avvisi
  pagine/             una schermata per tipo (Cerca, Esplora, Magazzino, Mobile, Vano, Scatola, Oggetto, Altro…)
  fogli/              moduli a comparsa (nuovo/modifica, Sposta, Prestito)
  components/         pezzi riutilizzabili (Barra, Foto, Percorso cliccabile, righe…)
```

Regole principali (in `store.svelte.ts`):

- I **vani** non si creano a mano: derivano da tipo e numero di ripiani/cassetti del mobile. Ridurre i ripiani è permesso solo se quelli tolti sono vuoti.
- Non si elimina niente che abbia ancora contenuto: prima si sposta.
- Posizione dei mobili in pianta: `Mobile.x`, `y` (cm, centro) e `rotazione` (0 = il davanti guarda verso il basso). Misure mancanti → valori tipici per tipo (`dimMobile`).
- Scatole sul ripiano: disposte da sinistra in ordine di numero (`layoutVano`); `Scatola.posizione` (x, profondità, sopra a) servirà al trascinamento e alle file dietro.
- I disegni sono in `components/Pianta.svelte` e `components/Fronte.svelte` (SVG): la grafica 3D li sostituirà senza cambiare i dati.

## Prossime fasi (dal documento di progetto)

2. Pianta più completa (forme non rettangolari, muri interni, finestre) + mappa 3D con Three.js.
3. Scatole trascinabili sul ripiano, file davanti/dietro, pile, scaffali uniti in file.
4. Gestione: annulla e cestino, spazi liberi.
5. Grafica realistica.
6. Rifinitura con tuo padre.

## Tecnologie

Svelte 5 · TypeScript · Vite · Dexie (IndexedDB) · MiniSearch · vite-plugin-pwa
