import unittest

import pandas as pd

from backend.binary_target import TARGET, observed_target


class BinaryTargetTest(unittest.TestCase):
    def test_six_month_window(self):
        self.assertEqual(TARGET, {"lastVisit": 3, "months": 6, "threshold": 0.8})
        visits = pd.DataFrame([
            [0.9, None, None, None, None],
            [0.2, 0.3, None, 0.81, None],
            [0.2, None, 0.7, 0.8, 1.0],
            [None, None, None, None, 0.9],
        ])
        labels = observed_target(visits)
        self.assertEqual(labels.iloc[:3].tolist(), [1, 1, 0])
        self.assertTrue(pd.isna(labels.iloc[3]))
