#!/usr/bin/env python3
"""Writes lib/syllabusChapters.json: every syllabus chapter (code, number, title, level, component) so the Recordings page can list chapters that have no recording yet.
Source: the same lookup the recordings dataset uses (scripts/ops/recording_syllabus.py). Run from the repo root after the syllabus data changes."""
import json, sys
sys.path.insert(0, "scripts/ops")
import recording_syllabus as R
rows = [{"level": c["level"], "subject": c["subject"], "code": c["code"], "component": c["component"], "chapter": str(c["chapter"]), "title": c["title"]} for c in R.load()["chapters"]]
json.dump(rows, open("lib/syllabusChapters.json", "w"), ensure_ascii=False, indent=0)
print(len(rows), "chapters,", len({r["code"] for r in rows}), "subjects")
