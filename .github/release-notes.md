# Motore esterno per MindTheCheck
Questo software consente di caricare un motore di scacchi (es. l'ultima versione di Stockfish) e di utilizzarlo per analizzare le posizioni.
Può lavorare in due modalità:

- uso esterno (come motore esterno a **MindTheCheck Openings Repertoire**)
- uso locale (come interfaccia per analizzare posizioni identificate dal _FEN_)

## Novità della versione 1.0.3
**Aggiornamento di sicurezza, consigliato a tutti.** Nelle versioni precedenti un sito web aperto nel browser poteva collegarsi al software e avviare programmi presenti sul PC.

- Il software risponde solo a **MindTheCheck** e solo dal PC su cui è in esecuzione.
- Da **MindTheCheck** si possono avviare solo i motori già configurati.
- Il motore si ferma quando si chiude la pagina che lo usa.
- La mancanza di rete non blocca più l'avvio con un messaggio di errore.
- Componenti aggiornati alle ultime versioni.

I motori configurati e le loro impostazioni restano salvati.

## Caricamento dei motori
Il software consente di caricare più motori istallati nel PC e di configurarli come si desidera (per profondità, memoria, linee visualizzate,...) in base alle caratteristiche del motore scelto. La configurazione rimane salvata.

## Uso esterno
Se il software è in questa modalità, è possibile attivare lo switch "_Motore esterno_" dal menu _Altro_ e tutte le posizioni visitate in **MindTheCheck Openings Repertoire** verranno valutate dal motore esterno in luogo del motore interno (_Stockfish 15_) 

## Uso locale
In questa modalità il motore analizza le posizioni fornite nel campo _FEN_ in base alla configurazione del motore. Si tratta di una interfaccia per motori che, oltre a visualizzare la valutazione in centipawns, fornisce anche la stima delle probabilità di vittoria, patta e sconfitta (_WDL_).

## Istallazione
Scaricare il file dall'elenco degli Assets qui sotto:
```mtc-repertoire-engine-<versione> Setup.exe```
Il file non è firmato quindi Windows Defender apre una finestra di sicurezza, nella quale occorre scegliere "Ulteriori informazioni" e poi premere sul bottone "Esegui comunque".

Il software è raggiungibile solo dal PC su cui è in esecuzione e risponde solo a **MindTheCheck**: non serve consentire l'accesso alle reti nel firewall. Se una versione precedente aveva chiesto il permesso, si può togliere.
