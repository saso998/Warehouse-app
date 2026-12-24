# Regole del progetto

- **Mai toccare i dati dell'utente quando si rigenera l'app o l'artefatto.** All'avvio l'app non carica esempi, non sostituisce e non cancella niente da sola: solo l'utente, con un pulsante e una conferma. Sono ammessi solo gli adattamenti al formato nuovo che conservano tutti i dati.
- Prima di ogni nuova versione si lancia la prova "dati creati con la versione vecchia, aperti con la nuova".
- Mai togliere funzioni senza chiedere. Mai due modi diversi di fare la stessa cosa.

## Interfaccia: una logica sola
- Ogni cosa (magazzino, mobile, scatola, oggetto, cassetto) si apre, si crea e si modifica nella stessa `Scheda.svelte`, con le `Sezione` in quest'ordine: Contenuto · Tipo · Misure · Ripiani e cassetti / Porte e finestre · Aspetto · Posizione · Foto e note · Ricerca · Elimina. Niente passi, niente menu a tendina.
- La scatola ha due linguette (`parti` di Scheda): "Contenuto e note" (si apre qui; campo per aggiungere in basso) e "Modifica scatola" (anteprima, tipo, misure, aspetto, posizione, foto, ricerca, elimina). Nome e Salva sono comuni; il testo scritto a metà resta cambiando linguetta.
- Impilare: anche una cosa più grande può stare su una più piccola, sporgendo quanto si vuole (basta un bordo, 3 cm): nessuna regola di equilibrio. Se tocca altro si cerca lì sopra il punto libero più vicino; no solo se non c'è posto (altre cose, muro, ripiano sopra).
- Sporgere dai ripiani è sempre permesso, davanti e di lato (dietro se lo scaffale è aperto e non c'è il muro). Le misure sono sempre quelle vere: una cosa più profonda del ripiano sta contro il fondo e sporge davanti (`limitiZ`). Col tocco si mette a filo, trascinando si tira fuori.
- Un solo pulsante in basso: "Aggiungi" per il nuovo, "Salva" se si è cambiato qualcosa. Chiudendo con modifiche si chiede.
- Nella mappa le azioni sulla cosa scelta sono sempre Apri · Aggiungi · Sposta, in quest'ordine; Gira e (per gli oggetti) Capovolgi sono piccoli e senza scritta.
- "Trascina" (a destra) muove col dito solo scatole e oggetti, mai i mobili: quelli si spostano con Sposta.
- Nella scheda di scatole e oggetti c'è l'anteprima 3D dal vivo (`Anteprima3D.svelte`), girabile col dito.
- Numeri con `Contatore`, misure con `Misure` (largo, profondo, alto), scelte con `Scelte`, sì/no con l'interruttore.

## Cosa si vede nel 3D
- `lib/visibilita.ts`: la parete dalla parte di chi guarda sparisce con tutto ciò che le è appoggiato; ricompare girando. Ciò che è sparito non riceve tocchi. I vicini della cosa scelta restano. Tasto "Nascondi" spento: le stesse cose diventano un velo invece di sparire. Soglie diverse per sparire e ricomparire (niente sfarfallio).
