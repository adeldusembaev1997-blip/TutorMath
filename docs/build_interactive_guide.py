"""Собирает docs/interactive-guide.html из шаблона и актуальных исходников проекта TutorMath CRM.

Запуск из корня проекта:
    python docs/build_interactive_guide.py

Что делает:
  1. Берёт структуру и тексты из docs/guide_content.py.
  2. Читает перечисленные там файлы с диска (код всегда актуальный).
  3. Заменяет строковые подсказки hl на реальные номера строк.
  4. Подставляет получившийся JSON в docs/interactive-guide.template.html.

Результат — один самодостаточный HTML без внешних зависимостей.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

import guide_content as C  # noqa: E402

TEMPLATE = HERE / "interactive-guide.template.html"
OUTPUT = HERE / "interactive-guide.html"


def read_sources() -> tuple[dict, list[str]]:
    """Читает все файлы из TREE. Возвращает FILES и список отсутствующих путей."""
    files: dict[str, dict] = {}
    missing: list[str] = []
    for group in C.TREE:
        for path in group["files"]:
            full = ROOT / path
            if not full.is_file():
                missing.append(path)
                continue
            text = full.read_text(encoding="utf-8")
            files[path] = {"lines": text.splitlines()}
    return files, missing


def resolve_hl(mapping: dict, files: dict[str, dict], warnings: list[str]) -> None:
    """Подстроки в hl -> номера строк. Числа остаются как есть."""
    path = mapping.get("file")
    lines = files.get(path, {}).get("lines", []) if path else []
    resolved: list[int] = []
    for spec in mapping.get("hl", []) or []:
        if isinstance(spec, int):
            resolved.append(spec)
            continue
        if isinstance(spec, str) and lines:
            found = next((i + 1 for i, line in enumerate(lines) if spec in line), None)
            if found is not None:
                resolved.append(found)
                continue
        warnings.append(f"подсказка {spec!r} не найдена в {path}")
    mapping["hl"] = resolved


def build_data() -> tuple[dict, list[str], list[str]]:
    files, missing = read_sources()
    warnings: list[str] = []

    tree = [{"folder": g["folder"], "open": g["open"], "files": [p for p in g["files"] if p in files]} for g in C.TREE]
    lessons = [dict(item) for item in C.LESSONS]
    user_flow = [dict(item) for item in getattr(C, "USER_FLOW", [])]
    quiz = [dict(item) for item in C.QUIZ]
    scenarios = {key: dict(value) for key, value in C.SCENARIOS.items()}
    project_map = [dict(item) for item in getattr(C, "PROJECT_MAP", [])]

    for lesson in lessons:
        resolve_hl(lesson, files, warnings)
    for step in user_flow:
        resolve_hl(step, files, warnings)
    for question in quiz:
        # В вопросах файл задаётся полем answer — это и есть ожидаемый ответ.
        question["file"] = question["answer"]
        resolve_hl(question, files, warnings)
    for scenario in scenarios.values():
        resolve_hl(scenario, files, warnings)
    for node in project_map:
        resolve_hl(node, files, warnings)

    data = {
        "TREE": tree,
        "FILES": files,
        "LESSONS": lessons,
        "USER_FLOW": user_flow,
        "QUIZ": quiz,
        "SCENARIOS": scenarios,
        "PROJECT_MAP": project_map,
    }
    return data, missing, warnings


def main() -> None:
    data, missing, warnings = build_data()

    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    # Безопасность: исходники могут содержать '</script>', который оборвал бы тег.
    payload = payload.replace("<", "\\u003c")

    template = TEMPLATE.read_text(encoding="utf-8")
    if "__GUIDE_DATA__" not in template:
        raise SystemExit("В шаблоне нет плейсхолдера __GUIDE_DATA__")
    html = template.replace("__GUIDE_DATA__", payload)
    OUTPUT.write_text(html, encoding="utf-8")

    print(f"Готово: {OUTPUT.relative_to(ROOT)}")
    print(f"  файлов в дереве: {len(data['FILES'])}")
    print(f"  уроков: {len(data['LESSONS'])}, шагов пути: {len(data['USER_FLOW'])}, вопросов: {len(data['QUIZ'])}, сценариев: {len(data['SCENARIOS'])}, узлов карты: {len(data['PROJECT_MAP'])}")
    print(f"  размер HTML: {OUTPUT.stat().st_size / 1024:.0f} КБ")
    if missing:
        print(f"  ВНИМАНИЕ — файлы не найдены ({len(missing)}):")
        for path in missing:
            print(f"    - {path}")
    if warnings:
        print(f"  ВНИМАНИЕ — подсказки не найдены ({len(warnings)}):")
        for warning in warnings[:30]:
            print(f"    - {warning}")
        if len(warnings) > 30:
            print(f"    ... и ещё {len(warnings) - 30}")


if __name__ == "__main__":
    main()
