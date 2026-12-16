import unittest

import pandas as pd
from joblib import load

from backend.explanation import LinearExplanation
from backend.preprocessing import BASELINE_DATASET, baseline_features
from backend.server import CODE_FIELDS, DEFAULT_MODEL, NUMERIC_FIELDS, TEXT_FIELDS, baseline_frame, binary_prediction


@unittest.skipUnless(DEFAULT_MODEL.exists() and BASELINE_DATASET.exists(), "Local DEEP files required")
class ExplanationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pipeline = load(DEFAULT_MODEL)
        cls.fields = {**NUMERIC_FIELDS, **TEXT_FIELDS, **{k: c for k, (c, _) in CODE_FIELDS.items()}}
        cls.explainer = LinearExplanation(cls.pipeline, cls.fields)

    def explain(self, frame):
        predicted, encoded, score = binary_prediction(self.pipeline, frame)
        self.assertEqual(predicted, self.pipeline.predict(frame)[0])
        return self.explainer.explain(frame, encoded, score)

    def test_patient_score(self):
        scores = []
        for eos in [0.1, 1.2]:
            frame = baseline_frame(dict(age=48, sex="F", eosinophils=eos))
            result = self.explain(frame)
            items = result["contributions"]
            self.assertEqual(len(items), 32)
            self.assertEqual({i["key"] for i in items}, set(self.fields))
            self.assertAlmostEqual(result["score"], self.pipeline.decision_function(frame)[0])
            self.assertAlmostEqual(result["baseValue"] + sum(i["value"] for i in items), result["score"])
            scores.append(result["score"])
        self.assertNotEqual(*scores)

    def test_each_field_against_intervention(self):
        frame = baseline_frame(dict(age=45, sex="M", eosinophils=0.6, occupation="Ufficio",
                                    comorbidities="asma", allergens="polline"))
        raw = pd.read_csv(BASELINE_DATASET)
        reference = baseline_features(raw, self.pipeline.feature_names_in_,
                                      [*NUMERIC_FIELDS.values(), CODE_FIELDS["smoking"][0]])
        mean = self.pipeline.decision_function(reference).mean()
        result = self.explain(frame)
        self.assertAlmostEqual(mean, result["baseValue"])
        for item in result["contributions"]:
            column = self.fields[item["key"]]
            changed = reference.copy()
            changed[column] = frame[column].iloc[0]
            with self.subTest(field=item["key"]):
                self.assertEqual(item["missing"], pd.isna(frame[column].iloc[0]))
                self.assertAlmostEqual(self.pipeline.decision_function(changed).mean() - mean, item["value"])
