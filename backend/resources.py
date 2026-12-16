"""Only resource allocations are shared between the local demo clients."""
import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path
from uuid import UUID

DATABASE = Path(__file__).with_name("resources.sqlite3")


def initialize(path=DATABASE):
    with closing(sqlite3.connect(path)) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS plans (
            patient_id TEXT PRIMARY KEY,
            start_date TEXT NOT NULL,
            units INTEGER NOT NULL CHECK (units BETWEEN 1 AND 99)
        )""")


def save_plan(payload, path=DATABASE):
    if not isinstance(payload, dict) or set(payload) != {"id", "status", "startDate", "units"}:
        raise ValueError("Piano non valido")
    uid, status, start, units = (payload[k] for k in ("id", "status", "startDate", "units"))
    if not isinstance(uid, str) or str(UUID(uid)) != uid or type(units) is not int:
        raise ValueError("Identificativo o quantità non validi")
    if status == "approved":
        if not isinstance(start, str) or date.fromisoformat(start).isoformat() != start or not 1 <= units <= 99:
            raise ValueError("Data o quantità non valide")
    elif status not in ("untreated", "interrupted") or start is not None or units != 0:
        raise ValueError("Stato non valido")

    with closing(sqlite3.connect(path)) as db, db:
        if status == "approved":
            db.execute("""INSERT INTO plans VALUES (?, ?, ?)
                ON CONFLICT(patient_id) DO UPDATE SET start_date=excluded.start_date, units=excluded.units""",
                       (uid, start, units))
        else:
            db.execute("DELETE FROM plans WHERE patient_id=?", (uid,))


def summary(path=DATABASE):
    with closing(sqlite3.connect(path)) as db:
        rows = db.execute("""SELECT substr(start_date, 1, 7), COUNT(*), SUM(units)
                             FROM plans GROUP BY 1 ORDER BY 1""")
        return [{"month": month, "count": count, "units": units} for month, count, units in rows]

def allocations(path=DATABASE):
    with closing(sqlite3.connect(path)) as db:
        rows = db.execute("SELECT patient_id, start_date, units FROM plans ORDER BY rowid")
        return [{"id": uid, "startDate": start, "units": units} for uid, start, units in rows]
