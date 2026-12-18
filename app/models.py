# -*- coding: utf-8 -*-
"""
Modelos de datos Pydantic para las peticiones y respuestas.
"""

from typing import Optional

from pydantic import BaseModel, Field


class FuseItem(BaseModel):
    kind: str = Field(..., pattern="^(audio|visual)$")
    text: str = ""
    speaker: Optional[str] = None
    ts: Optional[str] = None
    src: Optional[str] = None          # "screen" = captura de pantalla (spec 017)


class FusionRequest(BaseModel):
    items: list[FuseItem] = []
    flavor: str = "academico"


class SettingsRequest(BaseModel):
    diar_threshold: Optional[float] = None


class SessionLogRequest(BaseModel):
    session_id: str = Field("default", max_length=80)
    event: str = Field("", max_length=200)
    data: str = Field("", max_length=8000)   # texto íntegro de cada intervención (spec 004 R1)


class TTSRequest(BaseModel):
    text: str = Field(..., max_length=20000)            # spec 045: límite
    voice: str = "es-ES-ElviraNeural"
    rate: str = "+0%"
