# Motore esterno per MindTheCheck
Questo software consente di caricare un motore di scacchi (es. l'ultima versione di Stockfish) e di utilizzarlo per analizzare le posizioni.
La finestra ha due schede:

- **Con MindTheCheck**: il motore lavora per **MindTheCheck Openings Repertoire**
- **Analisi locale**: il motore analizza una posizione scelta da te

## Novità della versione 1.1.0
- **Finestra nuova**, in italiano e inglese, con i motori sempre in vista a sinistra.
- **Stato del collegamento**: si vede se MindTheCheck è collegato, a che profondità sta lavorando il motore e a quale velocità.
- **Processori e memoria** in primo piano, con i valori disponibili e consigliati. Le altre impostazioni sono in "Tutte le impostazioni".
- **Modifiche subito valide** con la prossima versione di MindTheCheck, senza spegnere e riaccendere "Motore esterno". Con la versione attuale valgono dal collegamento successivo.
- **Motori**: si possono rimuovere, e aggiungerne uno non interrompe più l'analisi in corso.
- **Analisi locale**: le mosse si giocano sulla scacchiera o cliccando sulle linee, si torna alla mossa precedente e si ruota la scacchiera.
- Non c'è più da scegliere tra uso esterno e locale: il motore va a chi lo chiede per ultimo.

I motori configurati e le loro impostazioni restano salvati.

## Con MindTheCheck
Aggiungi un motore, poi in **MindTheCheck Openings Repertoire** apri il menu _Altro_ e accendi "_Motore esterno_": le posizioni visitate vengono valutate dal motore scelto al posto di quello interno.

## Analisi locale
Incolla una posizione nel campo _FEN_ o gioca le mosse sulla scacchiera, poi premi _Analizza_. Oltre alla valutazione si vede la stima di vittoria, patta e sconfitta (_WDL_), se il motore la fornisce.

## Istallazione
Scaricare il file dall'elenco degli Assets qui sotto:
```mtc-repertoire-engine-<versione> Setup.exe```
Il file non è firmato quindi Windows Defender apre una finestra di sicurezza, nella quale occorre scegliere "Ulteriori informazioni" e poi premere sul bottone "Esegui comunque".

Il software è raggiungibile solo dal PC su cui è in esecuzione e risponde solo a **MindTheCheck**: non serve consentire l'accesso alle reti nel firewall. Se una versione precedente aveva chiesto il permesso, si può togliere.
