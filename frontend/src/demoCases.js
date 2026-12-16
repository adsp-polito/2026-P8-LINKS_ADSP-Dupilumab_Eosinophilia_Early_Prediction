const first = {
  age: '48', sex: 'F', weight: '68', height: '169', smoking: '0', occupation: 'Ufficio',
  priorBiologic: '0', familyAtopy: '1', oralSteroids: '1', nsaidIntolerance: '0', priorEss: '1',
  comorbidityCount: '1', comorbidities: 'Asma', allergenCount: '1', allergens: 'Acari',
  eosinophils: '0.15', neutrophils: '3.8', lymphocytes: '1.9', monocytes: '0.45',
  basophils: '0.04', totalIge: '85', act: '21', nps: '5', ncs: '2', nasalSymptoms: '12',
  otologicSymptoms: '4', sleepSymptoms: '6', emotionalSymptoms: '3', anteriorRhinorrhea: '2',
  posteriorRhinorrhea: '2', sneezing: '1', qualityOfLife: '4',
}
const second = {
  ...first, age: '37', sex: 'M', weight: '84', height: '178', priorEss: '0',
  smoking: '1', oralSteroids: '0', nsaidIntolerance: '1', comorbidityCount: '2',
  comorbidities: 'Asma, Rinite', allergenCount: '2', allergens: 'Acari, Graminacee',
  eosinophils: '0.46', totalIge: '430', act: '15', nps: '7',
}
const third = {
  ...first, age: '42', sex: 'M', weight: '76', height: '181', comorbidities: 'Rinite',
  allergens: 'Polline', eosinophils: '0.22', totalIge: '120', act: '23', nps: '6',
}

export const demoCases = {
  1: {
    baseline: first, start: true,
    followUp: {
      ...first, weight: '67', eosinophils: '0.12', neutrophils: '3.5', lymphocytes: '2.1', totalIge: '79',
      act: '24', nps: '3', ncs: '1', nasalSymptoms: '6', sleepSymptoms: '3',
    },
    continueTreatment: true,
  },
  2: { baseline: second, start: false },
  3: {
    baseline: third, start: true,
    followUp: {
      ...third, eosinophils: '0.46', neutrophils: '4.7', totalIge: '165', act: '19', nps: '5',
      nasalSymptoms: '11',
    },
    continueTreatment: false,
  },
}

export function patientName(t, patient) {
  if (patient.planOnly) return t('Piano') + ' · ' + patient.id.slice(0, 8)
  const id = patient.draft?.demoId ?? patient.demoId
  return id ? `${t('Paziente')} ${id}` : `${t('Paziente demo')} ${patient.number}`
}
