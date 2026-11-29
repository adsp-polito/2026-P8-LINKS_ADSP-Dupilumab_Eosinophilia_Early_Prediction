const number = (key, label, settings = {}) => ({ key, label, type: 'number', ...settings })
const text = (key, label, settings = {}) => ({ key, label, type: 'text', ...settings })
const select = (key, label, options, settings = {}) => ({ key, label, options, ...settings })
const yesNo = [['0', 'No'], ['1', 'Sì']]
const occupations = ['Ufficio', 'Disoccupati', 'Industria', 'Ristorazione', 'Sanità', 'Servizi pubblici']

export const sections = [
  {
    title: 'Profilo e anamnesi',
    description: 'Dati demografici, precedenti trattamenti e storia clinica al basale.',
    fields: [
      number('age', 'Età', { unit: 'anni', min: 1, required: true, integer: true }),
      select('sex', 'Sesso registrato', [['F', 'Femminile'], ['M', 'Maschile']], { required: true }),
      number('weight', 'Peso', { unit: 'kg', min: 0.01 }),
      number('height', 'Altezza', { unit: 'cm', min: 0.01 }),
      select('smoking', 'Fumo al basale', [['0', 'Mai fumato'], ['1', 'Ex fumatore'], ['2', 'Fumatore']]),
      select('occupation', 'Categoria professionale', occupations.map((name) => [name, name])),
      select('priorBiologic', 'Terapia biologica precedente', yesNo),
      select('familyAtopy', 'Familiarità per atopia', yesNo),
      select('oralSteroids', 'Corticosteroidi orali nell’ultimo anno', yesNo),
      select('nsaidIntolerance', 'Intolleranza ai FANS', yesNo),
      number('priorEss', 'Interventi endoscopici sinusali pregressi', { integer: true }),
      number('comorbidityCount', 'Numero di comorbidità', { integer: true }),
      text('comorbidities', 'Comorbidità', { hint: 'Voci separate da virgole' }),
      number('allergenCount', 'Numero di allergeni positivi', { integer: true }),
      text('allergens', 'Allergeni positivi', { hint: 'Voci separate da virgole' }),
    ],
  },
  {
    title: 'Esami di laboratorio',
    description: 'Trascrivi i valori del prelievo basale nelle unità indicate.',
    fields: [
      number('eosinophils', 'Eosinofili', { unit: '× 10³ cellule/µL', required: true }),
      number('neutrophils', 'Neutrofili', { unit: '× 10³ cellule/µL' }),
      number('lymphocytes', 'Linfociti', { unit: '× 10³ cellule/µL' }),
      number('monocytes', 'Monociti', { unit: '× 10³ cellule/µL' }),
      number('basophils', 'Basofili', { unit: '× 10³ cellule/µL' }),
      number('totalIge', 'IgE totali', { unit: 'kU/L' }),
    ],
  },
  {
    title: 'Sintomi e punteggi',
    description: 'Riporta i punteggi basali disponibili dalla valutazione clinica.',
    fields: [
      number('act', 'ACT', { integer: true }),
      number('nps', 'NPS', { integer: true }),
      number('ncs', 'NCS', { integer: true }),
      number('nasalSymptoms', 'Sintomi nasali', { integer: true }),
      number('otologicSymptoms', 'Sintomi otologici', { integer: true }),
      number('sleepSymptoms', 'Disturbi del sonno', { integer: true }),
      number('emotionalSymptoms', 'Sintomi emotivi', { integer: true }),
      number('anteriorRhinorrhea', 'Rinorrea anteriore', { integer: true }),
      number('posteriorRhinorrhea', 'Rinorrea posteriore', { integer: true }),
      number('sneezing', 'Starnuti', { integer: true }),
      number('qualityOfLife', 'Qualità della vita (QoL)', { integer: true }),
    ],
  },
]

export const demoValues = {
  age: '48', sex: 'F', weight: '68', height: '169', smoking: '0',
  priorBiologic: '0', eosinophils: '0.42', neutrophils: '3.8',
  lymphocytes: '1.9', totalIge: '85', act: '21', nps: '5', ncs: '2',
}

export function toBaseline(values) {
  return Object.fromEntries(sections.flatMap(({ fields }) => fields.map((field) => {
    const value = values[field.key]?.trim()
    return [field.key, value ? (field.type === 'number' ? Number(value) : value) : null]
  })))
}

