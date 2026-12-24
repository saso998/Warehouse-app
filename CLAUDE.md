# Regole del progetto

- **Mai toccare i dati dell'utente quando si rigenera l'app o l'artefatto.** All'avvio l'app non carica esempi, non sostituisce e non cancella niente da sola: solo l'utente, con un pulsante e una conferma. Sono ammessi solo gli adattamenti al formato nuovo che conservano tutti i dati.
- Prima di ogni nuova versione si lancia la prova "dati creati con la versione vecchia, aperti con la nuova".
- Mai togliere funzioni senza chiedere. Mai due modi diversi di fare la stessa cosa.

## Interfaccia: una logica sola
- Ogni cosa (magazzino, mobile, scatola, oggetto, cassetto) si apre, si crea e si modifica nella stessa `Scheda.svelte`, con le `Sezione` in quest'ordine: Contenuto · Tipo · Misure · Ripiani e cassetti / Porte e finestre · Aspetto · Posizione · Foto e note · Ricerca · Elimina. Niente passi, niente menu a tendina.
- Un solo pulsante in basso: "Aggiungi" per il nuovo, "Salva" se si è cambiato qualcosa. Chiudendo con modifiche si chiede.
- Nella mappa le azioni sulla cosa scelta sono sempre Apri · Aggiungi · Sposta · Gira, in quest'ordine.
- Numeri con `Contatore`, misure con `Misure` (largo, profondo, alto), scelte con `Scelte`, sì/no con l'interruttore.

## Cosa si vede nel 3D
- `lib/visibilita.ts`: la parete dalla parte di chi guarda sparisce con tutto ciò che le è appoggiato; ricompare girando. Ciò che è sparito non riceve tocchi. Soglie diverse per sparire e ricomparire (niente sfarfallio).
