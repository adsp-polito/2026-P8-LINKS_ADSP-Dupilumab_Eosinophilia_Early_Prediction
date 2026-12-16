# DEEP · Inferenza locale

Eseguire i comandi dalla radice del repository con l’ambiente Python del progetto attivo.

## Preparazione

```powershell
python -m pip install -r backend/requirements-training.txt
python -m backend.train
npm --prefix frontend ci
npm --prefix frontend run build
```

Il training usa le feature basali e la colonna `TARGET` di `Datasets/Processed/Dataset Dupilumab Baseline - soglia 0.5 - Anagrafica.csv`. Il target vale 1 se almeno una misura osservata di eosinofili supera 0,5 ? 10?/?L tra T0 e T3 inclusi (0, 1, 3 e 6 mesi), 0 se ci sono misure valide senza superamenti. Le righe con target vuoto sono escluse dal training. La colonna `TARGET LEGACY` conserva le etichette della definizione precedente.

Per usare un CSV aggiornato con le stesse feature e una colonna `TARGET` calcolata secondo questa definizione, passa `--dataset "percorso/al/file.csv"` a `python -m backend.train`. Il training esporta `backend/artifacts/linear_svc_binary_6m.joblib`. Il server verifica i metadati dell'artefatto e restituisce nome, finestra e soglia in `target`. Il riferimento SHAP predefinito usa tutte le righe del CSV basale predefinito, comprese quelle con target vuoto.

## Avvio della demo

Per abilitare la previsione temporale, installa `tabpfn==10.3.0` nell'ambiente Python del server e completa prima il download dei pesi di TabPFN-3.5-Fast. Per l'accesso in modalità headless configura `TABPFN_TOKEN` nell'ambiente se richiesto dalla tua installazione.

`POST /api/predict/temporal` usa il modello in `Notebooks/src/Temporal_Task/Final_Models/tabpfn_temporal.py`. Alla prima richiesta prepara il contesto dal CSV temporale locale e mantiene il modello in memoria. Predice la mediana del delta a ogni passo e ricalcola le feature storiche. Le altre covariate rimangono ai valori basali. La soglia temporale è 0,50. La qualità della traiettoria ricorsiva resta da valutare sugli esiti osservati.

Il flag `TEMPORAL_MODE` nello stesso file imposta la modalità predefinita. Riavvia il server dopo averlo cambiato. Per una prova puoi anche scegliere la modalità all'avvio senza modificare il file.

- `python -m backend.server --temporal-mode complete` calcola le quattro visite successive e consente di estendere il grafico di quattro visite alla volta.
- `python -m backend.server --temporal-mode reduced` esegue una sola inferenza per la prossima visita. Lo storico osservato rimane visibile.

Il frontend usa il campo `mode` della risposta per adattare il grafico.

```powershell
python -m backend.server
```

Aprire http://127.0.0.1:8000 e caricare il caso fittizio. Il server ascolta solo in locale, carica l’artefatto una volta all’avvio e serve la build React. Per riavviarlo bastano l’artefatto, il codice Python del backend, le dipendenze in `backend/requirements.txt` e `frontend/dist/` con `frontend/visit_schedule.json`. Il CSV e le dipendenze di training servono solo per rigenerare il modello. Caricare solo artefatti generati dal progetto.

Il server elabora le richieste in memoria. Nel terminale registra le fasi della predizione, il codice HTTP e i tempi. I log contengono solo metadati tecnici. Il frontend mantiene la scheda in memoria fino al reset o alla chiusura della pagina. L’esito riporta la classe di LinearSVC. La demo usa il target a sei mesi e dati di prova sintetici.


## Contributi SHAP di LinearSVC

All'avvio il server trasforma le righe originali del CSV basale con la pipeline salvata, senza ricampionamento. Se il riferimento manca, la predizione binaria resta disponibile con `shap: null`.

Per ogni scheda `POST /api/predict` restituisce in `shap` la media di riferimento, il numero di righe, il margine del paziente e i contributi. Per il modello lineare con trasformazioni separate per campo, il valore SHAP interventional è `w_j * (x_j - media_j)` nello spazio trasformato. Si sommano le colonne dello stesso campo, incluse le codifiche multiple. La media più i contributi ricostruisce `decision_function`. Valori positivi spostano il margine verso la classe 1. Le attribuzioni spiegano il punteggio del modello e non stabiliscono causalità.

## Calendario delle visite

La regola condivisa si trova in [visit_schedule.json](../frontend/visit_schedule.json). T0, T1, T2, T3 e T4 corrispondono ai mesi 0, 1, 3, 6 e 12 dalla prima visita. Da T4 si procede ogni sei mesi. Le visite mancanti non rinumerano quelle successive.

La data facoltativa usa la differenza tra mesi di calendario. T0 si registra nella scheda basale. Per i controlli il campo API `month` indica sempre i mesi da T0, anche nella risposta. La colonna `T` del CSV temporale contiene i mesi trascorsi. Il modello riceve come `Delta Mesi` la distanza tra la misura corrente e la prossima visita prevista.

## Piani del gestionale

Il server crea `backend/resources.sqlite3` al primo avvio. `POST /api/resources/plans` salva o aggiorna l'assegnazione per UUID, data di inizio e unit? mensili. Un'interruzione archivia il piano con la data della visita (`decisionDate`). Si contabilizzano le assegnazioni mensili dovute prima di quella data, a partire dalla data di inizio. Un piano mai iniziato non genera consumi. `GET /api/resources/plans` restituisce `plans` (piani attivi aggregati per mese di inizio) `completed` (assegnazioni dei piani interrotti raggruppate per primo e ultimo mese di consumo) e `consumed` (totale delle fiale contabilizzate). Con `?demoSession=...`, il riepilogo delle interruzioni include solo quelle registrate con lo stesso identificativo nel salvataggio del piano. Il database ? locale, escluso da Git e destinato alla demo con dati fittizi.

La vista medico legge i piani attivi tramite `GET /api/doctor/plans` (UUID, data di inizio e unità mensili). La demo locale non ha autenticazione e il selettore del ruolo non limita l’accesso agli endpoint. Usare solo dati fittizi.
