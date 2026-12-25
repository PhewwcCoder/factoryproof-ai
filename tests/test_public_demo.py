"""Guard the boundary between public trial inputs and the evaluation oracle."""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / "datasets" / "public-demo"
PUBLIC = ROOT / "apps" / "web" / "public"
ORACLE = ROOT / "datasets" / "evaluations" / "public-demo-transcribed.csv"


def test_only_evaluated_originals_are_shipped_in_the_demo():
    with ORACLE.open(encoding="utf-8", newline="") as source:
        records = {row["document_filename"] for row in csv.DictReader(source)} - {""}
    assert len(records) == 8
    shipped = {path for path in (PUBLIC / "demo").rglob("*") if path.is_file()}
    evaluated = {PUBLIC / "demo" / "evidence" / name for name in records}
    # Added only on request, for the contradiction check. It is not part of the evaluated set.
    optional = {PUBLIC / "demo" / "optional" / "09_attendance_register.csv"}
    assert shipped == evaluated | optional
    for path in shipped:
        assert path.read_bytes() == (SAMPLE / path.parent.name / path.name).read_bytes()
    assert not list(PUBLIC.rglob(ORACLE.name))


def test_oracle_covers_each_fictional_rule_once_and_omits_missing_sources():
    rules = json.loads((SAMPLE / "requirements/requirements.json").read_text(encoding="utf-8"))
    buyers = json.loads((SAMPLE / "requirements/buyers.json").read_text(encoding="utf-8"))
    assert all(buyer["fictional"] for buyer in buyers)
    assert {rule["buyer_id"] for rule in rules} == {buyer["key"] for buyer in buyers}
    with ORACLE.open(encoding="utf-8", newline="") as source:
        rows = list(csv.DictReader(source))
    ids = {row["requirement_id"] for row in rows}
    assert len(ids) == len(rows) == len(rules)
    assert ids == {rule["id"] for rule in rules}
    for row in rows:
        if row["expected_status"] == "MISSING":
            assert not row["document_filename"] and not row["source_page"]
        else:
            assert row["document_filename"] and int(row["source_page"]) > 0
