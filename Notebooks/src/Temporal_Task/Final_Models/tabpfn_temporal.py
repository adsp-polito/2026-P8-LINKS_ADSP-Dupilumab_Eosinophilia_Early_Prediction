"""TabPFN configuration and recursive forecasts for the local DEEP demo."""

import math
from threading import Lock

import pandas as pd

from backend.visit_schedule import visit_index, visit_month


MODEL_NAME = "TabPFN-3.5-Fast"
THRESHOLD = 0.5
TEMPORAL_MODE = "reduced"  # "complete": four visits, expandable. "reduced": next visit only.
FORECAST_COUNTS = {"complete": 4, "reduced": 1}
FEATURES = [
    "T", "Mesi da visita precedente", "Eosinofili", "Eosinofili Var",
    "Eosinofili media mobile (3T)", "Span (3T)", "Delta Mesi",
    "Età", "BMI", "ACT", "NPS", "Num Comorbidità", "OCS nell'ultimo anno",
    "Numero di pregressi interventi ESS", "N. allergeni positivi",
    "Intolleranza ai FANS", "Familiarità Atopia", "Fumo Baseline (0=no, 1=ex, 2=si)",
    "Neutrofili", "Linfociti", "Monociti", "Basofili", "IgE totali",
    "Nasal Symptoms", "Otologic Symptoms", "Sleep Symptoms", "Emotional Symptoms",
    "NCS", "Rinorrea anteriore", "Rinorrea posteriore", "Starnuti",
]


def training_data(path):
    rows = pd.read_csv(path, decimal=",")
    rows.columns = (
        rows.columns.str.replace(r"\s+", " ", regex=True).str.strip()
        .str.replace(r"\(([23])\s+T\)", r"(\1T)", regex=True)
    )
    rows = rows.sort_values(["ID", "T"])
    if "Mesi da visita precedente" not in rows:
        rows["Mesi da visita precedente"] = rows.groupby("ID")["T"].diff().fillna(0)
    return rows[FEATURES].apply(pd.to_numeric), pd.to_numeric(rows["TARGET VAR"])


def make_model(seed=42):
    import torch
    from tabpfn import TabPFNRegressor
    from tabpfn.constants import ModelVersion

    return TabPFNRegressor.create_default_for_version(
        ModelVersion.V3_5_FAST,
        device="cuda" if torch.cuda.is_available() else "cpu",
        random_state=seed,
    )


def forecast_path(model, baseline, visits=(), *, mode=TEMPORAL_MODE):
    values = baseline.iloc[0].to_dict()
    weight, height = values["Peso (kg)"], values["Altezza (cm)"]
    values["BMI"] = weight / (height / 100) ** 2 if weight > 0 and height > 0 else math.nan
    history = [(0, values["Eosinofili"])]
    for month, observed in visits:
        if month <= history[-1][0]:
            raise ValueError("Ordine delle visite non valido.")
        visit_index(month)
        history.append((month, observed))

    forecast = []
    first = visit_index(history[-1][0]) + 1
    for index in range(first, first + FORECAST_COUNTS[mode]):
        target_month = visit_month(index)
        time, level = history[-1]
        previous_time, previous_level = history[-2] if len(history) > 1 else history[-1]
        recent = history[-3:]
        features = pd.DataFrame([{
            **values,
            "T": time,
            "Mesi da visita precedente": time - previous_time,
            "Delta Mesi": target_month - time,
            "Eosinofili": level,
            "Eosinofili Var": level - previous_level,
            "Eosinofili media mobile (3T)": sum(eos for _, eos in recent) / len(recent),
            "Span (3T)": time - recent[0][0],
        }], columns=FEATURES).apply(pd.to_numeric)
        delta = float(model.predict(features, output_type="median")[0])
        if not math.isfinite(delta):
            raise ValueError("Il modello ha restituito una variazione non valida.")
        next_level = max(0.0, level + delta)
        history.append((target_month, next_level))
        forecast.append({"month": target_month, "value": next_level})

    return {"model": MODEL_NAME, "mode": mode, "threshold": THRESHOLD, "forecast": forecast}


class TemporalPredictor:
    """Keep the fitted context in memory and serialize model access across requests."""

    def __init__(self, dataset, *, mode=TEMPORAL_MODE):
        if mode not in FORECAST_COUNTS:
            raise ValueError(f"Modalità temporale non valida: {mode}")
        self.mode = mode
        self.dataset = dataset
        self.model = None
        self.lock = Lock()

    def predict(self, baseline, visits=()):
        with self.lock:
            if self.model is None:
                features, delta = training_data(self.dataset)
                model = make_model()
                model.fit(features, delta)
                self.model = model
            return forecast_path(self.model, baseline, visits, mode=self.mode)
