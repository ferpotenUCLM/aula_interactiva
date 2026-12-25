# -*- coding: utf-8 -*-
"""
Embeddings de frases 100 % locales (spec 013 · fase B).

Modelo: multilingual-e5-small (Microsoft, licencia MIT) cuantizado a int8 en ONNX (conversión de Xenova):
~113 MB + tokenizador, en aula_data/modelos/multilingual-e5-small/. Corre en la CPU con onnxruntime, sin internet.
Vectores de 384 dimensiones normalizados (coseno = producto escalar). Caché en SQLite (float16) para no
recalcular nunca la misma frase. Si el modelo o las librerías no están, available() es False y todo lo que
lo usa sigue funcionando como antes (búsqueda por palabras, distractores al azar…).

e5 pide prefijos: «query: » para preguntas y textos cortos que se comparan entre sí, «passage: » para fragmentos.
"""
from __future__ import annotations

import hashlib
import os
import threading
from pathlib import Path
from typing import Iterable, Optional

import numpy as np

DIM = 384
MAX_TOKENS = 256
_LOCK = threading.Lock()
_M: dict = {}
_READY: set = set()
_MEM: dict = {}              # spec 053: los fragmentos ya calculados, en memoria (float16: ~0,8 KB cada uno)
_MEM_MAX = 20000


def model_dir() -> Path:
    env = os.getenv("AULA_EMBED_DIR")
    if env:
        return Path(env)
    from app.config import BASE_DIR, DATA_DIR
    for root in (DATA_DIR, BASE_DIR / "aula_data"):           # los tests usan otra carpeta de datos
        d = root / "modelos" / "multilingual-e5-small"
        if (d / "model_quantized.onnx").exists():
            return d
    return DATA_DIR / "modelos" / "multilingual-e5-small"


def _load():
    if "sess" in _M or _M.get("failed"):
        return _M.get("sess")
    with _LOCK:
        if "sess" in _M or _M.get("failed"):
            return _M.get("sess")
        d = model_dir()
        try:
            import onnxruntime as ort
            from tokenizers import Tokenizer
            if not (d / "model_quantized.onnx").exists() or not (d / "tokenizer.json").exists():
                raise FileNotFoundError(d)
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = max(1, min(4, (os.cpu_count() or 2) - 1))
            opts.log_severity_level = 3
            sess = ort.InferenceSession(str(d / "model_quantized.onnx"), opts, providers=["CPUExecutionProvider"])
            tok = Tokenizer.from_file(str(d / "tokenizer.json"))
            tok.enable_truncation(MAX_TOKENS)
            tok.enable_padding(pad_id=tok.token_to_id("<pad>") or 1, pad_token="<pad>")
            _M.update(sess=sess, tok=tok, inputs={i.name for i in sess.get_inputs()})
        except Exception as e:                          # sin modelo: se trabaja sin embeddings
            _M.update(failed=True, error=f"{type(e).__name__}: {e}")
            return None
    return _M["sess"]


def available() -> bool:
    return _load() is not None


def status() -> dict:
    ok = available()
    return {"available": ok, "model": "multilingual-e5-small (int8, ONNX)" if ok else None,
            "error": None if ok else _M.get("error"), "dir": str(model_dir())}


def _encode(texts: list[str]) -> np.ndarray:
    tok, sess = _M["tok"], _M["sess"]
    out = []
    for i in range(0, len(texts), 32):
        enc = tok.encode_batch(texts[i:i + 32])
        ids = np.array([e.ids for e in enc], dtype=np.int64)
        mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
        feed = {"input_ids": ids, "attention_mask": mask}
        if "token_type_ids" in _M["inputs"]:
            feed["token_type_ids"] = np.zeros_like(ids)
        hidden = sess.run(None, feed)[0]                               # (lote, tokens, 384)
        m = mask[..., None].astype(np.float32)
        v = (hidden * m).sum(1) / np.clip(m.sum(1), 1e-9, None)        # media de los tokens reales
        out.append(v / np.clip(np.linalg.norm(v, axis=1, keepdims=True), 1e-9, None))
    return np.vstack(out).astype(np.float32) if out else np.zeros((0, DIM), np.float32)


# ── Caché en SQLite ─────────────────────────────────────────────────────────
def _tx():
    from app.lumi_study import _tx as study_tx
    return study_tx()


def _key(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:20]


def embed(texts: Iterable[str], kind: str = "query", cache: bool = True, max_new: Optional[int] = None) -> Optional[np.ndarray]:
    """Matriz (n, 384) normalizada, o None si no hay modelo. max_new limita cuántas frases nuevas se calculan
    ahora (las que no entren salen como vectores a cero y se calculan en otra llamada)."""
    if not available():
        return None
    pref = "passage: " if kind == "passage" else "query: "
    texts = [pref + " ".join(str(t).split())[:1500] for t in texts]
    if not texts:
        return np.zeros((0, DIM), np.float32)
    keys = [_key(t) for t in texts]
    found: dict = {k: _MEM[k] for k in set(keys) if k in _MEM} if cache else {}
    if cache and len(found) < len(set(keys)):
        with _tx() as c:
            k = str(c.execute("PRAGMA database_list").fetchone()[2])
            if k not in _READY:
                c.execute("CREATE TABLE IF NOT EXISTS emb_cache(k TEXT PRIMARY KEY, v BLOB NOT NULL)")
                _READY.add(k)
            uniq = [k for k in dict.fromkeys(keys) if k not in found]
            for i in range(0, len(uniq), 500):
                part = uniq[i:i + 500]
                for r in c.execute(f"SELECT k, v FROM emb_cache WHERE k IN ({','.join('?' * len(part))})", part):
                    found[r[0]] = np.frombuffer(r[1], dtype=np.float16).astype(np.float32)
    missing = list(dict.fromkeys(t for t, k in zip(texts, keys) if k not in found))
    if max_new is not None:
        missing = missing[:max_new]
    if missing:
        vec = _encode(missing)
        new = {_key(t): v for t, v in zip(missing, vec)}
        found.update(new)
        if cache:
            with _tx() as c:
                c.executemany("INSERT OR REPLACE INTO emb_cache(k, v) VALUES(?, ?)",
                              [(k, v.astype(np.float16).tobytes()) for k, v in new.items()])
    if cache and kind == "passage":
        if len(_MEM) > _MEM_MAX:
            _MEM.clear()
        _MEM.update((k, v if v.dtype == np.float16 else v.astype(np.float16)) for k, v in found.items() if k not in _MEM)
    zero = np.zeros(DIM, np.float32)
    return np.vstack([found.get(k, zero) for k in keys])


def similarity(a: str, b: str) -> Optional[float]:
    m = embed([a, b])
    return None if m is None else float(m[0] @ m[1])


def rank(query: str, texts: list[str], k: int = 20, max_new: Optional[int] = 400) -> Optional[list[tuple[int, float]]]:
    """Índices de los textos más cercanos en significado a la pregunta, con su coseno."""
    if not texts or not available():
        return None
    q = embed([query], "query")
    m = embed(texts, "passage", max_new=max_new)
    s = m @ q[0]
    s[~m.any(axis=1)] = -1.0                               # aún sin calcular
    idx = np.argsort(-s)[:k]
    return [(int(i), float(s[i])) for i in idx if s[i] > -1]


def groups(texts: list[str], threshold: float = 0.9) -> Optional[list[int]]:
    """Agrupa frases que dicen lo mismo (enlace simple sobre el coseno). Devuelve el índice del representante
    de cada frase (el primero de su grupo)."""
    if not available():
        return None
    if not texts:
        return []
    m = embed(texts, "query")
    sim = m @ m.T
    parent = list(range(len(texts)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i in range(len(texts)):
        for j in range(i + 1, len(texts)):
            if sim[i, j] >= threshold:
                a, b = find(i), find(j)
                parent[max(a, b)] = min(a, b)
    return [find(i) for i in range(len(texts))]


def warm(texts: list[str], kind: str = "passage") -> int:
    """Precalcula en segundo plano (al arrancar) para que la primera búsqueda sea rápida."""
    if not available():
        return 0
    n = 0
    for i in range(0, len(texts), 256):
        embed(texts[i:i + 256], kind)
        n += len(texts[i:i + 256])
    return n
