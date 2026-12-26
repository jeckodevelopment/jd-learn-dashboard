#!/usr/bin/env python3
"""Produce a public, source-linked JD Learn release snapshot. Fail on missing required data."""
import csv
import datetime as dt
import io
import json
import math
import os
from pathlib import Path
from urllib.parse import urlencode
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BASE = "https://api.github.com/repos/jeckodevelopment/jd_learn"
RAW = "https://raw.githubusercontent.com/jeckodevelopment/jd_learn"
OUT = Path(__file__).resolve().parents[1] / "data"

def get(url):
    headers = {"User-Agent": "JDLearnDashboard/2.0", "Accept": "application/vnd.github+json"}
    token = os.getenv("GITHUB_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(url, headers=headers), timeout=35) as response:
        return response.read().decode("utf-8-sig")

def api(path, params=None):
    query = ("?" + urlencode(params)) if params else ""
    return json.loads(get(BASE + path + query))

def paged(path, params=None, limit=1000):
    result = []
    for page in range(1, 21):
        rows = api(path, {**(params or {}), "per_page": 100, "page": page})
        if not isinstance(rows, list):
            raise RuntimeError("Unexpected GitHub API response")
        result.extend(rows)
        if len(result) > limit:
            raise RuntimeError("Pagination limit reached; refusing incomplete data")
        if len(rows) < 100:
            return result
    raise RuntimeError("Pagination exhausted")

def priority(labels):
    names = [v.get("name", "") for v in labels]
    return next((p for p in ("P0", "P1", "P2") if p in names), "Non assegnata")

def load_previous(path):
    """Only compare against a previously committed, valid snapshot."""
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return None

def release_progress_events(old_snapshot, old_rows, new_snapshot, new_rows):
    if not isinstance(old_snapshot, dict) or not isinstance(old_rows, list):
        return []
    before = {r["id"]: r for r in old_rows if isinstance(r, dict) and r.get("id")}
    events = []
    when = new_snapshot["generatedAt"]
    commit = new_snapshot["sourceCommit"]
    for row in new_rows:
        old = before.get(row["id"])
        if not old:
            events.append({"type": "requirement_added", "at": when, "commit": commit,
                           "id": row["id"], "to": row["state"]})
        elif old.get("state") != row["state"]:
            events.append({"type": "requirement_changed", "at": when, "commit": commit,
                           "id": row["id"], "from": old.get("state"), "to": row["state"]})
    prior_prs = {p["number"] for p in old_snapshot.get("prs", []) if p.get("status") == "merged"}
    for pr in new_snapshot.get("prs", []):
        if pr.get("status") == "merged" and pr["number"] not in prior_prs:
            merged_at = pr.get("mergedAt") or ""
            if merged_at and merged_at > old_snapshot.get("generatedAt", "")[:19]:
                events.append({"type": "pr_merged", "at": merged_at, "commit": commit,
                               "number": pr["number"], "title": pr["title"], "url": pr["url"]})
    old_progress = old_snapshot.get("progress")
    new_progress = new_snapshot.get("progress")
    if old_progress is not None and new_progress is not None and old_progress != new_progress:
        events.append({"type": "estimate_changed", "at": when, "commit": commit,
                       "from": old_progress, "to": new_progress,
                       "asOf": new_snapshot.get("progressAsOf")})
    return events

def validate_macroareas(requirements, progress):
    scopes = {"1.0.0", "Misto", "Fase 2"}
    if any(row["scope"] not in scopes for row in requirements):
        raise RuntimeError("Unknown canonical requirement scope")
    ids = {row["id"] for row in requirements}
    if "" in ids or len(ids) != len(requirements):
        raise RuntimeError("Empty or duplicate canonical requirement ID")
    expected = sum(row["scope"] in {"1.0.0", "Misto"} for row in requirements)
    areas = progress.get("macroareas")
    if not expected or not isinstance(areas, list) or not areas:
        raise RuntimeError("Missing canonical macroarea reconciliation")
    seen, count, weighted = set(), 0, 0
    for area in areas:
        if not isinstance(area, dict):
            raise RuntimeError("Invalid macroarea entry")
        key = area.get("id")
        total = area.get("requirements")
        percent = area.get("development_evidence_floor_percent")
        if (not isinstance(key, str) or not key or key in seen
                or type(total) is not int or total < 0
                or type(percent) not in (int, float) or not 0 <= percent <= 100):
            raise RuntimeError("Invalid or duplicate macroarea entry")
        seen.add(key)
        count += total
        weighted += total * percent
    if count != expected:
        raise RuntimeError(f"Macroarea count {count} differs from {expected} in-scope CSV requirements")
    canonical = progress.get("development_evidence_floor_percent")
    # Areas and global totals are independently rounded to two decimals.
    if (type(canonical) not in (int, float) or not 0 <= canonical <= 100
            or not math.isclose(weighted / count, canonical, rel_tol=0, abs_tol=0.010001)):
        raise RuntimeError("Weighted macroarea progress disagrees with canonical progress")
    return areas


def validate_manual_qa(requirements, qa, current_acceptance):
    if qa.get("schema") != 1 or not isinstance(qa.get("cases"), list):
        raise RuntimeError("Unsupported manual QA evidence registry")
    known_ids = {r["id"] for r in requirements}
    cases_by_id = {}
    allowed_results = {"passed", "failed", "blocked", "not_run"}
    for case in qa["cases"]:
        case_id = case.get("id")
        refs = case.get("requirement_ids")
        build = case.get("build")
        if not isinstance(case_id, str) or not case_id or case_id in cases_by_id:
            raise RuntimeError("Empty or duplicate QA case ID")
        cases_by_id[case_id] = case
        if not isinstance(refs, list) or not refs or any(r not in known_ids for r in refs):
            raise RuntimeError("QA case references unknown requirements")
        if case.get("result") not in allowed_results or case.get("scope") not in {"partial", "full"}:
            raise RuntimeError("Unknown QA evidence result or scope")
        if not isinstance(build, dict) or not isinstance(case.get("tested_at"), str) or not case.get("evidence_url"):
            raise RuntimeError("QA record missing build, date or evidence reference")
        dt.date.fromisoformat(case["tested_at"])
        if not case["evidence_url"].startswith("https://github.com/jeckodevelopment/jd_learn/"):
            raise RuntimeError("QA evidence URL must point to a project source")
        artifact_url = build.get("artifact_url")
        if artifact_url and not artifact_url.startswith("https://github.com/jeckodevelopment/jd_learn/actions/"):
            raise RuntimeError("QA artifact URL must point to a project build")

    # A full pass is an observation at a point in time. A later regression may
    # downgrade the requirement without invalidating that historic QA record.
    # Only the canonical current index determines which observations count now.
    accepted_states = {"accettata", "superata", "completata", "verificata"}
    current_ids = {row["id"] for row in requirements
                   if row["manual"].strip().lower() in accepted_states}
    if not isinstance(current_acceptance, dict):
        raise RuntimeError("Missing canonical current full acceptance index")
    if set(current_acceptance) != current_ids:
        missing = ", ".join(sorted(current_ids - set(current_acceptance))) or "-"
        extra = ", ".join(sorted(set(current_acceptance) - current_ids)) or "-"
        raise RuntimeError(f"Current full acceptance disagrees with canonical CSV "
                           f"(missing: {missing}; extra: {extra})")
    for requirement_id, entry in current_acceptance.items():
        if not isinstance(entry, dict) or not isinstance(entry.get("evidence_case"), str):
            raise RuntimeError(f"Malformed current full acceptance entry for {requirement_id}")
        case = cases_by_id.get(entry["evidence_case"])
        report = entry.get("report")
        if (case is None or requirement_id not in case["requirement_ids"]
                or case["scope"] != "full" or case["result"] != "passed"
                or case["tested_at"] != entry.get("tested_at")
                or case["build"] != entry.get("build")
                or entry.get("scope") != "1.0.0"
                or not isinstance(report, str) or not report.startswith("docs/")
                or not case["evidence_url"].split("#", 1)[0].endswith("/" + report)):
            raise RuntimeError(f"Invalid current full acceptance evidence for {requirement_id}")


def release_readiness(record, requirements, qa, progress, manual_acceptance, releases, source_commit):
    """Report reconciled evidence, never turn product acceptance into publication."""
    if not isinstance(releases, list):
        raise RuntimeError("Unexpected GitHub Releases response")
    public = next((r for r in releases if r.get("tag_name") == "v1.0.0"
                   and not r.get("draft") and not r.get("prerelease")
                   and r.get("published_at")), None)
    result = {
        "publication": {
            "state": "published" if public else "not_published",
            "url": public.get("html_url") if public else None,
            "publishedAt": public.get("published_at") if public else None,
        }
    }
    if record is None:
        return result
    if record.get("schema") != 1 or record.get("version") != "1.0.0":
        raise RuntimeError("Unknown release readiness record")
    source = "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/"
    def evidence(path):
        if not isinstance(path, str) or not path.startswith("docs/") or ".." in path.split("/"):
            raise RuntimeError("Invalid readiness evidence path")
        return source + path
    plan = record["plan_review"]
    total = sum(row["scope"] in {"1.0.0", "Misto"} for row in requirements)
    aligned = (plan.get("state") == "reconciled"
               and plan.get("total_requirements") == total
               and plan.get("accepted_requirements") == manual_acceptance.get("requirements_passed")
               and plan.get("development_percent") == progress)
    result["plan"] = {"state": "reconciled" if aligned else "review_required",
                      "reviewedOn": record.get("reviewed_on"), "url": evidence(plan["evidence"])}
    install = record["installation"]
    case = next((c for c in qa["cases"] if c.get("id") == install.get("evidence_case")
                 and c.get("result") == "passed" and c.get("scope") == "full"
                 and "REL-01" in c.get("requirement_ids", [])
                 and c.get("build", {}).get("version") == "1.0.0"), None)
    if install.get("state") == "candidate_verified" and case:
        result["installation"] = {"state": "candidate_verified", "note": install["note"],
                                  "url": case["evidence_url"]}
        result["candidate"] = {"version": case["build"]["version"], "testedAt": case["tested_at"],
                               "url": case["build"].get("artifact_url"), "evidence": case["evidence_url"]}
    security = record["security"]
    security_rows = [r for r in requirements if r["scope"] in {"1.0.0", "Misto"}
                     and r["area"] in {"SEC", "SECDEV", "PRI", "ACC", "SIC", "ACL"}]
    accepted = bool(security_rows) and all(r["manual"].strip().lower() in
              {"superata", "accettata", "completata", "verificata"} for r in security_rows)
    result["security"] = {
        "state": security["state"] if accepted else "review_required",
        "note": security["note"] if accepted else "Accettazione prodotto da verificare nella matrice.",
        "url": evidence(security["evidence"])
    }
    return result


def main():
    source_commit = api("/git/ref/tags/v1.0.0").get("object", {}).get("sha")
    if not isinstance(source_commit, str) or len(source_commit) != 40:
        raise RuntimeError("Missing canonical source commit")
    raw = RAW + "/" + source_commit
    rows = list(csv.DictReader(io.StringIO(get(raw + "/docs/REQUIREMENTS_STATUS.csv"))))
    if not rows or "Requisito" not in rows[0] or "Stato implementazione" not in rows[0]:
        raise RuntimeError("Missing canonical requirement columns")
    evidence = json.loads(get(raw + "/docs/IMPLEMENTATION_EVIDENCE.json"))
    requirements = [{
        "id": r.get("Requisito", "").strip(),
        "area": r.get("Requisito", "").split("-", 1)[0],
        "state": r.get("Stato implementazione", ""),
        "scope": r.get("Perimetro 1.0.0", ""),
        "manual": r.get("Accettazione Joomla", ""),
        "prs": r.get("PR implementazione", ""),
        "todo": r.get("Residui implementativi 1.0.0", ""),
        "tests": r.get("Verifiche residue 1.0.0", ""),
        "criteria": r.get("Criteri 1.0.0", ""),
    } for r in rows]
    if any(not r["id"] for r in requirements):
        raise RuntimeError("Empty requirement ID")
    qa = json.loads(get(raw + "/docs/MANUAL_QA_EVIDENCE.json"))
    validate_manual_qa(requirements, qa, evidence.get("full_requirement_acceptance"))
    pulls = paged("/pulls", {"state": "open", "base": "main", "sort": "updated", "direction": "desc"})
    pulls = [p for p in pulls if (p.get("milestone") or {}).get("title") == "1.0.0"]
    # The dashboard displays only the 80 most recently updated closed PRs.
    # Ask GitHub for exactly that window instead of enumerating all history.
    closed = api("/pulls", {"state": "closed", "base": "main", "sort": "updated", "direction": "desc", "per_page": 80, "page": 1})
    if not isinstance(closed, list) or len(closed) > 80:
        raise RuntimeError("Unexpected recent closed pull requests response")
    pull_items = pulls + [p for p in closed if (p.get("milestone") or {}).get("title") == "1.0.0"]
    prs = [{
        "number": p["number"], "title": p["title"], "url": p["html_url"],
        "status": "merged" if p.get("merged_at") else ("closed" if p["state"] == "closed" else "open"),
        "draft": p.get("draft", False), "updated": p["updated_at"],
        "mergedAt": p.get("merged_at"), "labels": [v["name"] for v in p.get("labels", [])],
        "milestone": (p.get("milestone") or {}).get("title"),
        "headSha": (p.get("head") or {}).get("sha"),
    } for p in pull_items]
    issues_raw = paged("/issues", {"state": "open", "sort": "updated", "direction": "desc"})
    issues = [{
        "number": i["number"], "title": i["title"], "url": i["html_url"],
        "priority": priority(i.get("labels", [])),
        "labels": [v["name"] for v in i.get("labels", [])],
        "updated": i.get("updated_at"),
        "milestone": (i.get("milestone") or {}).get("title"),
    } for i in issues_raw if "pull_request" not in i and (i.get("milestone") or {}).get("title") == "1.0.0"]
    runs = api("/actions/runs", {"per_page": 100}).get("workflow_runs", [])
    by_sha = {}
    for run in runs:
        sha = run.get("head_sha")
        if sha and sha not in by_sha:
            by_sha[sha] = {
                "status": run.get("status"), "conclusion": run.get("conclusion"),
                "url": run.get("html_url"),
            }
    for pr in prs:
        pr["ci"] = by_sha.get(pr["headSha"], {"status": "unknown", "conclusion": None, "url": None})
    artifacts = api("/actions/artifacts", {"per_page": 100}).get("artifacts", [])
    packages = [a for a in artifacts if a.get("name", "").startswith("JD-Learn-") and not a.get("expired")
                and (a.get("workflow_run") or {}).get("head_sha") == source_commit]
    packages.sort(key=lambda a: a.get("created_at", ""), reverse=True)
    latest = packages[0] if packages else None
    reconciliation = json.loads(get(raw + "/docs/REQUIREMENTS_RECONCILIATION.json"))
    reconciliation_progress = reconciliation.get("implementation_progress") or {}
    macroareas = validate_macroareas(requirements, reconciliation_progress)
    estimate = evidence.get("current_implementation_estimate") or {}
    progress = estimate.get("development_evidence_floor_percent", estimate.get("percent"))
    manual_progress = estimate.get("manual_acceptance_coverage_percent")
    manual_acceptance = estimate.get("manual_acceptance") or {}
    estimate_basis = estimate.get("basis", "")
    for label, value in (("development", progress), ("manual acceptance", manual_progress)):
        if not isinstance(value, (int, float)) or not 0 <= value <= 100:
            raise RuntimeError("Missing or invalid " + label + " progress evidence")
    if progress != reconciliation_progress["development_evidence_floor_percent"]:
        raise RuntimeError("Implementation evidence disagrees with canonical reconciliation")
    if not isinstance(manual_acceptance, dict):
        raise RuntimeError("Missing manual acceptance summary")
    try:
        readiness_record = json.loads(get(raw + "/docs/RELEASE_READINESS_1.0.0.json"))
    except HTTPError as error:
        if error.code != 404:
            raise
        readiness_record = None
    readiness = release_readiness(readiness_record, requirements, qa, progress, manual_acceptance,
                                  paged("/releases"), source_commit)
    snapshot = {
        "schema": 2,
        "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "source": "https://github.com/jeckodevelopment/jd_learn",
        "sourceCommit": source_commit,
        "progress": progress,  # Backward-compatible alias for development progress.
        "developmentProgress": progress,
        "manualAcceptanceProgress": manual_progress,
        "manualAcceptance": manual_acceptance,
        "macroareas": macroareas,
        "progressAsOf": evidence.get("updated_at"),
        "progressBasis": estimate_basis,
        "counts": {
            "requirements": len(requirements),
            "prOpen": len(pulls),
            "issuesOpen": len(issues),
            "p0": sum(i["priority"] == "P0" for i in issues),
            "p1": sum(i["priority"] == "P1" for i in issues),
        },
        "prs": prs, "issues": issues,
        "releaseReadiness": readiness,
        "manualQa": {"schema": 1, "updatedAt": qa.get("updated_at"), "cases": qa["cases"]},
        "package": ({
            "name": latest["name"],
            "createdAt": latest.get("created_at"),
            "url": "https://github.com/jeckodevelopment/jd_learn/actions/runs/" +
                str((latest.get("workflow_run") or {}).get("id")) + "/artifacts/" + str(latest["id"])
        } if latest else None),
        "links": {
            "plan": "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/docs/STABLE_1.0.0_PR_PLAN.md",
            "matrix": "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/docs/REQUIREMENTS_STATUS.csv",
            "evidence": "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/docs/IMPLEMENTATION_EVIDENCE.json",
            "testbook": "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/docs/QA_TESTBOOK.md",
            "securityGate": "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/docs/SECURITY_PRIVACY_RELEASE_GATE_1.0.0.md",
            "qaRegistry": "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/docs/MANUAL_QA_EVIDENCE.json",
            "qaGuide": "https://github.com/jeckodevelopment/jd_learn/blob/" + source_commit + "/docs/MANUAL_QA_EVIDENCE.md",
        }
    }
    OUT.mkdir(exist_ok=True)
    prior_snapshot = load_previous(OUT / "snapshot.json")
    prior_rows = load_previous(OUT / "requirements.json")
    if isinstance(prior_snapshot, dict):
        known = {p["number"] for p in snapshot["prs"]}
        archived = [p for p in prior_snapshot.get("prs", [])
                    if p.get("milestone") == "1.0.0" and p.get("status") in {"merged","closed"} and p["number"] not in known]
        snapshot["prs"] += archived[:max(0, 80 - sum(p["status"] != "open" for p in snapshot["prs"]))]
    prior_history = load_previous(OUT / "history.json") or {"schema": 1, "events": []}
    if prior_history.get("schema") != 1 or not isinstance(prior_history.get("events"), list):
        raise RuntimeError("Invalid dashboard history format")
    changes = release_progress_events(prior_snapshot, prior_rows, snapshot, requirements)
    # Baseline is the first observed dataset; we cannot reconstruct earlier
    # requirement transitions from current data or PR titles.
    history = {
        "schema": 1,
        "baselineAt": prior_history.get("baselineAt") or (prior_snapshot or snapshot)["generatedAt"],
        "generatedAt": snapshot["generatedAt"],
        "events": (changes + prior_history["events"])[:200],
    }
    (OUT / "history.json").write_text(json.dumps(history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "snapshot.json").write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "requirements.json").write_text(json.dumps(requirements, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Synchronized", len(requirements), "requirements,", len(prs), "PR,", len(issues), "issues")

if __name__ == "__main__":
    main()

# Manual refresh trigger: 2026-11-17 22:49 Europe/Rome; no functional change.
