# DEEP · Frontend

Scheda React per provare la predizione dell’eosinofilia del progetto DEEP con dati fittizi.

```sh
npm ci
npm run build
```

`npm run build` produce il frontend statico in `dist/`. Dalla radice del repository, avvia `python -m backend.server` nell’ambiente Python del progetto e apri http://127.0.0.1:8000. Le istruzioni per addestrare ed esportare il modello sono nel [README del backend](../backend/README.md).

Il pulsante **Carica caso fittizio** compila la scheda con valori sintetici. **Esegui predizione** invia i valori al backend locale e mostra la classe restituita da LinearSVC. I valori restano in memoria. **Apri una nuova scheda** li azzera.

I 32 campi di `src/fields.js` corrispondono alle colonne basali del set C di LinearSVC. La funzione `predict(baseline)` invia numeri, stringhe e `null` a `POST /api/predict`. Il server converte i valori nei tipi attesi dalla pipeline e restituisce `{ predictedClass, model }`.

Il Checkpoint 2 descrive i follow-up entro 12 mesi dal basale. La definizione del target in `target_definition.ipynb` include anche il superamento della soglia a T0.

## Esempi paziente locali

La modalità `patient-demo` include i casi in `src/patient-cases.local.json`. Il suffisso del nome di ogni caso indica il target osservato. Il modello riceve i soli campi basali.

Dalla radice del repository su Windows:

```powershell
npm --prefix frontend run build -- --mode patient-demo --outDir .taste-skill/patient-dist
.\.venv\Scripts\python.exe -m backend.server --port 8001 --frontend frontend/.taste-skill/patient-dist
```

Aprire http://127.0.0.1:8001. Questa build contiene i valori dei casi forniti e va tenuta locale. La build standard include il caso sintetico.
