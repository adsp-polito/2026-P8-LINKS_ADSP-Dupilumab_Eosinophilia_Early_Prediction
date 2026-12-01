"""Serve the DEEP frontend and its local inference endpoint."""
import argparse
import json
import logging
import math
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from time import perf_counter
from uuid import uuid4

import pandas as pd
from joblib import load

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODEL = ROOT / "backend/artifacts/linear_svc.joblib"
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


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, pipeline, **kwargs):
        self.pipeline = pipeline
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
        if self.path != "/api/predict":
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
            frame = baseline_frame(json.loads(self.rfile.read(size)))
        except (ValueError, OverflowError, TimeoutError):
            return reply(400, {"error": "Scheda basale non valida. Verifica i valori inseriti."}, "Validazione fallita")

        LOGGER.info("[%s] Dati validati, inferenza LinearSVC avviata", request_id)
        inference_started = perf_counter()
        try:
            predicted_class = int(self.pipeline.predict(frame)[0])
        except Exception as error:
            return reply(500, {"error": "Inferenza non riuscita."}, f"Inferenza fallita ({type(error).__name__})")
        inference_ms = (perf_counter() - inference_started) * 1000
        reply(200, {"predictedClass": predicted_class, "model": "LinearSVC"},
              f"Inferenza completata in {inference_ms:.0f} ms")

    def list_directory(self, path):
        self.send_error(404)
        return None


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s DEEP %(message)s")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--frontend", type=Path, default=ROOT / "frontend/dist")
    args = parser.parse_args()
    frontend = args.frontend.resolve()
    if not (frontend / "index.html").is_file():
        parser.exit(1, "Esegui npm run build nella cartella frontend.\n")
    if not args.model.is_file():
        parser.exit(1, "Artefatto assente. Esegui python -m backend.train dalla radice del progetto.\n")
    pipeline = load(args.model)
    handler = partial(Handler, pipeline=pipeline, directory=str(frontend))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"DEEP disponibile su http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

