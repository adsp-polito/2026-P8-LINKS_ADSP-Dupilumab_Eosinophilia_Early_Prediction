import json
import sqlite3
import unittest
from contextlib import closing
from functools import partial
from http.server import HTTPServer
from threading import Thread
from unittest.mock import patch
from urllib.request import Request, urlopen

from backend.server import Handler
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from backend import resources


class ResourceTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "plans.sqlite3"
        resources.initialize(self.path)
        self.plan = dict(id=str(uuid4()), status="approved", startDate="2026-03-15", units=2)

    def test_upsert_and_stop(self):
        self.assertEqual(resources.summary(self.path), dict(plans=[], completed=[], consumed=0))
        resources.save_plan(self.plan, self.path)
        self.assertEqual(resources.allocations(self.path), [
            dict(id=self.plan["id"], startDate="2026-03-15", units=2)])
        resources.save_plan(dict(self.plan, units=3), self.path)
        resources.save_plan(dict(self.plan, id=str(uuid4())), self.path)
        resources.initialize(self.path)
        self.assertEqual(resources.summary(self.path), dict(
            plans=[dict(month="2026-03", count=2, units=5)], completed=[], consumed=0))
        stop = dict(self.plan, status="interrupted", units=0, startDate=None, decisionDate="2026-04-15")
        for _ in range(2):
            resources.save_plan(stop, self.path)
            self.assertEqual(resources.summary(self.path), dict(
                plans=[dict(month="2026-03", count=1, units=2)], completed=[dict(month="2026-03", through="2026-03", units=3)], consumed=3))

    def test_interruption_preserves_one_month_for_existing_plan(self):
        resources.save_plan(dict(self.plan, startDate="2024-01-31"), self.path)
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("DROP TABLE completed_plans")
            db.execute("""CREATE TABLE completed_plans (
                patient_id TEXT NOT NULL, start_date TEXT NOT NULL,
                end_date TEXT NOT NULL, units INTEGER NOT NULL
            )""")
        resources.initialize(self.path)
        resources.save_plan(dict(self.plan, status="interrupted", units=0, startDate=None,
                                 decisionDate="2024-02-29"), self.path)
        self.assertEqual(resources.allocations(self.path), [])
        self.assertEqual(resources.summary(self.path), dict(plans=[],
            completed=[dict(month="2024-01", through="2024-01", units=2)], consumed=2))
        resources.save_plan(dict(self.plan, startDate="2024-03-15"), self.path)
        self.assertEqual(resources.summary(self.path), dict(
            plans=[dict(month="2024-03", count=1, units=2)],
            completed=[dict(month="2024-01", through="2024-01", units=2)], consumed=2))

    def test_cancellation_before_start_has_no_consumption(self):
        resources.save_plan(self.plan, self.path)
        resources.save_plan(dict(self.plan, status="untreated", units=0, startDate=None), self.path)
        self.assertEqual(resources.summary(self.path), dict(plans=[], completed=[], consumed=0))

    def test_http_plan_route(self):
        save, summary = resources.save_plan, resources.summary
        with (patch.object(resources, "save_plan", partial(save, path=self.path)),
              patch.object(resources, "summary", partial(summary, path=self.path)),
              HTTPServer(("127.0.0.1", 0), partial(Handler, pipeline=None)) as server):
            url = f"http://127.0.0.1:{server.server_port}/api/resources/plans"
            worker = Thread(target=server.serve_forever)
            worker.start()
            try:
                request = Request(url, json.dumps(self.plan).encode(), {"Content-Type": "application/json"})
                with urlopen(request, timeout=5) as response:
                    self.assertTrue(json.load(response)["saved"])
                with urlopen(url, timeout=5) as response:
                    self.assertEqual(json.load(response), dict(
                        plans=[dict(month="2026-03", count=1, units=2)], completed=[], consumed=0))
                session = str(uuid4())
                stop = dict(self.plan, status="interrupted", units=0, startDate=None,
                            decisionDate="2026-04-15", demoSession=session)
                request = Request(url, json.dumps(stop).encode(), {"Content-Type": "application/json"})
                with urlopen(request, timeout=5) as response:
                    self.assertTrue(json.load(response)["saved"])
                with urlopen(url, timeout=5) as response:
                    self.assertEqual(json.load(response), dict(
                        plans=[], completed=[dict(month="2026-03", through="2026-03", units=2)], consumed=2))
                with urlopen(f"{url}?demoSession={session}", timeout=5) as response:
                    self.assertEqual(json.load(response), dict(
                        plans=[], completed=[dict(month="2026-03", through="2026-03", units=2)], consumed=2))
                with urlopen(f"{url}?demoSession={uuid4()}", timeout=5) as response:
                    self.assertEqual(json.load(response), dict(plans=[], completed=[], consumed=0))
            finally:
                server.shutdown()
                worker.join()

    def test_invalid_input(self):
        for change in (dict(id=""), dict(units=True), dict(units=0), dict(units=100),
                       dict(startDate="2026-02-31"), dict(status="draft"), dict(age=48),
                       dict(status="interrupted", units=0, startDate=None)):
            with self.assertRaises(ValueError):
                resources.save_plan(dict(self.plan, **change), self.path)
        self.assertEqual(resources.summary(self.path), dict(plans=[], completed=[], consumed=0))
