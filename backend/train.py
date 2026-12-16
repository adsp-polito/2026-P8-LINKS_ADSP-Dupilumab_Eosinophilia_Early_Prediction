"""Train and export the LinearSVC pipeline from the local research dataset."""
import argparse
from collections import Counter
from pathlib import Path
from uuid import uuid4

import numpy as np
import pandas as pd
from imblearn import FunctionSampler
from imblearn.over_sampling import SMOTENC
from imblearn.pipeline import Pipeline as TrainingPipeline
from joblib import dump, load
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import LinearSVC

from .preprocessing import BASELINE_DATASET, MultiColumnBinarizer, baseline_features
from .binary_target import MODEL, TARGET, TARGET_COLUMN, training_target

DATASET = BASELINE_DATASET

linear_continuous_cols = [
    "Peso (kg)",
    "Altezza (cm)",
    "Neutrofili",
    "Linfociti",
    "Monociti",
    "Eosinofili",
    "Basofili",
    "IgE totali",
]

linear_discrete_cols = [
    "Età",
    "Num Comorbidità",
    "Numero di pregressi interventi ESS",
    "N. allergeni positivi",
    "ACT",
    "NPS",
    "NCS",
    "Nasal Symptoms",
    "Otologic Symptoms",
    "Sleep Symptoms",
    "Emotional Symptoms",
    "Rinorrea anteriore",
    "Rinorrea posteriore",
    "Starnuti",
    "QoL",
]

linear_categorical_cols = [
    "Categoria Professione",
    "Sesso",
    "Biologico precedente (0 no, 1 sì)",
    "Familiarità Atopia",
    "OCS nell'ultimo anno",
    "Intolleranza ai FANS",
]

linear_multi_categorical_cols = [
    "Comorbidità",
    "Quali allergeni positivi",
]

linear_ordinal_cols = [
    "Fumo Baseline (0=no, 1=ex, 2=si)",
]

linear_numeric = linear_continuous_cols + linear_discrete_cols + linear_ordinal_cols
linear_features = linear_numeric + linear_categorical_cols + linear_multi_categorical_cols


def smotenc_resample(X, y, fattore, random_state):
    if fattore == 1:
        return X, y
    prefixes = tuple(col.lower().replace(" ", "_") + "_" for col in linear_multi_categorical_cols)
    cat_idx = [i for i, col in enumerate(X.columns)
               if col in linear_categorical_cols or col in linear_ordinal_cols or col.startswith(prefixes)]
    return SMOTENC(
        categorical_features=cat_idx,
        sampling_strategy={label: round(n * fattore) for label, n in Counter(y).items()},
        k_neighbors=5,
        random_state=random_state,
    ).fit_resample(X, y)


def load_training_data(dataset=DATASET):
    raw = pd.read_csv(dataset)
    outcomes = training_target(raw)
    X_linear = baseline_features(raw, linear_features, linear_numeric)
    X_linear = X_linear.loc[outcomes.notna()].reset_index(drop=True)
    y_linear = outcomes.dropna().astype(int).reset_index(drop=True)

    if set(y_linear) != {0, 1}:
        raise ValueError(f"Servono entrambe le classi di {TARGET_COLUMN} per il training.")

    return X_linear, y_linear


def build_training_pipeline():
    linear_pre = ColumnTransformer([
        ("num_cont", make_pipeline(SimpleImputer(strategy="mean"), StandardScaler()), linear_continuous_cols),
        ("num_discr", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), linear_discrete_cols),
        ("cat", SimpleImputer(strategy="most_frequent"), linear_categorical_cols),
        ("multi_cat", MultiColumnBinarizer(min_frequency=2), linear_multi_categorical_cols),
        ("ord", make_pipeline(SimpleImputer(strategy="most_frequent"), StandardScaler()), linear_ordinal_cols),
    ], verbose_feature_names_out=False).set_output(transform="pandas")

    linear_post = ColumnTransformer([
        ("cat", OneHotEncoder(sparse_output=False, drop="if_binary", handle_unknown="ignore"), linear_categorical_cols),
    ], remainder="passthrough")

    linear_model = LinearSVC(
        C=0.001,
        loss="squared_hinge",
        dual=False,
        tol=1e-3,
        max_iter=100_000,
        class_weight="balanced",
    )
    linear_smotenc = FunctionSampler(
        func=smotenc_resample,
        validate=False,
        kw_args={"fattore": 1.8, "random_state": 0},
    )
    return TrainingPipeline([
        ("pre", linear_pre),
        ("smotenc", linear_smotenc),
        ("post", linear_post),
        ("model", linear_model),
    ])

def train(dataset=DATASET):
    X_linear, y_linear = load_training_data(dataset)
    linear_pipeline = build_training_pipeline()
    linear_pipeline.fit(X_linear, y_linear)
    return X_linear, y_linear, linear_pipeline


def export(dataset, destination):
    features, labels, training_pipeline = train(dataset)
    print(f"{TARGET_COLUMN} T0–T{TARGET['lastVisit']}: {len(labels)} schede, {labels.sum()} positive")
    inference_pipeline = Pipeline([
        (name, training_pipeline.named_steps[name])
        for name in ("pre", "post", "model")
    ])
    inference_pipeline.binary_target_ = TARGET.copy()
    destination.parent.mkdir(parents=True, exist_ok=True)
    staged = destination.with_name(f".{destination.name}.{uuid4().hex}.tmp")
    try:
        with staged.open("xb") as stream:
            dump(inference_pipeline, stream)
        np.testing.assert_array_equal(
            training_pipeline.predict(features),
            load(staged).predict(features),
        )
        staged.replace(destination)
    finally:
        staged.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DATASET)
    parser.add_argument("--output", type=Path, default=MODEL)
    args = parser.parse_args()
    export(args.dataset, args.output)
    print(f"Pipeline salvata in {args.output}")


if __name__ == "__main__":
    main()

