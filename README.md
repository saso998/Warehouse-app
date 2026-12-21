# Magazzini – Dove si trova?

App web installabile (PWA) per ritrovare oggetti in più magazzini. Tutto si fa dalla mappa 3D: cercare, aggiungere, spostare. I dati restano sul telefono (backup su file).

## Cosa fa già

### Novità: catalogo di oggetti, niente più "elementi"
- **Un solo modo per le cose a terra.** Gli "elementi" (pilastri, muri, caldaia, auto, bici, botti, damigiane…) ora sono oggetti come gli altri: si aggiungono con **+ → Oggetto**, si spostano trascinandoli (con ✥ acceso), si girano e coricano dalla barra. Quelli già inseriti vengono convertiti da soli, nello stesso punto e con le stesse misure (anche dai backup vecchi).
- **Catalogo di 190+ oggetti con la loro forma**, in 8 categorie: orto e giardino (vanga, badile, zappa, rastrelli, forche, falce, cesoie, annaffiatoio, irroratori, avvolgitubo, tubo arrotolato, ala gocciolante, carriola, vasi, canne, reti…), macchine a motore (tosaerba, trattorino, motozappa, motocoltivatore, decespugliatore, motosega, soffiatore, biotrituratore, idropulitrice, generatore, compressore, betoniera, spaccalegna…), campagna e cantina (balle e rotoballe, mangiatoie, damigiane, botti, tini, torchio, fusti, taniche, cisternette, bancali, legna…), garage e officina (gomme e pile di gomme, cerchi, cric, cassette e carrelli attrezzi, trapani, morse, estintore, bombole, scale, prolunghe, latte di vernice…), veicoli, casa e pulizie (aspirapolvere a bidone, scope, mocio, secchi, rotoli di carta da cucina, carta igienica, acqua, stufette, valigie, sedie, materassi…), sport e tempo libero, impianti e struttura.
- **Si ridimensiona tutto**, anche una sola misura (es. solo la lunghezza di una scala): il modello si stira per avere proprio quelle misure. Le **forme base** restano per tutto ciò che non è nel catalogo.
- Nel modulo dell'oggetto: campo di ricerca nel catalogo (cerca anche per sinonimi: "rasaerba", "scottex", "pneumatico"…), categorie a scorrimento, misure tipiche già compilate, nome proposto. Le cose appese al muro (caldaia, quadro elettrico, contatore, boiler) hanno l'altezza da terra.
- **"Compare nella ricerca"**: ogni oggetto ha l'interruttore. Impianti e struttura (caldaia, pilastri, muri, tubi, quadro elettrico…) partono spenti: si vedono nel 3D ma non escono cercando. Il tipo del catalogo aiuta la ricerca: "tosaerba" trova anche "Honda HRX".
- Gli oggetti grandi a terra (auto, frigorifero, trattorino…) diventano trasparenti come i mobili quando coprono la vista, e si vedono nella pianta 2D (tratteggiati se appesi al muro).
- Nuovo magazzino d'esempio **Rimessa** (9×6 m): attrezzi appoggiati al muro, macchine, tubi arrotolati impilati, damigiane, fieno, cassette impilate, caldaia e quadro elettrico.
- Per vedere tutti i modelli: `npx vite` e poi `/strumenti/vetrina.html` (anche `?cat=orto` o `?k=tosaerba,zappa`).

### Esempi per il debug
Oltre a Capannone e Cantina ci sono cinque magazzini (si rigenerano con `python3 strumenti/genera_esempi.py`):
- **Garage** (6×3,5 m): auto, basculante, 4 gomme impilate (oggetti su oggetti), pila di 3 scatole a terra con un casco in cima, sacchi di pellet impilati.
- **Soffitta** (soffitto a 1,90 m): armadio con scatole "sopra" quasi al soffitto, cassettiera con i cassetti pieni (elenco), valigie, scatola dentro scatola, file di scatole a terra.
- **Officina** (8×6 m): muro interno e pilastri (trasparenze), banco a 2 piani con pile miste (scatola su oggetto, oggetto su scatola), pannello forato pieno, scaffale di legno col cappello e sacchi sopra, cassettiera alta con 8 cassetti, zona con fusti, bidoni, botte e barattolo, cassette impilate a terra.
- **Deposito** (15×10 m): prova di carico, 8 scaffaloni pieni (~250 scatole di ogni tipo) e 4 pallet con sacchi.
- **Rimessa** (9×6 m): orto e campagna, tutto dal catalogo.

### Correzioni: muri e scaffali
- **Muri da fuori**: ora si vede davvero attraverso. Prima il muro risultava trasparente "nei dati" ma il motore grafico lo disegnava ancora pieno (bisognava ricompilare il materiale quando passa da pieno a trasparente). C'è una prova automatica che confronta l'immagine con e senza il muro, da tutti e quattro i lati.
- **Toccando un mobile** la telecamera torna a portarsi davanti a lui (come prima).
- Il nome di un mobile è "Tipo · nome" (es. "Scaffale · lungo il muro").

### Novità: trasparenze chiare, interruttore dello spostamento, colori unici
- **Muri**: diventano trasparenti quando la telecamera è fuori dalla stanza da quel lato (a qualunque altezza, anche dagli angoli). Da dentro restano pieni.
- **Mobili ed elementi**: diventano un "fantasma" leggero solo se stanno proprio tra la telecamera e il punto guardato. Quelli in primo piano che non coprono niente restano pieni.
- **Interruttore ✥ "Spostamento"** a destra: solo quando è acceso (arancione) scatole e oggetti si trascinano col dito. Spento, il dito gira soltanto la vista.
- **Colori**: una sola tavolozza (con "Auto") uguale per scatole, oggetti, mobili ed elementi.
- **Sacchi**: materiali semplificati, solo "Tela" e "Plastica".

### Novità: materiali veri, cartellini ovunque, oggetti impilabili
- **Ogni forma col suo materiale** (a grandi linee): scatola di cartone (nastro), di plastica con coperchio, trasparente, di legno a tavole, di metallo con angolari; **cassetta** aperta a listelli di legno, a griglia di plastica, a rete metallica o vassoio di cartone; **cilindro** come fusto di cartone, secchio/bidone, barattolo trasparente, fusto di metallo con nervature o botte di legno; **valigetta** con maniglia, chiusure e giunto (plastica, alluminio, legno).
- **Sacchi**: di carta, tela/juta o rafia di plastica (un sacco "di cartone" non esiste: il modulo propone solo i materiali adatti alla forma). Forme tonde lisce, legate in cima, senza punte.
- **Cartellino di carta ovunque**: numero e scritta stanno sempre su un cartellino davanti, uguale per tutti i contenitori; niente più numeri dipinti su alcune scatole.
- **Oggetti**: si sceglie il colore; si possono impilare sopra scatole e altri oggetti (e le scatole sopra gli oggetti, se piatti), e mettere a terra. Sopra una sfera o un cono non si impila niente.
- **Trasparenze** guardando tutto il magazzino: diventa trasparente ciò che copre una larga parte della vista, non solo il centro.
- Corretto: due scatole senza posto su un ripiano pieno potevano finire una dentro l'altra.

### Come si usa (dopo la revisione completa)
- **Tre sezioni**: *Cerca* (scrivi o detta cosa cerchi: un tocco e lo vedi nel 3D), *Magazzini* (entri nella mappa 3D di ognuno), *Altro* (backup, aspetto, esempi).
- **Niente più "Scaffale A, 3° ripiano"**: esiste solo il posto nel 3D. La ricerca dice al massimo "Capannone · nella scatola 12" (o "in un cassetto") e porta lì.
- **Nel 3D** si tocca per scegliere:
  - una **scatola** o un **oggetto**: una volta scelti, si **trascinano col dito** dove si vuole (ripiani, piani, a terra, sopra un'altra scatola). Le pile si spostano **tutte insieme** ("Sposta anche quelle sopra", si può togliere).
  - un **mobile**: toccandone la struttura o lo spazio di un ripiano. Se si tocca un ripiano compaiono "+ Scatola qui" / "+ Oggetto qui". Per spostare un mobile serve "Muovi" (è grande: niente spostamenti per sbaglio).
  - un **cassetto**: si apre e mostra l'elenco di ciò che contiene.
- **A terra**: scatole, sacchi e oggetti si possono mettere sul pavimento (mai dentro un mobile o un elemento).
- **Oggetti**: "Gira" (90° sull'asse verticale) e "Corica" (in piedi → coricato in avanti → sul fianco).
- **Sacchi**: tela pulita e un cartellino di carta appoggiato sopra con numero e scritta.
- **Spostare lontano o in un altro magazzino**: "Sposta" (forbici) e poi si tocca dove metterlo: un piano, il pavimento, un cassetto, o una scatola (un oggetto ci va dentro; una scatola sopra, oppure "Dentro").
- **Tolte** le pagine di mobili, ripiani, scatole e oggetti e il foglio "Sposta" a menu: tutto passa dal 3D e da pochi fogli (contenuto della scatola, elenco del cassetto, modifica).
- **Niente lettere** sopra i mobili: ogni mobile ha un nome facoltativo (es. "Scaffale degli attrezzi").

### Novità: forme base, sacchi, cassetti a elenco
- **Oggetti**: niente più forme indovinate dal nome. Si sceglie una forma base (cubo, rettangolare, cilindro, sfera, ovale, cono) e si scrivono le misure in cm. Senza indicazioni l'oggetto è un cubetto grigio di 10 cm e il modulo suggerisce di completarlo.
- **Sacchi**: "È un sacco" vale sia per gli oggetti sia per le scatole, con qualunque forma. Nel 3D il sacco ha una superficie morbida e ondulata con trama di tela, e resta dentro le sue misure.
- **Scatole tonde**: la forma "Tonda (cilindro)" ora si vede davvero cilindrica, con numero e scritta che girano intorno.
- **Cassetti**: niente modellazione dentro. Basta l'elenco: gli oggetti e le scatole con quello che contengono.
- **Finestre**: niente più sfarfallio ruotando. I muri pieni sono opachi, quindi il vetro si disegna sempre dopo, e le cornici non hanno più facce sovrapposte al muro.

### Novità: mappa a tutto schermo, oggetti con forme vere
- **Il magazzino è solo la mappa 3D, a tutto schermo**: niente più elenchi sotto e niente scorrimento. In alto, piccoli: indietro, nome, pianta 2D (si apre in un riquadro sopra la mappa) e modifica della stanza. A destra: cerca (l'icona apre la casella), vedi tutto, avvicinati, sposta scatole. In basso: il "+" e la barra delle sezioni. Il suggerimento sparisce da solo dopo qualche secondo.
- **Oggetti con forme riconoscibili** invece dei cilindri: bottiglia, barattolo, tanica, rotolo/cavo, attrezzo, sacco, libri, palla, secchio, lampada, oggetto piccolo. La forma si indovina dal nome (es. "Trapano" → attrezzo, "Vernice" → barattolo) o si sceglie nella scheda dell'oggetto ("Com'è fatto").
- **Trasparenze**: un mobile diventa trasparente solo se sta nella metà della linea verso la telecamera e non vicino al punto guardato (prima uno scaffale con il punto guardato appena dietro spariva).
- **Le vicine non si spostano più**: entrando in una modalità di spostamento (Muovi, Sposta scatole, Taglia, nuova scatola) le scatole messe "in automatico" vengono fissate dove sono.

### Novità: scatole realistiche
- Le scatole di cartone hanno fibre, bordi consumati, nastro da pacchi (sul coperchio e giù sul davanti), la fessura tra i lembi e angoli arrotondati; il colore del cartone varia un po' da una scatola all'altra.
- Numero e scritta sono **a stencil** (vernice spray con mascherina, font Allerta Stencil incluso nell'app, quindi anche offline) sul davanti, e il numero più piccolo sui fianchi.
- Plastica, legno e metallo restano del loro colore, con la stessa scritta (chiara sui colori scuri).
- Prove di realismo e di stili delle scritte in `proto/` (pagine Three.js separate, non fanno parte dell'app).

### Novità: trasparenze mirate, spazio sopra i mobili
- **Trasparenze solo dove servono**: diventa trasparente un mobile (o elemento) solo se attraversa davvero la linea tra la telecamera e il punto guardato (più quattro linee vicine), o se la telecamera ci è dentro. Quello che si vede di lato o dietro resta pieno.
- **Sopra i mobili**: armadi, cassettiere e scaffali con cappello hanno un nuovo posto "Sopra" (vano `sopra`), con spazio fino al soffitto. L'ultimo ripiano degli scaffali aperti (metallici) e delle mensole arriva anche lui fino al soffitto; il piano dei tavoli pure. I vani mancanti si creano da soli all'avvio.
- **Modalità sposta discreta**: un'etichetta piccola in basso ("Tocca una scatola, poi trascinala", forbici per tagliare, Fatto) invece del riquadro grande. Icona a frecce in croce.

### Novità: nuova grafica, taglia e incolla
- **Grafica stile Apple** con tema **chiaro, scuro o automatico** (Altro → Aspetto): font di sistema, schede morbide, barra delle sezioni che galleggia, comandi del 3D in "vetro". I colori sono variabili CSS in `app.css` (`:root` chiaro, `[data-tema=scuro]` e `prefers-color-scheme` per il buio).
- **Pagina iniziale** = ricerca: titolo grande, casella, i magazzini con una piccola pianta e i conteggi (niente cronologia).
- **Magazzino**: sotto il 3D la struttura a livelli — Stanza › Mobili › Altre cose — con "+ Mobile" e "+ Elemento".
- **Nuova scatola**: scritta e "cosa contiene" (ogni voce diventa un oggetto, con la quantità se scritta: "3 lampadine"); numero, foto, misure, forma e note in "Foto, misure, forma e altro". Niente percorsi o disegni del ripiano.
- **Contenuto scatola**: foto, misure e note in "Dettagli", chiusi.
- **Impilare**: la scatola sopra un'altra scorre (spostamento dx/dz salvato rispetto al centro di quella sotto, max 5 cm di sporgenza); la scelta "sopra" si fa col piano superiore della scatola, con margine più largo se ci si è già sopra.
- **Mai fuori vista**: la sagoma non va su ripiani che contengono la telecamera o in punti fuori dallo schermo.
- **Trasparenze su tutto**: ogni pezzo (montanti, ripiani, scatole, oggetti, elementi) tra la telecamera e ciò che si guarda.
- **Caduta più visibile**: la scatola sopra resta un attimo sospesa, cade, rimbalza e si schiaccia un po'.
- **✂ Taglia e incolla**: scegli una scatola o un oggetto → Taglia; ti muovi liberamente (anche in un altro magazzino), tocchi il posto, vedi l'anteprima e premi "Metti qui". Stesse regole del trascinamento.

### Novità: spostare senza sbagli
- **Sposta scatole**: si sceglie la scatola con un tocco e poi la si trascina; partendo da una scatola non scelta (o dal vuoto) la scena gira e basta, così ruotando la vista non si sposta niente per sbaglio.
- **Si sposta una scatola sola**: quelle appoggiate sopra restano e cadono, con una breve animazione, nel posto lasciato libero (centrate).
- **Impilare**: sopra una scatola si resta finché il dito la tocca (anche sulla parte alta del davanti), quindi si può far scorrere la sagoma sopra senza sfarfallii.
- Corretto: dopo uno spostamento le trasparenze (mobili davanti a ciò che si guarda) a volte smettevano di aggiornarsi.

### Novità: niente sovrapposizioni, "Sposta scatole"
- **Mai due scatole nello stesso posto**: trascinando, la sagoma si ferma nel posto libero più vicino al dito (stesso ripiano, entro ~80 cm, preferendo non sporgere). Se non c'è posto diventa rossa e lasciandola compare "Qui non c'è spazio libero". Vale anche per le pile, che non possono toccare le scatole vicine. Anche le scatole senza posizione si dispongono senza sovrapporsi (prima fila, poi più dietro).
- **Pulsante "Sposta scatole"** (a destra nel 3D): finché è attivo, ogni scatola od oggetto si trascina direttamente col dito, una dopo l'altra; partendo dal vuoto la scena gira come sempre. "Fatto" lo chiude.
- **Due dita mentre si sposta**: con "Muovi" o "Sposta scatole" attivi, il pizzico e il trascinamento a due dita zoomano e spostano la vista (prima giravano soltanto).
- Con "Muovi", toccare una scatola (anche sul davanti) prova a impilarci sopra.

### Novità: impilare con le misure vere, trascinamento fluido
- **Rotazione**: verso orizzontale e verticale separati (Altro → impostazioni). Di default il verticale non è più invertito.
- **Niente scatole schiacciate**: ogni scatola si disegna con le sue misure. Si può impilare solo se la pila ci sta in altezza fino al ripiano sopra e se la scatola sopra non è più grande di quella sotto (al massimo 5 cm di sporgenza per lato, anche girata). Lo stesso vale per i ripiani: una scatola (con quelle sopra) più alta dello spazio non si può mettere. La sagoma diventa rossa e lasciandola compare il motivo (es. "sopra restano 12 cm, ne servono 30").
- **Trascinamento fluido**: ogni ripiano è un "volume" e vince il primo che il dito attraversa; sopra montanti o tra due scaffali si resta sul ripiano attuale; i bersagli si calcolano una volta e il movimento si elabora una volta per fotogramma, con la sagoma che segue in modo morbido.

### Novità: telecamera stabile e "Muovi"
- **Telecamera**: si torna alla vista da fuori, ma più tranquilla. Un dito gira attorno al punto guardato senza cambiare altezza (rotazione lenta); due dita zoomano e spostano sul pavimento, sempre alla stessa altezza; il punto guardato non esce mai dal magazzino e la telecamera non va sotto il pavimento. Tocco sul pavimento: ci si sposta lì e si torna a un'altezza comoda. "Vedi tutto" gira attorno al magazzino da quattro lati.
- **Niente più cose davanti**: a ogni movimento, mobili ed elementi tra la telecamera e il punto guardato diventano trasparenti (anche i muri dal lato della telecamera).
- **Muovi**: toccare un elemento lo seleziona e basta. Per spostarlo si preme "Muovi": allora il dito (partendo da qualunque punto) lo trascina, oppure si tocca dove metterlo; "Fatto" chiude. Durante lo spostamento la sagoma arancione è sempre visibile, anche dietro altri mobili, e la scena non gira.
- Negli esempi i mobili lungo i muri laterali ora guardano verso la stanza.

### Contenuto delle scatole e ricerca verso il 3D
- **Inquadrature pronte**: tocca la lettera di un mobile → scaffali, armadi, cassettiere e mensole si vedono di fronte e interi; tavoli e zone da un angolo, dall'alto.
- **Aprire una scatola** mostra solo il contenuto: numero grande, scritta, foto, elenco chiaro con quantità e prestiti, e un campo per aggiungere al volo ("3 lampadine", "viti x 20"). Niente "si trova in": si vede nel 3D. Modificare un oggetto dal contenuto torna al contenuto.
- **La ricerca porta dritta al 3D**, già inquadrato; se cerchi un oggetto dentro una scatola, nella barra è evidenziato.
- **Elementi inclinati**: oltre a girare, si possono ribaltare e mettere sul fianco (es. bici appesa in verticale); la pianta usa l'ingombro reale.
- Corretto: "Vedi in 3D" da una scatola mostrava un punto fuori dal magazzino.

### 7 dicembre: il 3D al centro
- La pagina di ogni magazzino è il **mondo 3D** (`components/Mondo.svelte`), ora in prima persona (verso della rotazione invertibile in Altro).
- **Tocca** per selezionare una scatola, un oggetto, un ripiano, un cassetto (si apre), un mobile o un elemento: in basso compare una barra con le azioni.
- **Trascina ciò che è selezionato**: le scatole si spostano sui ripiani (anche di altri mobili) o sopra un'altra scatola per impilarle, con un'anteprima arancione (verde = impila, rossa = troppo alta); mobili ed elementi si spostano sul pavimento. In alternativa "Sposta qui…" e poi un tocco sul punto di arrivo.
- **Aggiungere dal 3D**: tocca un ripiano → "Scatola qui"; oppure "+" → Scatola/Oggetto e tocca dove metterla. Mobili ed elementi nuovi vengono selezionati appena creati.
- **Cerca dentro il 3D**: la telecamera vola sull'elemento trovato; i mobili che coprono la vista diventano trasparenti.
- Le misure restano nei moduli dedicati (Misure / Modifica); pianta 2D ed elenco sono ancora disponibili sotto il 3D.

### Novità (5 dicembre, seconda parte)
- **Scatole e oggetti al loro posto**: in ogni ripiano c'è la vista dall'alto; con "Sistema" si trascinano scatole e oggetti a destra/sinistra e avanti/indietro, e lasciandone una sopra un'altra si impilano. Con i fianchi aperti il ripiano continua nelle colonne accanto e le scatole possono stare a cavallo. Nella vista frontale le file dietro sono più chiare; "Vedi dietro" rende trasparenti quelle davanti. Anche il 3D rispetta posizioni e pile.
- **Editor a passi**: mobile (Tipo → Misure → Interno → Posizione) con i modelli disegnati, contatori per colonne/ripiani/cassetti e pallini da trascinare sul disegno per regolare piani e divisori; magazzino (Misure → Porte e finestre → Aspetto) dove si tocca un muro per aggiungere una porta e la si trascina per spostarla.
- **Esempi**: "Prova con un esempio" carica un capannone e una cantina (nell'anteprima si caricano da soli).

### Novità di questa versione
- **Mobili componibili**: si parte da un modello (scaffale metallico, scaffalatura a più campate, libreria, cassettiera, carrello attrezzi, armadi, pensile, mensola, tavolo, pannello, zona) e si regola tutto: colonne con la loro larghezza, ripiani e cassetti uno per uno con la loro altezza, ante (battente, scorrevoli, a ribalta), piedi/zoccolo, spessore dei piani, fianchi aperti o chiusi, schienale, altezza da terra per mensole e pensili. L'anteprima mostra le misure; si tocca un ripiano per modificarlo.
- **Editor del magazzino**: larghezza, profondità, altezza del soffitto, pavimento e muri; porte (legno, metallo, vetri, scorrevole), saracinesche, basculanti, portoni, varchi e finestre con muro, distanza dall'angolo, larghezza, altezza e altezza da terra, con la vista del muro in scala e i controlli (fuori dal muro, più alta del soffitto, sovrapposte).
- **Elementi del posto** che non contengono niente: pilastri, muri interni, gradini, scale, caldaia, quadro elettrico, termosifoni, lavatrice, frigo, congelatore, lavandino, tubi, auto, moto, bici, botti, damigiane…
- **Vista 3D** (Three.js, caricata solo quando serve): si ruota con un dito e si zooma con due, i muri dal lato della telecamera diventano trasparenti, si tocca un mobile o una scatola per aprirli. È nella pagina del magazzino, nei risultati di ricerca (pulsante 3D) e negli editor ("Controlla in 3D").

### Base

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

## Metterla sui telefoni

Il repository GitHub fa tutto da solo a ogni modifica (cartella `.github/workflows/`):

- **Sito** (`sito.yml`): l'app va online su `https://<utente>.github.io/<repository>/`.
  Una volta sola: *Settings → Pages → Source: GitHub Actions*.
- **APK Android** (`apk.yml`): l'app Android compilata finisce tra le *Releases*.
  Link fisso all'ultima versione: `https://github.com/<utente>/<repository>/releases/latest/download/Magazzini.apk`.

**Android (APK).** Apri il link dell'APK sul telefono, tocca il file scaricato, consenti "Installa app sconosciute" per il browser o per l'app File, e se Play Protect avvisa tocca *Installa comunque*. Per aggiornare si installa il nuovo APK sopra: i dati restano, perché la firma è sempre la stessa (`android/magazzini.keystore`). La chiave è nel repository per semplicità: va bene per un'app di famiglia non pubblicata sul Play Store.

**iPhone.** Apri l'indirizzo del sito in Safari → Condividi → *Aggiungi alla schermata Home*. Aprila sempre dall'icona.

**Dati.** Restano su ogni telefono (anche senza internet). Per passarli da un telefono all'altro: Altro → backup / ripristina. Nell'app Android il backup apre il menu Condividi (Drive, WhatsApp…). Non cancellare i dati del browser o dell'app senza un backup.

Sviluppo dell'app Android: `npm run android` (build + copia in `android/`), poi Android Studio sulla cartella `android/`. Serve Node 24.

## Struttura del codice

```
src/
  lib/
    types.ts          modello dei dati (Magazzino, Mobile, Vano, Scatola, Oggetto, …)
    store.svelte.ts   database locale (Dexie/IndexedDB), stato in memoria, tutte le operazioni
    esempi.ts/.json   dati di esempio (capannone e cantina)
    geometria.ts      misure, struttura dei mobili a colonne, modelli, aperture (funzioni pure)
    catalogo.ts       catalogo degli oggetti con forma propria (pezzi semplici come dati, in cm)
    contenitori.ts    modelli 3D di scatole, sacchi, oggetti e oggetti del catalogo
    scena3d.ts        costruzione della scena 3D dai dati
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
- Mobili a colonne: `Mobile.colonne[]` (da sinistra), ognuna con `larghezza`, `ante` ed `elementi[]` dal basso (`ripiano` = spazio libero sopra il piano, `cassetto` = altezza del frontale). I vani derivano da qui (`vaniPrevisti`, chiave tipo+colonna+indice); i mobili vecchi vengono convertiti al primo avvio.
- Disegni: `Pianta.svelte` e `Fronte.svelte` (SVG), `VistaMuro.svelte`, `Vista3D.svelte` (Three.js, caricata in modo pigro da `Vista3DPigra.svelte`).

## Prossime fasi (dal documento di progetto)

2. Pianta a forma libera (stanze a L, più locali, cantine con nicchie).
4. Gestione: annulla e cestino, spazi liberi.
5. Grafica realistica.
6. Rifinitura con tuo padre.

## Tecnologie

Svelte 5 · TypeScript · Vite · Dexie (IndexedDB) · MiniSearch · Three.js · vite-plugin-pwa
