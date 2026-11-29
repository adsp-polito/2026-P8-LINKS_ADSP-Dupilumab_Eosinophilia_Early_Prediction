/**
 * Punto di integrazione del modello. Sostituire la fixture con la chiamata
 * al servizio di inferenza e mappare lo schema della scheda sulla pipeline finale.
 * Baseline contiene numeri, stringhe e null per i dati mancanti.
 */
export async function predict(baseline) {
  if (![baseline.age, baseline.eosinophils].every(Number.isFinite) || !baseline.sex) {
    throw new Error('Dati basali obbligatori mancanti.')
  }

  return { mode: 'demo', predictedClass: 1, model: 'Simulatore DEEP' }
}

