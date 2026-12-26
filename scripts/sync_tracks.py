#!/usr/bin/env python3
"""Independent, read-only release-track snapshots; never rewrite 1.0.0 evidence."""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import re
from pathlib import Path

from sync import RAW, OUT, api, get, paged, load_previous, priority

SOURCE = "https://github.com/jeckodevelopment/jd_learn"
NEXT_REF = "develop/1.1.x"
MAINT_REF = "release/1.0.x"
VERSION = "1.1.0"
REQUIREMENTS = "docs/REQUIREMENTS_STATUS_1.1.0.csv"
TESTS = "docs/RELEASE_TEST_CATALOG_1.1.0.csv"
PLAN = "docs/RELEASE_PR_PLAN_1.1.0.json"
ACCEPTED = {"superata", "accettata", "completata", "verificata"}
IMPLEMENTED = {"completata", "implementata"}
PRIORITIES = {"P0", "P1", "P2"}


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def ref_sha(ref: str):
    sha = api("/git/ref/" + ref).get("object", {}).get("sha")
    if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise RuntimeError(f"Invalid source commit for {ref}")
    return sha


def split_refs(value):
    return [token.strip() for token in value.split(";") if token.strip()]


def unique(rows, key, label):
    result = {}
    for row in rows:
        name = row.get(key)
        if not isinstance(name, str) or not name.strip() or name in result:
            raise RuntimeError(f"Empty or duplicate {label} ID")
        result[name] = row
    if not result:
        raise RuntimeError(f"Missing {label} rows")
    return result


def parse_requirements(text):
    names = {"id": "ID requisito", "area": "Macroarea", "priority": "Priorità",
             "source": "Fonte requisiti e decisioni", "criterion": "Criterio funzionale pianificato",
             "units": "Unità PR previste", "tests": "ID scenari previsti",
             "expected": "Scenari di accettazione", "state": "Stato implementazione iniziale",
             "automatic": "Verifica automatica", "manual": "Accettazione Joomla",
             "prs": "PR implementazione effettiva", "commit": "Commit verificato", "evidence": "Evidenze"}
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or not set(names.values()).issubset(reader.fieldnames):
        raise RuntimeError("Invalid 1.1 requirement columns")
    rows = []
    for row in reader:
        if None in row or any(row[k] is None for k in names.values()):
            raise RuntimeError("Malformed requirement CSV row")
        item = {key: row[col].strip() for key, col in names.items()}
        if item["priority"] not in PRIORITIES or not all(item[k] for k in ("area", "criterion", "state", "manual", "automatic")):
            raise RuntimeError("Missing requirement state, priority or criterion")
        for key in ("units", "tests"):
            item[key] = split_refs(item[key])
        rows.append(item)
    unique(rows, "id", "requirement")
    return rows


def parse_tests(text):
    names = {"id": "ID scenario", "area": "Macroarea", "priority": "Priorità",
             "requirements": "Requisiti 1.1 collegati", "title": "Caso", "setup": "Prerequisiti e attori",
             "steps": "Passi", "expected": "Esito atteso", "kind": "Tipo prova", "state": "Stato",
             "build": "Build/commit osservato", "evidence": "Evidenza"}
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or not set(names.values()).issubset(reader.fieldnames):
        raise RuntimeError("Invalid 1.1 test catalog columns")
    rows = []
    for row in reader:
        if None in row or any(row[k] is None for k in names.values()):
            raise RuntimeError("Malformed test CSV row")
        item = {key: row[col].strip() for key, col in names.items()}
        if item["priority"] not in PRIORITIES or not all(item[k] for k in ("title", "setup", "steps", "expected", "state")):
            raise RuntimeError("Missing test definition")
        item["requirements"] = split_refs(item["requirements"])
        rows.append(item)
    unique(rows, "id", "test")
    return rows


def validate_plan(plan, requirements, tests):
    if (plan.get("schema") != 1 or plan.get("version") != VERSION or plan.get("ref") != NEXT_REF
            or plan.get("milestone", {}).get("title") != VERSION
            or type(plan.get("development_authorized")) is not bool):
        raise RuntimeError("Unexpected 1.1 plan profile")
    units = plan.get("ordered_units")
    if not isinstance(units, list):
        raise RuntimeError("Missing ordered PR plan")
    ui = unique(units, "id", "plan unit")
    ri = unique(requirements, "id", "requirement")
    ti = unique(tests, "id", "test")
    observed = set()
    for unit in units:
        if (unit.get("priority") not in PRIORITIES or not unit.get("title")
                or not isinstance(unit.get("deps"), list) or not set(unit["deps"]) <= observed
                or not isinstance(unit.get("requirements"), list) or not set(unit["requirements"]) <= ri.keys()
                or not isinstance(unit.get("scenarios"), list) or not set(unit["scenarios"]) <= ti.keys()):
            raise RuntimeError(f"Invalid ordered unit {unit['id']}")
        observed.add(unit["id"])
    for row in requirements:
        if (not row["units"] or not row["tests"] or not set(row["units"]) <= ui.keys()
                or not set(row["tests"]) <= ti.keys()):
            raise RuntimeError(f"Unmapped requirement {row['id']}")
        if any(row["id"] not in ti[t]["requirements"] for t in row["tests"]):
            raise RuntimeError(f"Inconsistent test reference {row['id']}")
    for test in tests:
        if not test["requirements"] or not set(test["requirements"]) <= ri.keys():
            raise RuntimeError(f"Unmapped test {test['id']}")
        if any(test["id"] not in ri[k]["tests"] for k in test["requirements"]):
            raise RuntimeError(f"Inconsistent requirement reference {test['id']}")
    return units


def summarizes(rows, tests, units):
    required = [r for r in rows if r["priority"] == "P0"]
    test_required = [t for t in tests if t["priority"] == "P0"]
    def counts(group):
        return {"total":len(group), "implemented":sum(r["state"].lower() in IMPLEMENTED for r in group),
                "accepted":sum(r["manual"].lower() in ACCEPTED for r in group),
                "unreconciled":sum(r["state"].lower() == "da riconciliare" for r in group),
                "notStarted":sum(r["state"].lower() == "non iniziata" for r in group),
                "partial":sum(r["state"].lower() == "parziale" for r in group),
                "failed":sum(r["manual"].lower() in {"fallita", "non superata"} for r in group)}
    return {"required":counts(required), "optional":counts([r for r in rows if r["priority"] != "P0"]),
            "areas":[{"name":area, "optionalTotal":sum(r["priority"] != "P0" for r in rows if r["area"]==area), **counts([r for r in required if r["area"]==area])}
                     for area in dict.fromkeys(r["area"] for r in rows)],
            "tests":{"total":len(tests), "required":len(test_required),
                     "passed":sum(t["state"].lower() in ACCEPTED for t in test_required),
                     "notRun":sum(t["state"].lower() == "non eseguita" for t in tests)},
            "units":{"total":len(units), "integrated":sum(u["observedStatus"] == "integrata" for u in units)}}


def pull_summary(p):
    return {"number":p["number"], "title":p["title"], "url":p["html_url"],
            "status":"merged" if p.get("merged_at") else ("closed" if p["state"] == "closed" else "open"),
            "draft":p.get("draft",False), "updated":p["updated_at"], "mergedAt":p.get("merged_at"),
            "headSha":p.get("head",{}).get("sha"), "base":p.get("base",{}).get("ref"),
            "milestone":(p.get("milestone") or {}).get("title")}


def pulls_for(ref):
    result = paged("/pulls", {"state":"open", "base":ref})
    result += api("/pulls",{"state":"closed", "base":ref, "sort":"updated", "direction":"desc", "per_page":80})
    return [pull_summary(p) for p in result if p.get("base",{}).get("ref")==ref]


def issues_for(matches):
    return [{"number":i["number"],"title":i["title"],"url":i["html_url"],"priority":priority(i.get("labels",[])),
             "milestone":(i.get("milestone") or {}).get("title")}
            for i in paged("/issues",{"state":"open"}) if "pull_request" not in i and matches((i.get("milestone") or {}).get("title") or "")]


def next_snapshot(previous):
    sha=ref_sha("heads/"+NEXT_REF)
    raw=RAW+"/"+sha+"/"
    plan=json.loads(get(raw+PLAN))
    req=parse_requirements(get(raw+REQUIREMENTS))
    tests=parse_tests(get(raw+TESTS))
    units=validate_plan(plan,req,tests)
    prs=[p for p in pulls_for(NEXT_REF) if p["milestone"] == VERSION]
    observed={p["number"]:p for p in prs}
    # The canonical PR plan determines correspondence; titles or GitHub numbers never create a unit.
    for unit in units:
        n=unit.get("github_pr")
        p=observed.get(n) if type(n) is int else None
        unit["observedPr"]=p
        unit["observedStatus"]=("integrata" if p and p["status"]=="merged" else
                               "in revisione" if p and p["status"]=="open" and not p["draft"] else
                               "in corso" if p and p["status"]=="open" else
                               "chiusa senza merge" if p and p["status"]=="closed" else
                               "da verificare" if n else "pianificata")
    result={"schema":1,"version":VERSION,"ref":NEXT_REF,"sourceCommit":sha,"generatedAt":now(),
            "planStatus":plan["status"],"developmentAuthorized":plan["development_authorized"],
            "milestone":plan["milestone"],"counts":summarizes(req,tests,units),"requirements":req,"tests":tests,
            "units":units,"prs":prs,"issues":issues_for(lambda m:m==VERSION),
            "links":{key:SOURCE+"/blob/"+sha+"/docs/"+path for key,path in {
                "plan":"RELEASE_PLAN_1.1.0.md","prPlan":"RELEASE_PR_PLAN_1.1.0.md",
                "matrix":"REQUIREMENTS_STATUS_1.1.0.csv","tests":"RELEASE_TEST_CATALOG_1.1.0.csv",
                "specification":"RELEASE_EXECUTIVE_SPEC_1.1.0.md","engineering":"RELEASE_ENGINEERING_1.1.0.md",
                "dashboard":"RELEASE_DASHBOARD_DESIGN_1.1.0.md"}.items()}}
    stable_history = previous.get("history",[]) if previous and previous.get("schema")==1 else []
    changes=[]
    if not previous or previous.get("sourceCommit") != sha:
        changes.append({"at":result["generatedAt"],"commit":sha,"title":"Piano e registri acquisiti" if not previous else "Aggiornamento sorgente 1.1.x"})
    if previous:
        before={r["id"]:r for r in previous.get("requirements",[])}
        for r in req:
            old=before.get(r["id"])
            if old and (old["state"],old["manual"])!=(r["state"],r["manual"]):
                changes.append({"at":result["generatedAt"],"commit":sha,"title":r["id"],
                                "detail":f"{old['state']} / {old['manual']} → {r['state']} / {r['manual']}"})
    result["history"]=(changes+stable_history)[:200]
    return result


def maintenance_snapshot():
    sha=ref_sha("heads/"+MAINT_REF)
    baseline=ref_sha("tags/v1.0.0")
    prs=pulls_for(MAINT_REF)
    issues=issues_for(lambda m:bool(re.fullmatch(r"1\.0\.(?:[1-9]\d*|x)",m)))
    releases=[{"version":r["tag_name"],"url":r["html_url"],"publishedAt":r["published_at"]}
              for r in paged("/releases") if re.fullmatch(r"v1\.0\.\d+",r.get("tag_name",""))
              and not r.get("draft") and not r.get("prerelease") and r.get("published_at")]
    releases.sort(key=lambda r:r["publishedAt"],reverse=True)
    return {"schema":1,"version":"1.0.x","ref":MAINT_REF,"sourceCommit":sha,
            "baselineCommit":baseline,"generatedAt":now(),"prs":prs,"issues":issues,"releases":releases}


def atomic(path:Path,data):
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    tmp.replace(path)


def refresh(track,out=OUT):
    out.mkdir(exist_ok=True,parents=True)
    path=out/f"{track}.json"
    status_path=out/f"{track}-status.json"
    old=load_previous(path)
    try:
        data=next_snapshot(old) if track=="release-1.1.0" else maintenance_snapshot()
        atomic(path,data)
        atomic(status_path,{"schema":1,"track":track,"state":"ok","checkedAt":now(),"sourceCommit":data["sourceCommit"]})
        print(f"Refreshed {track} from {data['sourceCommit']}")
        return True
    except Exception as error:
        # Never replace the last valid dataset with a failed acquisition.
        atomic(status_path,{"schema":1,"track":track,"state":"failed","checkedAt":now(),"sourceCommit":(old or {}).get("sourceCommit"),"message":"Acquisizione o validazione non riuscita; ultimo snapshot valido conservato."})
        print(f"{track}: {type(error).__name__}: {error}",flush=True)
        return False


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--track",choices=["release-1.1.0","maintenance-1.0.x","all"],default="all")
    parser.add_argument("--out",type=Path,default=OUT)
    ns=parser.parse_args()
    tracks=("release-1.1.0","maintenance-1.0.x") if ns.track=="all" else (ns.track,)
    results=[refresh(track,ns.out) for track in tracks]
    return 0 if all(results) else 1


if __name__=="__main__":
    raise SystemExit(main())
