import unittest

import pandas as pd

from backend.binary_target import TARGET, training_target


class BinaryTargetTest(unittest.TestCase):
    def test_reads_current_target_instead_of_legacy_target(self):
        self.assertEqual(TARGET, {
            "name": "TARGET", "lastVisit": 3, "months": 6, "threshold": 0.5,
        })
        data = pd.DataFrame({"TARGET LEGACY": [0, 1, 0], "TARGET": [1, 0, None]})
        labels = training_target(data)
        self.assertEqual(labels.iloc[:2].tolist(), [1, 0])
        self.assertTrue(pd.isna(labels.iloc[2]))

    def test_rejects_missing_or_invalid_target(self):
        for data in ({"TARGET LEGACY": [1]}, {"TARGET": [2]}):
            with self.subTest(data=data), self.assertRaisesRegex(ValueError, "TARGET"):
                training_target(pd.DataFrame(data))
