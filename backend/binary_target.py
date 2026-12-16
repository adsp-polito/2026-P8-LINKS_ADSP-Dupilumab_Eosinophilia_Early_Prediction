"""Outcome for the baseline LinearSVC, independent of the temporal forecast mode."""
from pathlib import Path

from .visit_schedule import visit_month

LAST_VISIT = 3
MONTHS = visit_month(LAST_VISIT)
THRESHOLD = 0.5
TARGET_COLUMN = "TARGET"
ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / f"backend/artifacts/linear_svc_binary_{MONTHS}m.joblib"
TARGET = {"name": TARGET_COLUMN, "lastVisit": LAST_VISIT, "months": MONTHS, "threshold": THRESHOLD}


def training_target(raw):
    if TARGET_COLUMN not in raw:
        raise ValueError(f"Colonna {TARGET_COLUMN} mancante nel CSV basale.")

    labels = raw[TARGET_COLUMN]
    invalid = labels.notna() & ~labels.isin([0, 1, "0", "1"])
    if invalid.any():
        raise ValueError(f"{TARGET_COLUMN} deve contenere solo 0, 1 o celle vuote.")
    return labels.astype("Int8")
