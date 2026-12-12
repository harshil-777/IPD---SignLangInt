"""Generate TypeScript types in `web/src/types/api.ts` directly from
`server/schemas.py` Pydantic models so schemas are defined once.

Run with: python -m tools.generate_ts_types
"""
from __future__ import annotations

import types
from pathlib import Path
from typing import Literal, Union, get_args, get_origin

from pydantic import BaseModel

from server.schemas import (
    GlossRequest,
    GlossResponse,
    PredictRequest,
    PredictResponse,
    SessionCommandMessage,
    SessionFrameMessage,
    SessionStateMessage,
    TranscribeResponse,
    VocabularyResponse,
)

MODELS: list[type[BaseModel]] = [
    PredictRequest,
    PredictResponse,
    TranscribeResponse,
    GlossRequest,
    GlossResponse,
    VocabularyResponse,
    SessionFrameMessage,
    SessionCommandMessage,
    SessionStateMessage,
]

OUT_PATH = Path(__file__).resolve().parent.parent / "web" / "src" / "types" / "api.ts"


def _py_type_to_ts(tp: object) -> str:
    origin = get_origin(tp)
    args = get_args(tp)

    if origin is Literal:
        return " | ".join(f'"{a}"' if isinstance(a, str) else str(a) for a in args)
    if origin in (Union, types.UnionType):
        return " | ".join(_py_type_to_ts(a) for a in args)
    if origin is list:
        inner = _py_type_to_ts(args[0]) if args else "unknown"
        return f"Array<{inner}>"
    if tp is type(None):
        return "null"
    if tp is str:
        return "string"
    if tp in (int, float):
        return "number"
    if tp is bool:
        return "boolean"
    if isinstance(tp, type) and issubclass(tp, BaseModel):
        return tp.__name__
    return "unknown"


def generate_ts(models: list[type[BaseModel]] = MODELS) -> str:
    blocks = [
        "// AUTO-GENERATED from server/schemas.py by tools/generate_ts_types.py",
        "// Do not edit manually.\n",
    ]
    for model in models:
        lines = [f"export interface {model.__name__} {{"]
        for name, field in model.model_fields.items():
            ts_type = _py_type_to_ts(field.annotation)
            optional = "?" if not field.is_required() else ""
            lines.append(f"  {name}{optional}: {ts_type};")
        lines.append("}\n")
        blocks.append("\n".join(lines))
    return "\n".join(blocks)


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(generate_ts(), encoding="utf-8")
    print(f"Generated {OUT_PATH}")


if __name__ == "__main__":
    main()
