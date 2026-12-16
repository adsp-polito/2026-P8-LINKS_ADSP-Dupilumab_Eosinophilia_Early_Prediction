"""Serve the DEEP frontend and its local inference endpoint."""
import argparse
import sqlite3
import json
import logging
import math
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from time import perf_counter
from urllib.parse import parse_qs
from uuid import uuid4

import pandas as pd
from joblib import load
from backend import resources
from backend.visit_schedule import visit_index
from backend.explanation import LinearExplanation
from backend.binary_target import MODEL as DEFAULT_MODEL, TARGET
from Notebooks.src.Temporal_Task.Final_Models.tabpfn_temporal import (
    FORECAST_COUNTS, TEMPORAL_MODE, TemporalPredictor,
)

ROOT = Path(__file__).resolve().parents[1]
TEMPORAL_CSV = ROOT / "Datasets/Processed/Dataset Dupilumab Temporal - T_total.csv"
MAX_REQUEST_BYTES = 8192
LOGGER = logging.getLogger("deep.predict")

NUMERIC_FIELDS = {
    "weight": "Peso (kg)",
    "height": "Altezza (cm)",
    "neutrophils": "Neutrofili",
    "lymphocytes": "Linfociti",
    "monocytes": "Monociti",
    "eosinophils": "Eosinofili",
    "basophils": "Basofili",
    "totalIge": "IgE totali",
    "age": "Età",
    "comorbidityCount": "Num Comorbidità",
    "priorEss": "Numero di pregressi interventi ESS",
    "allergenCount": "N. allergeni positivi",
    "act": "ACT",
    "nps": "NPS",
    "ncs": "NCS",
    "nasalSymptoms": "Nasal Symptoms",
    "otologicSymptoms": "Otologic Symptoms",
    "sleepSymptoms": "Sleep Symptoms",
    "emotionalSymptoms": "Emotional Symptoms",
    "anteriorRhinorrhea": "Rinorrea anteriore",
    "posteriorRhinorrhea": "Rinorrea posteriore",
    "sneezing": "Starnuti",
    "qualityOfLife": "QoL",
}
CODE_FIELDS = {
    "smoking": ("Fumo Baseline (0=no, 1=ex, 2=si)", {"0", "1", "2"}),
    "priorBiologic": ("Biologico precedente (0 no, 1 sì)", {"0", "1"}),
    "familyAtopy": ("Familiarità Atopia", {"0", "1"}),
    "oralSteroids": ("OCS nell'ultimo anno", {"0", "1"}),
    "nsaidIntolerance": ("Intolleranza ai FANS", {"0", "1"}),
}
TEXT_FIELDS = {
    "occupation": "Categoria Professione",
    "sex": "Sesso",
    "comorbidities": "Comorbidità",
    "allergens": "Quali allergeni positivi",
}


def baseline_frame(payload):
    if not isinstance(payload, dict) or not payload.keys() <= (
        NUMERIC_FIELDS.keys() | CODE_FIELDS.keys() | TEXT_FIELDS.keys()
    ):
        raise ValueError("Scheda basale non valida.")

    row = {}
    missing = float("nan")
    for key, column in NUMERIC_FIELDS.items():
        value = payload.get(key)
        if value is not None and (
            type(value) not in (int, float) or not math.isfinite(value) or value < 0
        ):
            raise ValueError("Valore numerico della scheda non valido.")
        row[column] = missing if value is None else float(value)

    for key, (column, codes) in CODE_FIELDS.items():
        value = payload.get(key)
        if value is not None and (not isinstance(value, str) or value not in codes):
            raise ValueError("Categoria della scheda non valida.")
        row[column] = missing if value is None else float(value)

    for key, column in TEXT_FIELDS.items():
        value = payload.get(key)
        if value is not None and not isinstance(value, str):
            raise ValueError("Valore testuale della scheda non valido.")
        row[column] = (value or "").strip() or missing

    if (payload.get("age") is None or row["Età"] < 1
            or payload.get("eosinophils") is None or payload.get("sex") not in ("F", "M")):
        raise ValueError("Compila età, sesso registrato ed eosinofili.")

    return pd.DataFrame([row])


def temporal_request(payload):
    if not isinstance(payload, dict) or set(payload) != {"baseline", "visits"}:
        raise ValueError("Richiesta temporale non valida.")
    baseline = baseline_frame(payload["baseline"])
    visits = payload["visits"]
    if not isinstance(visits, list) or len(visits) > 48:
        raise ValueError("Storico delle visite non valido.")
    history = []
    for visit in visits:
        if not isinstance(visit, dict) or set(visit) != {"month", "eosinophils"}:
            raise ValueError("Visita non valida.")
        month, eos = visit["month"], visit["eosinophils"]
        if any(type(value) not in (int, float) or not math.isfinite(value) or value < 0
               for value in (month, eos)) or (history and month <= history[-1][0]):
            raise ValueError("Valori o ordine delle visite non validi.")
        if visit_index(month) == 0:
            raise ValueError("T0 appartiene alla scheda basale.")
        history.append((month, eos))
    return baseline, history


def binary_prediction(pipeline, frame):
    encoded = pipeline[:-1].transform(frame)
    model = pipeline["model"]
    score = float(model.decision_function(encoded)[0])
    if not math.isfinite(score):
        raise ValueError("Punteggio LinearSVC non valido.")
    # LinearSVC assigns ties to the first class.
    return int(model.classes_[int(score > 0)]), encoded, score


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, pipeline, temporal=None, explainer=None, **kwargs):
        self.explainer = explainer
        self.pipeline = pipeline
        self.temporal = temporal
        super().__init__(*args, **kwargs)

    def log_message(self, _format, *_args):
        pass

    def send_json(self, status, payload):
        content = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        if self.path not in {"/api/predict", "/api/predict/temporal", "/api/resources/plans"}:
            return self.send_json(404, {"error": "Endpoint sconosciuto."})
        request_id = uuid4().hex[:8]
        started = perf_counter()
        LOGGER.info("[%s] Richiesta di predizione ricevuta", request_id)

        def reply(status, payload, stage):
            elapsed_ms = (perf_counter() - started) * 1000
            level = logging.INFO if status == 200 else logging.WARNING
            LOGGER.log(level, "[%s] %s | HTTP %d | %.0f ms", request_id, stage, status, elapsed_ms)
            self.send_json(status, payload)

        port = self.server.server_port
        if self.headers.get("Host") not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            return reply(403, {"error": "Host non autorizzato."}, "Host non autorizzato")
        if self.headers.get_content_type() != "application/json":
            return reply(415, {"error": "Formato JSON richiesto."}, "Formato non supportato")
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_REQUEST_BYTES:
                return reply(413, {"error": "Dimensione della scheda non consentita."}, "Dimensione non consentita")
            self.connection.settimeout(5)
            payload = json.loads(self.rfile.read(size))
            if self.path == "/api/resources/plans":
                try:
                    resources.save_plan(payload)
                except ValueError:
                    return reply(400, {"error": "Piano non valido."}, "Piano non valido")
                except sqlite3.Error:
                    return reply(503, {"error": "Archivio non disponibile."}, "Errore SQLite")
                return reply(200, {"saved": True}, "Fabbisogno aggiornato")
            if self.path == "/api/predict/temporal":
                frame, visits = temporal_request(payload)
            else:
                frame = baseline_frame(payload)
        except (ValueError, OverflowError, TimeoutError):
            return reply(400, {"error": "Scheda basale non valida. Verifica i valori inseriti."}, "Validazione fallita")

        if self.path == "/api/predict/temporal":
            if self.temporal is None:
                return reply(503, {"error": "Motore temporale non disponibile."}, "Motore temporale assente")
            try:
                result = self.temporal.predict(frame, visits)
            except Exception as error:
                return reply(503, {"error": "Previsione temporale non disponibile."},
                             f"Inferenza temporale fallita ({type(error).__name__})")
            return reply(200, result, "Inferenza temporale completata")

        LOGGER.info("[%s] Dati validati, inferenza LinearSVC avviata", request_id)
        inference_started = perf_counter()
        try:
            predicted_class, encoded, score = binary_prediction(self.pipeline, frame)
        except Exception as error:
            return reply(500, {"error": "Inferenza non riuscita."}, f"Inferenza fallita ({type(error).__name__})")
        explanation = None
        if self.explainer is not None:
            try:
                explanation = self.explainer.explain(frame, encoded, score)
            except Exception as error:
                LOGGER.warning("SHAP non disponibile (%s)", type(error).__name__)
        inference_ms = (perf_counter() - inference_started) * 1000
        reply(200, {"predictedClass": predicted_class, "model": "LinearSVC", "shap": explanation,
                    "target": self.pipeline.binary_target_},
              f"Inferenza completata in {inference_ms:.0f} ms")

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path not in {"/api/resources/plans", "/api/doctor/plans"}:
            return super().do_GET()
        port = self.server.server_port
        if self.headers.get("Host") not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            return self.send_json(403, {"error": "Host non autorizzato."})
        try:
            if path == "/api/doctor/plans":
                plans = resources.allocations()
            else:
                session = parse_qs(query).get("demoSession", [None])[0]
                plans = resources.summary(demo_session=session)
        except sqlite3.Error:
            return self.send_json(503, {"error": "Archivio non disponibile."})
        return self.send_json(200, plans)

    def list_directory(self, path):
        self.send_error(404)
        return None


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s DEEP %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--temporal-mode", choices=FORECAST_COUNTS, default=TEMPORAL_MODE)
    parser.add_argument("--frontend", type=Path, default=ROOT / "frontend/dist")
    args = parser.parse_args()
    frontend = args.frontend.resolve()
    if not (frontend / "index.html").is_file():
        parser.exit(1, "Esegui npm run build nella cartella frontend.\n")
    if not args.model.is_file():
        parser.exit(1, "Artefatto assente. Esegui python -m backend.train dalla radice del progetto.\n")
    pipeline = load(args.model)
    if getattr(pipeline, "binary_target_", None) != TARGET:
        parser.exit(1, "Artefatto incompatibile con il target binario. Esegui python -m backend.train.\n")
    os.environ.setdefault("TABPFN_NO_BROWSER", "true")
    resources.initialize()
    fields = {**NUMERIC_FIELDS, **TEXT_FIELDS, **{k: col for k, (col, _) in CODE_FIELDS.items()}}
    try:
        explainer = LinearExplanation(pipeline, fields)
    except (OSError, KeyError, ValueError, AttributeError) as error:
        LOGGER.warning("Riferimento SHAP non disponibile (%s)", type(error).__name__)
        explainer = None
    handler = partial(Handler, pipeline=pipeline, explainer=explainer,
                      temporal=TemporalPredictor(TEMPORAL_CSV, mode=args.temporal_mode), directory=str(frontend))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"DEEP disponibile su http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

