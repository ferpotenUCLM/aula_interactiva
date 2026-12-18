# -*- coding: utf-8 -*-
"""
Fusión que nunca supera el límite de tokens por minuto de Groq (spec 018).

El plan gratuito de Groq limita los TOKENS POR MINUTO de cada modelo (p. ej., 8000 para gpt-oss-120b) y cuenta
en cada petición el texto enviado MÁS los tokens de respuesta pedidos. Una clase larga (o el audio de una pestaña,
que repite frases, y las capturas de pantalla, que traen descripciones largas) lo supera con facilidad.

Estrategia, de lo más barato a lo más caro, y sin cambiar nada cuando la clase ya cabe:
  1. Compactar en local, sin perder información:
       · frases repetidas (solapes entre fragmentos de audio) → una sola vez;
       · fragmentos seguidos de la misma persona → un bloque con un rango de horas (las etiquetas cuestan tokens);
       · descripciones de pizarra/pantalla casi iguales → solo la última; markdown decorativo fuera.
  2. Si sigue sin caber y le falta poco (≤ 1,5 veces el presupuesto): selección extractiva local con TextRank de
     las frases más representativas, en su orden original, hasta llenar el presupuesto.
  3. Si es mucho más larga: resumen por partes («mapa y reducción»). Cada parte se resume con Groq en notas cortas,
     REPARTIENDO las partes entre los modelos de la cadena (cada modelo tiene su propio cupo por minuto) y respetando
     un contador de tokens por modelo y minuto; si hace falta, espera lo justo a que el cupo se libere. Después,
     las notas se fusionan con la indicación del estilo elegido.
  4. Si Groq contesta «Request too large … Limit N», aprende ese límite para ese modelo y vuelve a planificar.
  5. Si Groq falla del todo: resumen local (TextRank), avisando de que es el respaldo.
"""
from __future__ import annotations

import asyncio
import re
import time
from collections import defaultdict, deque
from typing import Awaitable, Callable, Optional

from fastapi import HTTPException

from app import lumi_ml as M

DEFAULT_TPM = 8000          # límite por minuto conocido del plan gratuito; se corrige solo si Groq dice otro
ANSWER = 900                # tokens de respuesta que se piden para el resumen final
FINAL = 1600                # respuesta del resumen final cuando se hace por partes (tiene que cubrirlas todas)
NOTE = 700                  # tokens de respuesta para las notas de cada parte (los gpt-oss gastan parte en razonar)
MARGIN = 0.12               # holgura: la estimación de tokens no es exacta
MAX_WAIT = 75               # segundos máximos que se espera a que se libere el cupo de un modelo
EXTRACT_MAX = 1.5           # hasta 1,5× el presupuesto se recorta (se pierde ≤ 1/3); más allá, resumen por partes
BLOCK = 400                 # tamaño máximo de un bloque de audio seguido de la misma persona
MAP_PROMPT = ("Estas son notas de una PARTE de una clase (transcripción y descripciones de la pizarra o la pantalla). "
              "Resume en viñetas breves los conceptos, definiciones, ejemplos, avisos (fechas, entregas) y quién dijo qué. "
              "Escribe SIEMPRE en español. No inventes nada ni añadas introducciones.\n\n")

_LIMITS: dict[str, int] = {}                                   # límite aprendido por modelo
_USED: dict[str, deque] = defaultdict(deque)                    # (instante, tokens) del último minuto por modelo


# ── Estimación de tokens ────────────────────────────────────────────────────
def tokens(text: str) -> int:
    """Estimación prudente para español con los tokenizadores de Groq (≈ 3 caracteres por token)."""
    return int(max(len(text) / 3.0, len(text.split()) * 1.45)) + 4


def limit_of(model: str) -> int:
    return _LIMITS.get(model, DEFAULT_TPM)


def budget(model: str, answer: int = ANSWER) -> int:
    """Tokens de entrada que caben en UNA petición a ese modelo."""
    return int(limit_of(model) * (1 - MARGIN)) - answer


def learn_limit(model: str, error_text: str) -> Optional[int]:
    """«… tokens per minute (TPM): Limit 8000, Requested 14769 …» → guarda 8000 para ese modelo."""
    m = re.search(r"Limit\s+(\d+)", error_text or "")
    if m:
        _LIMITS[model] = int(m.group(1))
        return _LIMITS[model]
    return None


# ── 1 · Compactar sin perder información ────────────────────────────────────
_MD = re.compile(r"^\s*(?:#+\s*|\*\*|[-*•]\s+)|\*\*")


def _sents(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?¿¡])\s+|\n+", text) if s.strip()]


def _key(s: str) -> str:
    return re.sub(r"\W+", " ", M._norm(s)).strip()


def compact(items: list[dict]) -> list[str]:
    """items: {kind, text, speaker, ts, src} → líneas etiquetadas, sin repeticiones."""
    seen: set = set()
    blocks: list[dict] = []
    visuals: list[dict] = []
    for it in items:
        kind = it.get("kind")
        text = str(it.get("text") or "").strip()
        if not text:
            continue
        if kind == "visual":
            clean = " ".join(_MD.sub("", ln).strip() for ln in text.splitlines() if ln.strip())
            words = set(_key(clean).split())
            # casi igual a la anterior (la misma diapositiva recapturada) → se queda la última, más completa
            if visuals and words and len(words & visuals[-1]["w"]) / max(1, len(words | visuals[-1]["w"])) >= .8:
                visuals[-1].update(text=clean, w=words, ts=it.get("ts") or visuals[-1]["ts"])
                continue
            v = {"kind": "visual", "text": clean, "w": words, "ts": it.get("ts"), "src": it.get("src")}
            visuals.append(v)
            blocks.append(v)
            continue
        fresh = []
        for s in _sents(text):
            k = _key(s)
            # frases que ya salieron (solapes entre ciclos de 10 s); las muy cortas se dejan (no cuestan y dan contexto)
            if len(k) > 18 and (k in seen or any(k in x for x in list(seen)[-40:] if len(x) > len(k))):
                continue
            seen.add(k)
            fresh.append(s)
        if not fresh:
            continue
        who = it.get("speaker") or "hablante sin identificar"
        last = blocks[-1] if blocks else None
        # se junta con el bloque anterior de la misma persona mientras no pase de BLOCK tokens (así cada bloque,
        # y cada parte de un resumen por partes, conserva unas horas que significan algo)
        if last and last["kind"] == "audio" and last["who"] == who and tokens(last["text"]) < BLOCK:
            last["text"] += " " + " ".join(fresh)
            last["end"] = it.get("ts") or last["end"]
        else:
            blocks.append({"kind": "audio", "who": who, "text": " ".join(fresh), "ts": it.get("ts"), "end": it.get("ts")})
    out = []
    na = nv = 0
    for b in blocks:
        if b["kind"] == "audio":
            na += 1
            when = b["ts"] if not b["end"] or b["end"] == b["ts"] else f"{b['ts']}–{b['end']}"
            out.append(f"[Audio {na} · {b['who']}{' · ' + when if when else ''}] {b['text']}")
        else:
            nv += 1
            where = "pantalla" if b.get("src") == "screen" else "pizarra"
            out.append(f"[Visual {nv} · {where}{' · ' + b['ts'] if b.get('ts') else ''}] {b['text']}")
    return out


# ── 2 · Selección extractiva local ──────────────────────────────────────────
def extract(lines: list[str], max_tokens: int) -> list[str]:
    """Quita las frases menos representativas (TextRank) hasta caber, conservando el orden y las etiquetas."""
    parts = []                                                  # (línea, etiqueta, frase)
    for i, ln in enumerate(lines):
        m = re.match(r"(\[[^\]]+\])\s*(.*)", ln)
        tag, body = (m.group(1), m.group(2)) if m else ("", ln)
        for s in _sents(body):
            parts.append((i, tag, s))
    if not parts:
        return lines
    score = M.textrank_scores([p[2] for p in parts])
    # lo mostrado en la pizarra/pantalla entra primero: son pocas líneas y suelen ser lo esencial de la clase
    prio = [score[j] + (1 if "· pizarra" in parts[j][1] or "· pantalla" in parts[j][1] else 0) for j in range(len(parts))]
    keep: set = set()
    used = 0
    tags_paid: set = set()
    for j in sorted(range(len(parts)), key=lambda k: -prio[k]):
        t = tokens(parts[j][2]) + (0 if parts[j][0] in tags_paid else tokens(parts[j][1]))
        if used + t > max_tokens:
            continue
        keep.add(j)
        tags_paid.add(parts[j][0])
        used += t
    out, cur, buf = [], None, []
    for j, (i, tag, s) in enumerate(parts):
        if j not in keep:
            continue
        if i != cur and buf:
            out.append(f"{parts[last][1]} {' '.join(buf)}".strip())
            buf = []
        cur, last = i, j
        buf.append(s)
    if buf:
        out.append(f"{parts[last][1]} {' '.join(buf)}".strip())
    return out


def chunks(lines: list[str], max_tokens: int) -> list[list[str]]:
    """Agrupa las líneas en partes que caben en `max_tokens`; un bloque demasiado grande se parte por frases."""
    pieces = [p for ln in lines for p in (_split_line(ln, max_tokens) if tokens(ln) > max_tokens else [ln])]
    out, cur, n = [], [], 0
    for p in pieces:
        t = tokens(p)
        if cur and n + t > max_tokens:
            out.append(cur)
            cur, n = [], 0
        cur.append(p)
        n += t
    if cur:
        out.append(cur)
    return out


def _split_line(ln: str, max_tokens: int) -> list[str]:
    m = re.match(r"(\[[^\]]+\])\s*(.*)", ln)
    tag, body = (m.group(1), m.group(2)) if m else ("", ln)
    out, buf = [], []
    for s in _sents(body):
        if buf and tokens(" ".join(buf + [s])) + tokens(tag) > max_tokens:
            out.append(f"{tag} {' '.join(buf)}".strip())
            buf = []
        buf.append(s)
    if buf:
        out.append(f"{tag} {' '.join(buf)}".strip())
    return out


# ── 3 · Cupo por minuto de cada modelo ──────────────────────────────────────
def _free(model: str, now: float) -> int:
    q = _USED[model]
    while q and now - q[0][0] >= 60:
        q.popleft()
    return limit_of(model) - sum(t for _, t in q)


async def _reserve(model: str, need: int, sleep=asyncio.sleep, clock=time.monotonic) -> bool:
    """Espera (como mucho MAX_WAIT s) a que el modelo tenga cupo para `need` tokens y lo apunta."""
    waited = 0.0
    while _free(model, clock()) < need:
        q = _USED[model]
        if not q:
            return False                                       # ni con el cupo entero cabe
        pause = max(0.5, 60 - (clock() - q[0][0]) + 0.2)
        if waited + pause > MAX_WAIT:
            return False
        await sleep(pause)
        waited += pause
    _USED[model].append((clock(), need))
    return True


# ── Llamada a Groq ──────────────────────────────────────────────────────────
Caller = Callable[[str, str, int], Awaitable[str]]


async def groq_call(model: str, prompt: str, max_tokens: int) -> str:
    from app.ai_clients import _check_groq, http_client
    from app.config import GROQ_API_KEY, GROQ_CHAT_URL
    _check_groq()
    r = await http_client().post(GROQ_CHAT_URL, headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
                                 json=_body(model, prompt, max_tokens), timeout=90.0)
    if r.status_code == 400 and "reasoning" in r.text:          # el modelo no admite el ajuste de razonamiento
        r = await http_client().post(GROQ_CHAT_URL, headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
                                     json=_body(model, prompt, max_tokens, reasoning=False), timeout=90.0)
    if r.status_code != 200:
        raise HTTPException(r.status_code, f"Groq texto ({model}): {r.text[:300]}")
    try:
        choice = r.json()["choices"][0]
        text = (choice["message"].get("content") or "").strip()
    except (KeyError, IndexError, ValueError):
        text, choice = "", {}
    if not text:                                                # todo se fue en razonar → que lo intente otro modelo
        raise HTTPException(502, f"Groq texto ({model}): respuesta vacía ({choice.get('finish_reason')})")
    return text


def _body(model: str, prompt: str, max_tokens: int, reasoning: bool = True) -> dict:
    body = {"model": model, "messages": [{"role": "user", "content": prompt}],
            "temperature": 0.3, "max_completion_tokens": max_tokens}
    # los gpt-oss razonan antes de contestar y ese razonamiento gasta tokens de respuesta: que razonen poco
    if reasoning and "gpt-oss" in model:
        body["reasoning_effort"] = "low"
    return body


async def _ask(models: list[str], prompt: str, answer: int, call: Caller, prefer: int = 0, **kw) -> tuple[str, str]:
    """Prueba los modelos empezando por `prefer`, respetando el cupo; aprende límites si Groq dice que no cabe."""
    last = None
    need = tokens(prompt) + answer
    for k in range(len(models)):
        model = models[(prefer + k) % len(models)]
        if need > int(limit_of(model) * (1 - MARGIN / 2)):
            last = f"{model}: no cabe ({need} > {limit_of(model)})"
            continue
        if not await _reserve(model, need, **kw):
            last = f"{model}: sin cupo este minuto"
            continue
        try:
            return await call(model, prompt, answer), model
        except HTTPException as e:
            last = f"{model}: {e.status_code} {str(e.detail)[:160]}"
            if e.status_code == 413 or "Request too large" in str(e.detail) or "tokens per minute" in str(e.detail):
                learn_limit(model, str(e.detail))
                if e.status_code == 413 or "Request too large" in str(e.detail):
                    raise _TooLarge(model) from e
            if e.status_code in (400, 404, 413, 429, 500, 502, 503):
                continue
            raise
    # Spec 043: ningún modelo de Groq ha podido → otra nube que pueda recibir contenido de clase (OVH, con clave)
    from app import lumi_cupo, lumi_nubes
    try:
        txt, quien = await lumi_nubes.texto(prompt, clase=True, max_tokens=answer)
        lumi_cupo.uso("texto", quien.lower(), "Groq no responde")
        return txt, f"{quien.lower()}:{models[prefer % len(models)]}"
    except lumi_nubes.SinNube:
        pass
    raise HTTPException(429 if "cupo" in (last or "") else 502, f"Ningún modelo de Groq pudo responder. Último error: {last}")


class _TooLarge(Exception):
    pass


# ── Orquestación ────────────────────────────────────────────────────────────
async def fuse(head: str, items: list[dict], models: Optional[list[str]] = None, call: Optional[Caller] = None, **kw) -> dict:
    """head = indicación del estilo. Devuelve {summary, method, requests, input_tokens, compact_tokens}."""
    from app.config import GROQ_TEXT_MODELS
    models = list(models or GROQ_TEXT_MODELS)
    call = call or groq_call
    raw = tokens("\n".join(str(i.get("text") or "") for i in items))
    lines = compact(items)
    info = {"input_tokens": raw, "compact_tokens": tokens("\n".join(lines)), "requests": 0}
    for attempt in range(3):                                     # replanifica si Groq corrige el límite
        try:
            res = await _plan(head, lines, models, call, info, **kw)
            return {**info, **res}
        except _TooLarge:
            continue
    raise HTTPException(502, "Groq sigue rechazando la petición por tamaño")


async def _plan(head: str, lines: list[str], models: list[str], call: Caller, info: dict, **kw) -> dict:
    main = models[0]
    room = budget(main) - tokens(head)
    body = "\n".join(lines)
    if tokens(body) <= room:                                     # cabe: una sola petición, como siempre
        info["requests"] += 1
        text, _m = await _ask(models, head + "\n\n" + body, ANSWER, call, **kw)
        return {"summary": text, "method": "directo" if info["compact_tokens"] >= info["input_tokens"] * .97 else "compactado"}
    if tokens(body) <= room * EXTRACT_MAX:                       # le falta poco: se queda con lo más representativo
        sel = extract(lines, room)
        info["requests"] += 1
        text, _m = await _ask(models, head + "\n\n" + "\n".join(sel), ANSWER, call, **kw)
        return {"summary": text, "method": "extractivo"}
    # mucho más larga: notas por partes, repartidas entre modelos, y fusión final de las notas
    part = min(budget(m, NOTE) for m in models) - tokens(MAP_PROMPT)
    groups = chunks(lines, part)
    notes = await asyncio.gather(*[_note(i, g, models, call, info, **kw) for i, g in enumerate(groups)])
    n = len(groups)
    parts = [{"n": i + 1, "span": _span(g), "notes": notes[i]} for i, g in enumerate(groups)]
    joined = [f"[Parte {p['n']} de {n}{' · ' + p['span'] if p['span'] else ''}]\n{p['notes']}" for p in parts]
    order = (f"\n\nIMPORTANTE: la clase se ha resumido en {n} partes. El resumen debe cubrir TODAS las partes, "
             f"de la 1 a la {n} y en ese orden, con un apartado breve para cada una y un peso parecido; no te centres solo "
             f"en la primera ni en la última. Sé conciso para que quepan todas. Escribe en español.")
    final_room = budget(main, FINAL) - tokens(head) - tokens(order) - 20
    if tokens("\n\n".join(joined)) > final_room:                  # recorta lo mismo de cada parte, no las últimas
        each = final_room // n
        joined = [j if tokens(j) <= each else _trim(j, each) for j in joined]
    info["requests"] += 1
    text, _m = await _ask(models, head + order + "\n\nNotas de la clase, por partes y en orden:\n\n" + "\n\n".join(joined), FINAL, call, **kw)
    return {"summary": text, "method": f"por partes ({n})", "parts": parts}


_TIME = re.compile(r"\b\d{1,2}:\d{2}(?::\d{2})?\b")


def _span(group: list[str]) -> str:
    """«10:00:00 – 10:29:50» a partir de las horas de las etiquetas de esa parte."""
    times = [t for ln in group for tag in re.findall(r"^\[[^\]]+\]", ln) for t in _TIME.findall(tag)]
    if not times:
        return ""
    return times[0] if times[0] == times[-1] else f"{times[0]} – {times[-1]}"


def _trim(text: str, max_tokens: int) -> str:
    out: list[str] = []
    for ln in text.splitlines():
        if out and tokens("\n".join(out + [ln])) > max_tokens:
            break
        out.append(ln)
    return "\n".join(out)


async def _note(i: int, group: list[str], models: list[str], call: Caller, info: dict, **kw) -> str:
    info["requests"] += 1
    text, _m = await _ask(models, MAP_PROMPT + "\n".join(group), NOTE, call, prefer=i, **kw)
    return "\n".join(ln.rstrip() for ln in text.splitlines() if ln.strip())


def local_summary(items: list[dict], n: int = 8) -> str:
    """Respaldo si Groq no responde: las frases más representativas de la clase (TextRank), en local."""
    lines = compact(items)
    texts = [re.sub(r"^\[[^\]]+\]\s*", "", ln) for ln in lines]
    try:
        best = M.textrank(texts, n=n)
    except Exception:
        best = []
    if not best:
        best = [t for t in texts][:n]
    return "Resumen hecho en este ordenador (Groq no ha respondido): las ideas más representativas de la clase.\n\n" + \
        "\n".join(f"• {s}" for s in best)
