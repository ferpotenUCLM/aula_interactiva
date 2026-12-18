# -*- coding: utf-8 -*-
"""
Lumi Store — almacén local SQLite (+FTS5) para Lumi (spec 004). Solo biblioteca estándar.

  * entries: texto de las sesiones (logs importados + texto completo archivado desde el navegador)
  * entries_fts: índice de búsqueda de texto completo (si este SQLite trae FTS5)
  * cards: tarjetas de estudio con repetición espaciada FSRS-4.5 (antes SM-2; spec 012)

Notas de diseño
  - Sin modo WAL: en WSL, /mnt/c (drvfs) no soporta bien la memoria compartida que WAL necesita.
  - UNIQUE(session, who, text): reenviar el mismo texto es idempotente.
  - Una entrada archivada con el texto completo sustituye a la de log truncada (su prefijo).
"""
from __future__ import annotations

import re
import sqlite3
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path
from typing import Iterable, Optional

SCHEMA = """
CREATE TABLE IF NOT EXISTS entries(
  id INTEGER PRIMARY KEY, session TEXT NOT NULL, ts TEXT NOT NULL, who TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, src TEXT NOT NULL,
  UNIQUE(session, who, text));
CREATE INDEX IF NOT EXISTS ix_entries_ts ON entries(ts);
CREATE INDEX IF NOT EXISTS ix_entries_session ON entries(session);
CREATE TABLE IF NOT EXISTS synced(file TEXT PRIMARY KEY, mtime INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cards(
  id INTEGER PRIMARY KEY, deck TEXT NOT NULL DEFAULT '', q TEXT NOT NULL UNIQUE, a TEXT NOT NULL,
  ef REAL NOT NULL DEFAULT 2.5, reps INTEGER NOT NULL DEFAULT 0, interval INTEGER NOT NULL DEFAULT 0,
  due TEXT NOT NULL, created TEXT NOT NULL, last_grade INTEGER);
"""
_COLS = "session, ts, who, kind, text, src"
# spec 012: FSRS. Columnas nuevas en las tarjetas y registro de repasos para calibrar el modelo con tu memoria.
_FSRS_COLS = {"stability": "REAL", "difficulty": "REAL", "last_review": "TEXT", "lapses": "INTEGER NOT NULL DEFAULT 0"}
_REVIEWS = ("CREATE TABLE IF NOT EXISTS card_reviews(id INTEGER PRIMARY KEY, card_id INTEGER NOT NULL, ts TEXT NOT NULL, "
            "rating INTEGER NOT NULL, elapsed REAL NOT NULL, stability REAL, recalled INTEGER NOT NULL)")


def sm2(ef: float, reps: int, interval: int, grade: int) -> tuple[float, int, int]:
    """SM-2 clásico. grade 0-5: <3 = fallo (vuelve a empezar), >=3 = acierto."""
    if grade < 3:
        return max(1.3, ef), 0, 1
    ef = max(1.3, ef + 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
    reps += 1
    interval = 1 if reps == 1 else 6 if reps == 2 else max(1, round(interval * ef))
    return ef, reps, interval


class Store:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._tx() as c:
            c.executescript(SCHEMA)
            cols = {r[1] for r in c.execute("PRAGMA table_info(cards)")}
            for k, typ in _FSRS_COLS.items():
                if k not in cols:
                    c.execute(f"ALTER TABLE cards ADD COLUMN {k} {typ}")
            c.execute(_REVIEWS)
            try:
                c.execute("CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5("
                          "text, who, tokenize='unicode61 remove_diacritics 2')")
            except sqlite3.OperationalError:
                pass
            self.fts = c.execute("SELECT 1 FROM sqlite_master WHERE name='entries_fts'").fetchone() is not None

    @contextmanager
    def _tx(self):
        c = sqlite3.connect(self.path, timeout=5)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA busy_timeout=3000")
        try:
            yield c
            c.commit()
        except Exception:
            c.rollback()
            raise
        finally:
            c.close()

    # ── entradas ────────────────────────────────────────────────────────────
    def _delete_ids(self, c, ids: list[int]) -> None:
        for i in ids:
            c.execute("DELETE FROM entries WHERE id=?", (i,))
            if self.fts:
                c.execute("DELETE FROM entries_fts WHERE rowid=?", (i,))

    def add_entries(self, session: str, entries: Iterable[dict], src: str) -> int:
        n = 0
        with self._tx() as c:
            for e in entries:
                text = (e.get("text") or "").strip()
                if not text:
                    continue
                who = e.get("who", "") or ""
                if src == "archive":      # el texto completo sustituye al log truncado (su prefijo)
                    ids = [r[0] for r in c.execute(
                        "SELECT id FROM entries WHERE session=? AND src='log' AND length(text)<=length(?) "
                        "AND substr(?,1,length(text))=text", (session, text, text))]
                    self._delete_ids(c, ids)
                elif c.execute("SELECT 1 FROM entries WHERE session=? AND src='archive' "
                               "AND substr(text,1,length(?))=? LIMIT 1", (session, text, text)).fetchone():
                    continue
                cur = c.execute("INSERT OR IGNORE INTO entries(session,ts,who,kind,text,src) VALUES(?,?,?,?,?,?)",
                                (session, e["ts"], who, e.get("kind", ""), text, src))
                if cur.rowcount:
                    n += 1
                    if self.fts:
                        c.execute("INSERT INTO entries_fts(rowid,text,who) VALUES(?,?,?)", (cur.lastrowid, text, who))
        return n

    def recent(self, limit: int = 3000) -> list[dict]:
        with self._tx() as c:
            rows = c.execute(f"SELECT {_COLS} FROM entries ORDER BY ts DESC, id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in reversed(rows)]

    def entries_of(self, session: str) -> list[dict]:
        with self._tx() as c:
            rows = c.execute(f"SELECT {_COLS} FROM entries WHERE session=? ORDER BY ts, id", (session,)).fetchall()
        return [dict(r) for r in rows]

    def fts_search(self, terms: list[str], limit: int = 30) -> list[dict]:
        terms = [t for t in terms if re.fullmatch(r"[a-z0-9]+", t)]
        if not self.fts or not terms:
            return []
        q = " OR ".join(f'"{t}"*' for t in terms)
        try:
            with self._tx() as c:
                rows = c.execute("SELECT e.session,e.ts,e.who,e.kind,e.text,e.src FROM entries_fts f "
                                 "JOIN entries e ON e.id=f.rowid WHERE entries_fts MATCH ? "
                                 "ORDER BY bm25(entries_fts) LIMIT ?", (q, limit)).fetchall()
        except sqlite3.OperationalError:
            return []
        return [dict(r) for r in rows]

    def has_archive(self) -> bool:
        with self._tx() as c:
            return c.execute("SELECT 1 FROM entries WHERE src='archive' LIMIT 1").fetchone() is not None

    def delete_archive(self) -> int:
        with self._tx() as c:
            ids = [r[0] for r in c.execute("SELECT id FROM entries WHERE src='archive'")]
            self._delete_ids(c, ids)
        return len(ids)

    def is_synced(self, file: str, mtime: int) -> bool:
        with self._tx() as c:
            r = c.execute("SELECT mtime FROM synced WHERE file=?", (file,)).fetchone()
        return bool(r and r[0] == mtime)

    def mark_synced(self, file: str, mtime: int) -> None:
        with self._tx() as c:
            c.execute("INSERT OR REPLACE INTO synced(file,mtime) VALUES(?,?)", (file, mtime))

    # ── tarjetas (FSRS-4.5; SM-2 se conserva solo como referencia) ──────────
    def add_cards(self, deck: str, items: Iterable[dict], today: Optional[date] = None) -> int:
        today = today or date.today()
        n = 0
        with self._tx() as c:
            for it in items:
                q, a = (it.get("q") or "").strip(), (it.get("a") or "").strip()
                if q and a:
                    cur = c.execute("INSERT OR IGNORE INTO cards(deck,q,a,due,created) VALUES(?,?,?,?,?)",
                                    (deck, q, a, today.isoformat(), today.isoformat()))
                    n += cur.rowcount
        return n

    def due_cards(self, limit: int = 10, today: Optional[date] = None) -> list[dict]:
        today = today or date.today()
        with self._tx() as c:
            rows = c.execute("SELECT * FROM cards WHERE due<=? ORDER BY due, id LIMIT ?",
                             (today.isoformat(), limit)).fetchall()
        return [dict(r) for r in rows]

    def review(self, card_id: int, grade: int, today: Optional[date] = None) -> Optional[dict]:
        today = today or date.today()
        with self._tx() as c:
            r = c.execute("SELECT * FROM cards WHERE id=?", (card_id,)).fetchone()
            if not r:
                return None
            from app import lumi_ml as M
            rating = M.rating_from_grade(grade)
            state = None
            if r["stability"]:
                state = {"stability": r["stability"], "difficulty": r["difficulty"]}
            elif r["reps"]:                                    # tarjeta antigua de SM-2: se convierte
                state = M.from_sm2(r["ef"], r["interval"])
            last = r["last_review"] or (None if not r["reps"] else (date.fromisoformat(r["due"]) - timedelta(days=r["interval"] or 0)).isoformat())
            elapsed = max(0, (today - date.fromisoformat(last)).days) if last else 0
            scale = M.calibrate([dict(x) for x in c.execute(
                "SELECT elapsed, stability, recalled FROM card_reviews WHERE stability IS NOT NULL ORDER BY id DESC LIMIT 500")])
            new = M.fsrs_review(state, rating, elapsed, scale=scale)
            interval = M.next_interval(new["stability"] * (scale if state else 1.0))
            due = (today + timedelta(days=interval)).isoformat()
            if state:
                c.execute("INSERT INTO card_reviews(card_id, ts, rating, elapsed, stability, recalled) VALUES(?,?,?,?,?,?)",
                          (card_id, today.isoformat(), rating, elapsed, state["stability"], int(rating > 1)))
            c.execute("UPDATE cards SET reps=?, interval=?, due=?, last_grade=?, stability=?, difficulty=?, last_review=?, "
                      "lapses=lapses+? WHERE id=?",
                      (0 if rating == 1 else r["reps"] + 1, interval, due, grade, new["stability"], new["difficulty"],
                       today.isoformat(), int(rating == 1 and bool(state)), card_id))
            return dict(c.execute("SELECT * FROM cards WHERE id=?", (card_id,)).fetchone())

    def card_stats(self, today: Optional[date] = None) -> dict:
        today = today or date.today()
        with self._tx() as c:
            total = c.execute("SELECT COUNT(*) FROM cards").fetchone()[0]
            due = c.execute("SELECT COUNT(*) FROM cards WHERE due<=?", (today.isoformat(),)).fetchone()[0]
            rows = c.execute("SELECT stability, last_review FROM cards WHERE stability IS NOT NULL AND last_review IS NOT NULL").fetchall()
            log = c.execute("SELECT COUNT(*), AVG(recalled) FROM card_reviews").fetchone()
        from app import lumi_ml as M
        rs = [M.retrievability((today - date.fromisoformat(r["last_review"])).days, r["stability"]) for r in rows]
        return {"total": total, "due": due, "algorithm": "FSRS-4.5",
                "retention": round(sum(rs) / len(rs), 2) if rs else None,       # recuerdo estimado hoy
                "reviews": log[0], "recall_rate": round(log[1], 2) if log[1] is not None else None}

    def export_cards_tsv(self) -> str:
        """Texto importable en Anki (Archivo > Importar): pregunta, respuesta, mazo."""
        clean = lambda s: re.sub(r"\s+", " ", s).strip()
        with self._tx() as c:
            rows = c.execute("SELECT q,a,deck FROM cards ORDER BY id").fetchall()
        lines = ["#separator:tab", "#html:false"]
        lines += [f"{clean(r['q'])}\t{clean(r['a'])}\t{clean(r['deck'])}" for r in rows]
        return "\n".join(lines) + "\n"


_CACHE: dict[str, Store] = {}


def get_store(path: Path) -> Store:
    """Una instancia por fichero: evita recrear el esquema en cada petición."""
    key = str(Path(path))
    st = _CACHE.get(key)
    if st is None or not Path(key).exists():
        st = _CACHE[key] = Store(Path(key))
    return st
