# DEEP · Inferenza locale

Eseguire i comandi dalla radice del repository con l’ambiente Python del progetto attivo.

## Preparazione

```powershell
python -m pip install -r backend/requirements-training.txt
python -m backend.train
npm --prefix frontend ci
npm --prefix frontend run build
```

Il training legge il CSV elaborato in `Datasets/Processed/` ed esporta `backend/artifacts/linear_svc.joblib`. L’artefatto contiene imputazione, codifica, scaling e classificatore già addestrati. L’esportazione confronta le classi della pipeline originale con quelle dell’artefatto ricaricato prima di sostituire il file. Il notebook LinearSVC usa la stessa funzione di training.

## Avvio della demo

```powershell
python -m backend.server
```

Aprire http://127.0.0.1:8000 e caricare il caso fittizio. Il server ascolta solo in locale, carica l’artefatto una volta all’avvio e serve la build React. Per riavviarlo bastano l’artefatto, il codice Python del backend, le dipendenze in `backend/requirements.txt` e `frontend/dist/`. Il CSV e le dipendenze di training servono solo per rigenerare il modello. Caricare solo artefatti generati dal progetto.

Il server elabora le richieste in memoria. Nel terminale registra le fasi della predizione, il codice HTTP e i tempi. I log contengono solo metadati tecnici. Il frontend mantiene la scheda in memoria fino al reset o alla chiusura della pagina. L’esito riporta la classe di LinearSVC. La demo usa il target del CSV elaborato e dati di prova sintetici.
