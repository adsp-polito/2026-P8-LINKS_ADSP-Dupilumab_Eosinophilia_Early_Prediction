# DEEP · Demo locale

Dalla radice del repository, con l’ambiente Python del progetto attivo:

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
python -m backend.server
```

Apri http://127.0.0.1:8000. Se l’artefatto LinearSVC manca, segui le istruzioni nel [README del backend](../backend/README.md).

L’accesso demo seleziona la vista Medico o Resource manager. Usa il caso fittizio per completare la scheda, eseguire LinearSVC e salvare un piano in attesa. Approva il piano e passa al gestionale per verificare il fabbisogno aggiornato. Puoi registrare visite di follow-up nella scheda della sessione.

Il modello binario usa i 32 campi del set C. Il grafico temporale usa TabPFN-3.5-Fast, con visite simulate ogni tre mesi. Il modello si carica alla prima richiesta. Un follow-up registrato aggiorna la traiettoria. La spiegazione SHAP è dimostrativa. Le schede, le approvazioni, gli ordini e le consegne restano in memoria e si azzerano quando ricarichi la pagina.

Il server ricava il numero di ID distinti dal CSV temporale e restituisce solo il conteggio tramite `GET /api/demo/cohort`. La demo considera la coorte storica approvata e assegna un’unità al mese per paziente. Scorte iniziali, consegne e piani sono simulati. Il selettore dei ruoli è una funzione dimostrativa della stessa sessione.
