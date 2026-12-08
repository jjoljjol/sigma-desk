#!/usr/bin/env python3
"""Sigma Desk 데이터 검증.

- 필수 필드 누락/빈 값 0건
- 중복 ID 0건
- stage/topic 정합성, relatedIds 참조 무결성
- 본문 인라인 수식($...$)의 짝 맞음
- KaTeX에서 지원하지 않는 흔한 명령 오타 점검(기본적인 것만)

    python3 tools/validate_data.py
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STAGES = ["elementary", "middle", "high", "university"]
REQUIRED_TEXT = ["id", "stage", "topic", "title", "titleEn", "formula",
                 "summary", "example", "whenToUse"]

# 백슬래시 2개 이상 + 명령 이름(글자 2개 이상)·기호 = 이중 이스케이프된 LaTeX
DOUBLE_ESCAPE = re.compile(r"\\{2,}(?=[A-Za-z]{2}|[,;:!%$&{}_^#])")


def load(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def check(payload):
    errors = []
    warnings = []
    meta = payload["meta"]
    stage_ids = [s["id"] for s in meta["stages"]]
    topic_stage = {t["id"]: t["stage"] for t in meta["topics"]}
    items = payload["items"]

    seen = {}
    for it in items:
        iid = it.get("id", "<no id>")
        for field in REQUIRED_TEXT:
            value = it.get(field, "")
            if not isinstance(value, str) or not value.strip():
                errors.append("%s: empty field %r" % (iid, field))
        if it.get("stage") not in stage_ids:
            errors.append("%s: unknown stage %r" % (iid, it.get("stage")))
        if it.get("topic") not in topic_stage:
            errors.append("%s: unknown topic %r" % (iid, it.get("topic")))
        elif topic_stage[it["topic"]] != it.get("stage"):
            errors.append("%s: topic %r belongs to %r" %
                          (iid, it["topic"], topic_stage[it["topic"]]))
        if iid in seen:
            errors.append("%s: duplicate id (also in %r)" % (iid, seen[iid]))
        seen[iid] = it.get("topic")

        variables = it.get("variables") or []
        if not variables:
            errors.append("%s: no variables" % iid)
        for var in variables:
            if not var.get("sym", "").strip() or not var.get("mean", "").strip():
                errors.append("%s: empty variable entry" % iid)

        if not isinstance(it.get("relatedIds"), list):
            errors.append("%s: relatedIds must be a list" % iid)

        # 본문 인라인 수식의 $ 짝
        for field in ("summary", "example", "whenToUse"):
            text = it.get(field, "")
            if text.count("$") % 2:
                errors.append("%s: unbalanced $ in %s" % (iid, field))
        if it.get("formula", "").count("$"):
            errors.append("%s: formula must not contain $" % iid)
        # 중괄호 짝
        formula = it.get("formula", "")
        depth = 0
        for ch in formula:
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
            if depth < 0:
                break
        if depth != 0:
            errors.append("%s: unbalanced braces in formula" % iid)

        # 이중 이스케이프된 LaTeX(예: \\frac) — KaTeX가 명령으로 읽지 못해
        # 화면에 "frac", "mathrm" 같은 글자가 그대로 찍힌다.
        for field in ("formula", "summary", "example", "whenToUse", "title"):
            text = it.get(field, "")
            if DOUBLE_ESCAPE.search(text):
                errors.append("%s: double-escaped LaTeX in %s (%r)" %
                              (iid, field, DOUBLE_ESCAPE.search(text).group(0)))
        for var in it.get("variables") or []:
            for key in ("sym", "mean"):
                value = var.get(key, "")
                if DOUBLE_ESCAPE.search(value):
                    errors.append("%s: double-escaped LaTeX in variable %s (%r)" %
                                  (iid, key, DOUBLE_ESCAPE.search(value).group(0)))

    # 제어문자(이스케이프 사고) 점검
    def walk(value, path):
        if isinstance(value, str):
            for ch in value:
                if ord(ch) < 32:
                    errors.append("%s: control character U+%04X in %s" % (iid, ord(ch), path))
                    break
        elif isinstance(value, dict):
            for key, sub in value.items():
                walk(sub, path + "." + str(key))
        elif isinstance(value, list):
            for idx, sub in enumerate(value):
                walk(sub, "%s[%d]" % (path, idx))

    for it in items:
        iid = it.get("id", "<no id>")
        walk(it, "item")

    ids = {it["id"] for it in items}
    for it in items:
        for rel in it.get("relatedIds", []):
            if rel == it["id"]:
                errors.append("%s: relates to itself" % it["id"])
            elif rel not in ids:
                errors.append("%s: dangling relatedId %r" % (it["id"], rel))

    # 단계·단원 분포
    counts = {stage: 0 for stage in STAGES}
    topic_counts = {}
    for it in items:
        counts[it["stage"]] += 1
        topic_counts[it["topic"]] = topic_counts.get(it["topic"], 0) + 1
    for topic, stage in topic_stage.items():
        if topic_counts.get(topic, 0) == 0:
            errors.append("topic %r has no items" % topic)

    return errors, warnings, counts, topic_counts


def main():
    path = os.path.join(ROOT, "data", "formulas.json")
    if not os.path.exists(path):
        sys.exit("data/formulas.json 없음 — tools/build_data.py 를 먼저 실행하세요")
    payload = load(path)
    errors, warnings, counts, topic_counts = check(payload)

    print("items: %d" % len(payload["items"]))
    for stage in STAGES:
        print("  %-11s %3d" % (stage, counts[stage]))
    print("topics: %d" % len(topic_counts))
    for warning in warnings:
        print("WARN  " + warning)
    if errors:
        for err in errors:
            print("ERROR " + err)
        print("\n%d error(s)" % len(errors))
        return 1
    print("\nOK — 중복 ID 0건, 빈 필드 0건, 참조 오류 0건")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
