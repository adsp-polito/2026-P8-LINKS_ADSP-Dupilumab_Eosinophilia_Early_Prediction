# DEEP · Demo locale

Dalla radice del repository, con l’ambiente Python del progetto attivo:

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
python -m backend.server
```

Apri http://127.0.0.1:8000. Se l’artefatto LinearSVC manca, segui le istruzioni nel [README del backend](../backend/README.md).

L’accesso demo seleziona la vista Medico o Resource manager. Usa il caso fittizio per completare la scheda, eseguire LinearSVC e salvare un piano in attesa. Approva il piano e passa al gestionale per verificare il fabbisogno aggiornato. Puoi registrare visite di follow-up nella scheda della sessione.

Il modello binario usa i 32 campi del set C. Il grafico SHAP mostra i sei contributi maggiori in valore assoluto per la singola scheda basale. Puoi visualizzare tutti i campi e scaricare i dati in CSV. Il grafico temporale usa TabPFN-3.5-Fast, con le quattro visite successive all'ultima osservazione. Un follow-up aggiorna solo la traiettoria temporale. Le schede, le approvazioni, gli ordini e le consegne restano in memoria e si azzerano quando ricarichi la pagina.

Il server ricava il numero di ID distinti dal CSV temporale e restituisce solo il conteggio tramite `GET /api/demo/cohort`. La demo considera la coorte storica approvata e assegna un’unità al mese per paziente. Scorte iniziali, consegne e piani sono simulati. Il selettore dei ruoli è una funzione dimostrativa della stessa sessione.


## Calendario delle visite

La regola condivisa si trova in [visit_schedule.json](../frontend/visit_schedule.json). T0, T1, T2, T3 e T4 corrispondono ai mesi 0, 1, 3, 6 e 12 dalla prima visita. Da T4 si procede ogni sei mesi. Le visite mancanti non rinumerano quelle successive.

La data facoltativa usa la differenza tra mesi di calendario. T0 si registra nella scheda basale. Per i controlli il campo API `month` indica sempre i mesi da T0, anche nella risposta. La colonna `T` del CSV temporale contiene i mesi trascorsi. Il modello riceve come `Delta Mesi` la distanza tra la misura corrente e la prossima visita prevista.
