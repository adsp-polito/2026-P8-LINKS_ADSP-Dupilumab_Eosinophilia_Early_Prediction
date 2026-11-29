# DEEP · Frontend

Scheda React per esplorare la raccolta dei dati basali nella predizione dell’eosinofilia durante il trattamento con dupilumab. Usare dati fittizi. Le informazioni restano in memoria per la durata della pagina.

```sh
npm ci
npm run dev
```

`npm run build` produce il frontend statico in `dist/`.

Il pulsante **Carica caso fittizio** compila la scheda con valori sintetici. **Esegui simulazione** mostra una classe fissa a scopo dimostrativo.

I 32 campi di `src/fields.js` corrispondono alle colonne basali di `linear_features` nel [notebook LinearSVC](../Notebooks/src/Final_Models/LinearSVC.ipynb). I tre campi obbligatori valgono per la demo. La funzione `predict(baseline)` in `src/prediction.js` è il punto di collegamento futuro. Riceve numeri, stringhe o `null` per i campi mancanti e restituisce `{ mode, predictedClass, model }`. Quando si collega il modello, mappare le chiavi e i valori della scheda sui nomi, le categorie e le unità attesi dalla pipeline addestrata.

Prima dell’integrazione, verificare anche la definizione del target usata per addestrare il modello. Il Checkpoint 2 descrive i follow-up entro 12 mesi dal basale, mentre `target_definition.ipynb` include anche il superamento della soglia a T0.
