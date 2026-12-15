"""Exact interventional SHAP for DEEP's field-wise preprocessing and linear margin."""
import math

import numpy as np
import pandas as pd

from .preprocessing import BASELINE_DATASET, baseline_features


class LinearExplanation:
    def __init__(self, pipeline, fields, dataset=BASELINE_DATASET):
        self.transform = pipeline[:-1]
        self.model = pipeline["model"]
        if list(self.model.classes_) != [0, 1]:
            raise ValueError("Classi LinearSVC non supportate.")
        pre = pipeline["pre"]
        numeric = [col for name, _, cols in pre.transformers_
                   if name in ("num_cont", "num_discr", "ord") for col in cols]
        raw = pd.read_csv(dataset, usecols=list(fields.values()))
        background = baseline_features(raw, pre.feature_names_in_, numeric)
        self.mean = np.asarray(self.transform.transform(background), dtype=float).mean(axis=0)
        self.base = float(self.model.decision_function(self.mean[None, :])[0])
        self.size = len(background)
        self.fields = fields

        # Each encoded column depends on exactly one original clinical field.
        sources = {column: key for key, column in fields.items()}
        multi = pre.named_transformers_["multi_cat"]
        for column, encoder in multi.binarizers_.items():
            prefix = column.lower().replace(" ", "_") + "_"
            for category in encoder.classes_:
                sources[prefix + category.replace(" ", "_")] = sources[column]
        cat = pipeline["post"].named_transformers_["cat"]
        for column, categories in zip(cat.feature_names_in_, cat.categories_):
            for category in categories:
                sources[f"{column}_{category}"] = sources[column]
        self.keys = [sources[name.split("__", 1)[1]]
                     for name in pipeline["post"].get_feature_names_out()]
        if set(self.keys) != set(fields) or not np.isfinite(self.base):
            raise ValueError("Riferimento SHAP non valido.")

    def explain(self, frame):
        encoded = np.asarray(self.transform.transform(frame), dtype=float)
        score = float(self.model.decision_function(encoded)[0])
        # For a linear model, phi_j = w_j * (x_j - E[X_j]).
        effects = self.model.coef_[0] * (encoded[0] - self.mean)
        grouped = dict.fromkeys(self.fields, 0.0)
        for key, value in zip(self.keys, effects, strict=True):
            grouped[key] += float(value)
        if not math.isclose(self.base + math.fsum(grouped.values()), score, abs_tol=1e-10):
            raise ValueError("Somma SHAP incoerente.")
        missing = frame.iloc[0].isna()
        return {
            "baseValue": self.base, "score": score, "referenceSize": self.size,
            "contributions": [
                {"key": key, "value": grouped[key], "missing": bool(missing[self.fields[key]])}
                for key in sorted(grouped, key=lambda key: -abs(grouped[key]))
            ],
        }
