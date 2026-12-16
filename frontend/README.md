# DEEP · Demo locale

Dalla radice del repository, con l’ambiente Python del progetto attivo:

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
python -m backend.server
```

Apri http://127.0.0.1:8000. Se l’artefatto LinearSVC manca, segui le istruzioni nel [README del backend](../backend/README.md).

L’accesso demo seleziona la vista Medico o Resource manager. In **Nuovo paziente** seleziona **Paziente 1**, **Paziente 2** o **Paziente 3** per compilare la scheda. I [casi fittizi](src/demoCases.js) propongono rispettivamente inizio e prosecuzione, mancato avvio e interruzione a T1. Le scelte sono modificabili e fanno parte della simulazione. I modelli calcolano gli esiti dai dati inseriti. Per i casi 1 e 3 usa lo stesso pulsante nella visita T1 per compilare il controllo. Solo in caso affermativo si apre la scheda del dosaggio. Il salvataggio conferma il piano. Passa al gestionale per verificare il fabbisogno aggiornato. Da **Tutti i pazienti → Aggiungi visita** si apre il follow-up dedicato. Controlla l’anamnesi riportata e compila le misurazioni correnti. Gli eosinofili sono obbligatori. Gli esami e i punteggi non compilati restano mancanti. Il numero di visita deve essere successivo all’ultimo registrato.

Da T1 si visualizza soltanto la previsione temporale. Il riepilogo temporale riguarda la prossima visita anche in modalità `complete`.

Il modello binario usa i 32 campi del set C. Il grafico SHAP mostra i sei contributi maggiori in valore assoluto per la singola scheda basale. Puoi visualizzare tutti i campi e scaricare i dati in CSV. Il grafico temporale usa TabPFN-3.5-Fast e mostra le misure registrate insieme a quattro previsioni espandibili in modalità `complete` oppure alla sola prossima visita in modalità `reduced`. La modalità si configura nel [backend](../backend/README.md). Un follow-up aggiorna solo la traiettoria temporale. Le schede cliniche, gli ordini e le consegne restano in memoria e si azzerano quando ricarichi la pagina.

Il gestionale legge i piani confermati dal database locale del backend ogni tre secondi e al ritorno nella finestra. I piani attivi contribuiscono al fabbisogno dal mese di inizio. Quando un trattamento viene interrotto, il gestionale conserva le assegnazioni mensili dovute prima della data della visita e le include nella proiezione soltanto nei mesi in cui erano dovute. Il grafico parte dal saldo iniziale della demo, mostrato come chiusura del mese precedente. Il saldo della demo riparte a ogni ricarica e include le interruzioni registrate nella sessione corrente. I piani ancora attivi continuano a essere letti dal database. Per una visita senza data effettiva usa la data stimata dal calendario, al pi? tardi oggi. Le assegnazioni restano nel database dopo un aggiornamento della pagina, e riappaiono nell’elenco medico come «Solo piano» con data di inizio e dosaggio, senza ricostruire la scheda clinica. Una nuova scheda crea un nuovo identificativo. Scorte iniziali, consegne e piani sono simulati. Il selettore dei ruoli è una funzione dimostrativa della stessa sessione.


Le previsioni temporali, comprese le estensioni, restano in memoria per ogni valutazione. Una nuova valutazione basale o una visita registrata richiede un nuovo calcolo alla visualizzazione dei risultati. Dopo un cambio di modalità sul server, ricarica la pagina per svuotare la cache e iniziare una nuova sessione demo.

Esegui i test del frontend dalla radice del repository con `node --test frontend/tests/prediction.test.js`.

## Calendario delle visite

La regola condivisa si trova in [visit_schedule.json](../frontend/visit_schedule.json). T0, T1, T2, T3 e T4 corrispondono ai mesi 0, 1, 3, 6 e 12 dalla prima visita. Da T4 si procede ogni sei mesi. Le visite mancanti non rinumerano quelle successive.

La data facoltativa usa la differenza tra mesi di calendario. T0 si registra nella scheda basale. Per i controlli il campo API `month` indica sempre i mesi da T0, anche nella risposta. La colonna `T` del CSV temporale contiene i mesi trascorsi. Il modello riceve come `Delta Mesi` la distanza tra la misura corrente e la prossima visita prevista.

## Scorte di dupilumab

Il Resource manager può scegliere 3, 6 o 12 mesi, incluso il mese corrente. L’autonomia conta i mesi interamente coperti prima del primo saldo negativo, considerando le consegne confermate. Se tutti i mesi sono coperti, il valore è un limite inferiore. Un saldo non negativo inferiore al fabbisogno del mese indica scorte basse.

La simulazione aggiunge una sola consegna ipotetica alla proiezione dal mese selezionato. La linea tratteggiata mostra il saldo originale. La giacenza fisica, i pazienti e gli ordini restano invariati. Azzera la simulazione per tornare alla proiezione di base.

Il gestionale valorizza ogni unità come una fiala da 1.000 €. Il fabbisogno è il valore dei consumi previsti, mentre le consegne attese includono solo gli ordini confermati nel periodo. La simulazione mostra il costo aggiuntivo separatamente.
