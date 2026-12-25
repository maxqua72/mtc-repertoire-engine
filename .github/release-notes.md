# Motore esterno per MindTheCheck
Questo software consente di caricare un motore di scacchi (es. l'ultima versione di Stockfish) e di utilizzarlo per analizzare le posizioni.
La finestra ha due schede:

- **Con MindTheCheck**: il motore lavora per **MindTheCheck Openings Repertoire**
- **Analisi locale**: il motore analizza una posizione scelta da te

## Novità della versione 1.1.1
- **Stato del collegamento sempre giusto**: dopo una sospensione del computer la finestra poteva restare su "In attesa di MindTheCheck" anche con MindTheCheck collegato e il motore al lavoro. Ora si ricollega da sola.
- L'avviso "Il servizio locale si è interrotto" compare solo quando serve, e sparisce se il servizio riparte.

Chi ha già la 1.1.0 riceve l'aggiornamento alla prossima apertura dell'applicazione.

## Novità della versione 1.1.0
- **Finestra nuova**, in italiano e inglese. Il motore si sceglie da un menu sul suo nome, con accanto il percorso del file; dallo stesso menu si aggiungono e si rimuovono i motori.
- **Processori e memoria** in primo piano, con un valore consigliato che si imposta con un clic. Le altre impostazioni sono in "Tutte le impostazioni", con una breve spiegazione per le più comuni. I valori diversi da quelli predefiniti sono evidenziati e si ripristinano con "predefinito".
- **Stato del collegamento**: la spina sulla scheda "Con MindTheCheck" mostra se MindTheCheck è collegato; si vedono anche profondità e velocità del motore al lavoro.
- **Anche con la finestra ridotta a icona**: l'ingranaggio dell'icona gira mentre il motore calcola e un pallino verde indica il collegamento con MindTheCheck.
- **Modifiche subito valide**, senza spegnere e riaccendere "Motore esterno".
- **Analisi locale**: barra della valutazione accanto alla scacchiera, come in MindTheCheck, e barra con vittoria, patta e sconfitta (_WDL_). La scacchiera segue la dimensione della finestra; le mosse si giocano sulla scacchiera o cliccando sulle linee, si torna alla mossa precedente e si ruota la scacchiera.
- **Motore che non risponde**: dopo 30 secondi viene lasciato, con un messaggio, invece di restare in attesa.
- Non c'è più da scegliere tra uso esterno e locale: il motore va a chi lo chiede per ultimo.

I motori configurati e le loro impostazioni restano salvati.

## Con MindTheCheck
Aggiungi un motore, poi in **MindTheCheck Openings Repertoire** apri il menu _Altro_ e accendi "_Motore esterno_": le posizioni visitate vengono valutate dal motore scelto al posto di quello interno.

## Analisi locale
Incolla una posizione nel campo _FEN_ o gioca le mosse sulla scacchiera, poi premi _Analizza_. Oltre alla valutazione si vedono la barra accanto alla scacchiera e la stima di vittoria, patta e sconfitta (_WDL_), se il motore la fornisce.

## Istallazione
Scaricare il file dall'elenco degli Assets qui sotto:
```mtc-repertoire-engine-<versione> Setup.exe```
Il file non è firmato quindi Windows Defender apre una finestra di sicurezza, nella quale occorre scegliere "Ulteriori informazioni" e poi premere sul bottone "Esegui comunque".

Il software è raggiungibile solo dal PC su cui è in esecuzione e risponde solo a **MindTheCheck**: non serve consentire l'accesso alle reti nel firewall. Se una versione precedente aveva chiesto il permesso, si può togliere.
