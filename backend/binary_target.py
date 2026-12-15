"""Outcome for the baseline LinearSVC, independent of the temporal forecast mode."""
from pathlib import Path

from .visit_schedule import visit_month

LAST_VISIT = 3
MONTHS = visit_month(LAST_VISIT)
THRESHOLD = 0.8
ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / f"backend/artifacts/linear_svc_{MONTHS}m.joblib"
WORKBOOK = ROOT / "Datasets/Raw/Dataset Dupilumab.xlsx"
TARGET = {"lastVisit": LAST_VISIT, "months": MONTHS, "threshold": THRESHOLD}


def observed_target(measurements):
    """Missing observations cannot establish a negative outcome on their own."""
    peak = measurements.loc[:, list(range(LAST_VISIT + 1))].max(axis=1)
    return peak.gt(THRESHOLD).astype("Int8").mask(peak.isna())


def training_target(features, workbook=WORKBOOK):
    import pandas as pd
    from openpyxl import load_workbook

    book = load_workbook(workbook, read_only=True, data_only=True)
    try:
        def table(name, positions, names):
            rows = book[name].iter_rows(min_row=3, max_col=max(positions) + 1, values_only=True)
            data = pd.DataFrame(([row[i] for i in positions] for row in rows if row[0] is not None),
                                columns=names)
            return data.set_index("ID", verify_integrity=True)

        profile = table("Anagrafica", [0, 1, 2, 4], ["ID", "Sesso", "Età", "Altezza (cm)"])
        baseline = table("T0", [0, 2, 10, 12], ["ID", "ACT", 0, "Basofili"])
        levels = baseline[[0]].copy()
        for index in range(1, LAST_VISIT + 1):
            month = visit_month(index)
            name = f"T{index} ({month} {'mese' if month == 1 else 'mesi'})"
            levels[index] = table(name, [0, 10], ["ID", index])[index]
    finally:
        book.close()

    def numeric(series):
        return pd.to_numeric(series.astype("string").str.replace(",", ".", regex=False), errors="raise")

    # The processed CSV has no patient IDs. Reject ambiguous or incomplete matches.
    reference = profile.join(baseline[["ACT", "Basofili"]])
    keys = list(reference.columns)
    for key in keys[1:]:
        reference[key] = numeric(reference[key]).astype(float)
    reference["outcome"] = observed_target(levels.apply(numeric))
    matched = features[keys].merge(reference, on=keys, how="left", validate="one_to_one", indicator=True)
    if not matched["_merge"].eq("both").all():
        raise ValueError("Schede basali senza corrispondenza univoca nel file delle visite.")
    return matched["outcome"].set_axis(features.index)
