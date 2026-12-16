import unittest
from unittest.mock import Mock, patch

import pandas as pd

from backend.server import temporal_request
from backend.visit_schedule import visit_index, visit_month
from Notebooks.src.Temporal_Task.Final_Models.tabpfn_temporal import forecast_path


class VisitScheduleTest(unittest.TestCase):
    def test_calendar(self):
        for index, month in enumerate([0, 1, 3, 6, 12, 18, 24, 30, 36]):
            self.assertEqual(visit_month(index), month)
            self.assertEqual(visit_index(month), index)

    @patch("backend.server.baseline_frame")
    def test_followups(self, _baseline):
        for months in [[0], [2], [9], [13], [1.5], [3, 3], [6, 1]]:
            with self.subTest(months=months), self.assertRaises(ValueError):
                temporal_request({"baseline": {}, "visits": [
                    {"month": month, "eosinophils": 0.4} for month in months
                ]})

    def test_current_measurements_and_history(self):
        frame, history = temporal_request({
            "baseline": dict(age=48, sex="F", height=169, weight=74, act=12, eosinophils=0.42),
            "visits": [{"month": 1, "eosinophils": 0.77}],
        })
        model = Mock()
        model.predict.return_value = [0.01]
        result = forecast_path(model, frame, history, mode="reduced")
        row = model.predict.call_args.args[0].iloc[0]
        self.assertEqual(row["ACT"], 12)
        self.assertAlmostEqual(row["BMI"], 74 / 1.69 ** 2)
        self.assertEqual(row["Eosinofili"], 0.77)
        self.assertAlmostEqual(row["Eosinofili Var"], 0.35)
        self.assertEqual(row["Mesi da visita precedente"], 1)
        self.assertEqual(row["Delta Mesi"], 2)
        self.assertEqual(result["forecast"][0]["month"], 3)

    def test_recursive_intervals(self):
        baseline = pd.DataFrame([{"Peso (kg)": 68, "Altezza (cm)": 169, "Eosinofili": 0.4}])
        for history, expected in [
            ([], [1, 3, 6, 12]),
            ([(3, 0.3)], [6, 12, 18, 24]),
            ([(1, 0.3), (12, 0.6)], [18, 24, 30, 36]),
        ]:
            model = Mock()
            model.predict.return_value = [0.01]
            result = forecast_path(model, baseline, history, mode="complete")
            self.assertEqual(result["mode"], "complete")
            self.assertEqual(model.predict.call_count, 4)
            self.assertEqual([p["month"] for p in result["forecast"]], expected)
            previous = history[-1][0] if history else 0
            for call, target in zip(model.predict.call_args_list, expected):
                row = call.args[0].iloc[0]
                self.assertEqual(row["T"], previous)
                self.assertEqual(row["Delta Mesi"], target - previous)
                previous = target

            model.reset_mock()
            reduced = forecast_path(model, baseline, history, mode="reduced")
            model.predict.assert_called_once()
            self.assertEqual(reduced["mode"], "reduced")
            self.assertEqual(reduced["forecast"], result["forecast"][:1])
