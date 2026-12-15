"""Visit indices are ordinal. The API and TabPFN features use months since T0."""
import json
from pathlib import Path

_schedule = json.loads((Path(__file__).resolve().parents[1] / "frontend/visit_schedule.json").read_text())
MONTHS = _schedule["months"]
INTERVAL = _schedule["interval"]


def visit_index(month):
    if month in MONTHS:
        return MONTHS.index(month)
    if month < MONTHS[-1] or (month - MONTHS[-1]) % INTERVAL:
        raise ValueError("Mese fuori calendario.")
    return len(MONTHS) - 1 + int((month - MONTHS[-1]) // INTERVAL)


def visit_month(index):
    if index < 0:
        raise ValueError("Indice visita negativo.")
    if index < len(MONTHS):
        return MONTHS[index]
    return MONTHS[-1] + (index - len(MONTHS) + 1) * INTERVAL
