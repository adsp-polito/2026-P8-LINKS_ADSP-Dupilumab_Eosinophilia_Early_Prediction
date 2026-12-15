import json
import unittest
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
        self.assertEqual(resources.summary(self.path), [])
        resources.save_plan(self.plan, self.path)
        self.assertEqual(resources.allocations(self.path), [
            dict(id=self.plan["id"], startDate="2026-03-15", units=2)])
        resources.save_plan(dict(self.plan, units=3), self.path)
        resources.save_plan(dict(self.plan, id=str(uuid4())), self.path)
        resources.initialize(self.path)
        self.assertEqual(resources.summary(self.path), [dict(month="2026-03", count=2, units=5)])
        for status in ("interrupted", "untreated"):
            resources.save_plan(dict(self.plan, status=status, units=0, startDate=None), self.path)
            self.assertEqual(resources.summary(self.path), [dict(month="2026-03", count=1, units=2)])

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
                    self.assertEqual(json.load(response), [dict(month="2026-03", count=1, units=2)])
            finally:
                server.shutdown()
                worker.join()

    def test_invalid_input(self):
        for change in (dict(id=""), dict(units=True), dict(units=0), dict(units=100),
                       dict(startDate="2026-02-31"), dict(status="draft"), dict(age=48)):
            with self.assertRaises(ValueError):
                resources.save_plan(dict(self.plan, **change), self.path)
        self.assertEqual(resources.summary(self.path), [])
