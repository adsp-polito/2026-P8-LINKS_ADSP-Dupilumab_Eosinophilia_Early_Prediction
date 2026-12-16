"""Only resource allocations are shared between the local demo clients."""
import sqlite3
from calendar import monthrange
from collections import Counter
from contextlib import closing
from datetime import date
from pathlib import Path
from uuid import UUID

DATABASE = Path(__file__).with_name("resources.sqlite3")


def initialize(path=DATABASE):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS plans (
            patient_id TEXT PRIMARY KEY,
            start_date TEXT NOT NULL,
            units INTEGER NOT NULL CHECK (units BETWEEN 1 AND 99)
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS completed_plans (
            patient_id TEXT NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            units INTEGER NOT NULL CHECK (units BETWEEN 1 AND 99),
            session_id TEXT
        )""")
        if not any(row[1] == "session_id" for row in db.execute("PRAGMA table_info(completed_plans)")):
            db.execute("ALTER TABLE completed_plans ADD COLUMN session_id TEXT")


def save_plan(payload, path=DATABASE):
    required = {"id", "status", "startDate", "units"}
    if not isinstance(payload, dict) or not required <= payload.keys() <= required | {"decisionDate", "demoSession"}:
        raise ValueError("Piano non valido")
    uid, status, start, units = (payload[k] for k in ("id", "status", "startDate", "units"))
    end = payload.get("decisionDate")
    session = payload.get("demoSession")
    if not isinstance(uid, str) or str(UUID(uid)) != uid or type(units) is not int:
        raise ValueError("Identificativo o quantità non validi")
    if session is not None and (not isinstance(session, str) or str(UUID(session)) != session):
        raise ValueError("Sessione demo non valida")
    if status == "approved":
        if not isinstance(start, str) or date.fromisoformat(start).isoformat() != start or not 1 <= units <= 99:
            raise ValueError("Data o quantità non valide")
    elif status not in ("untreated", "interrupted") or start is not None or units != 0:
        raise ValueError("Stato non valido")
    if status == "interrupted":
        if not isinstance(end, str) or date.fromisoformat(end).isoformat() != end:
            raise ValueError("Data della visita non valida")
    elif end is not None:
        raise ValueError("Data di interruzione non valida")

    with closing(sqlite3.connect(path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        if status == "approved":
            last_end, = db.execute(
                "SELECT MAX(end_date) FROM completed_plans WHERE patient_id=?", (uid,)
            ).fetchone()
            if last_end and start < last_end:
                raise ValueError("La ripresa precede l'interruzione del piano precedente")
            db.execute("""INSERT INTO plans VALUES (?, ?, ?)
                ON CONFLICT(patient_id) DO UPDATE SET start_date=excluded.start_date, units=excluded.units""",
                       (uid, start, units))
        else:
            if status == "interrupted":
                db.execute("""INSERT INTO completed_plans (patient_id, start_date, end_date, units, session_id)
                    SELECT patient_id, start_date, ?, units, ? FROM plans
                    WHERE patient_id=? AND start_date < ?""", (end, session, uid, end))
            db.execute("DELETE FROM plans WHERE patient_id=?", (uid,))


def summary(path=DATABASE, *, demo_session=None):
    with closing(sqlite3.connect(path)) as db:
        # A single snapshot keeps an interruption from appearing in both totals.
        rows = db.execute("""SELECT substr(start_date, 1, 7), COUNT(*), SUM(units), NULL
                             FROM plans GROUP BY 1
                             UNION ALL
                             SELECT start_date, NULL, units, end_date FROM completed_plans
                             WHERE ? IS NULL OR session_id = ?
                             ORDER BY 1""", (demo_session, demo_session))
        plans = []
        completed = Counter()
        consumed = 0
        for start, count, units, end in rows:
            if end is None:
                plans.append({"month": start, "count": count, "units": units})
            else:
                first = date.fromisoformat(start)
                months = billed_months(first, date.fromisoformat(end))
                year, month = divmod(first.year * 12 + first.month - 1 + months - 1, 12)
                completed[start[:7], f"{year:04d}-{month + 1:02d}"] += units
                consumed += units * months
        return {
            "plans": plans,
            "completed": [{"month": first, "through": last, "units": units}
                          for (first, last), units in sorted(completed.items())],
            "consumed": consumed,
        }


def billed_months(start, end):
    """Count monthly allocations due before the interruption visit."""
    months = (end.year - start.year) * 12 + end.month - start.month
    due_day = min(start.day, monthrange(end.year, end.month)[1])
    return months + (end.day > due_day)

def allocations(path=DATABASE):
    with closing(sqlite3.connect(path)) as db:
        rows = db.execute("SELECT patient_id, start_date, units FROM plans ORDER BY rowid")
        return [{"id": uid, "startDate": start, "units": units} for uid, start, units in rows]
