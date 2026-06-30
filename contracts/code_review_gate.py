# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
"""
CodeReviewGate — an approval gate where GenLayer consensus is the reviewer.

Submit a change (a title, a spec of what it should do, and the code). `review`
has every validator independently review the code against the spec for
correctness, security and quality and decide approved / needs_changes with
concrete findings; the result is accepted only when validators agree on the
DECISION (comparative equivalence). A `needs_changes` change can be `revise`d and
re-reviewed — a real merge gate, not a one-shot score.

The verb is "gate a change until consensus approves" — the decision defaults
closed (needs_changes) so nothing merges on an unclear or failed review.
"""
import json
from genlayer import *

DECISIONS = ("approved", "needs_changes")


def _strlist(x, limit=8):
    if not isinstance(x, list):
        return []
    out = []
    for it in x:
        s = str(it).strip()
        if s:
            out.append(s[:200])
        if len(out) >= limit:
            break
    return out


def normalize_review(raw) -> dict:
    if not isinstance(raw, dict):
        raw = {}
    decision = str(raw.get("decision", "")).strip().lower().replace("-", "_").replace(" ", "_")
    if decision not in DECISIONS:
        decision = "needs_changes"        # gate defaults closed
    summary = raw.get("summary")
    summary = summary[:500] if isinstance(summary, str) and summary.strip() else "no summary"
    return {"decision": decision, "findings": _strlist(raw.get("findings")), "summary": summary}


def validate_review(data) -> bool:
    if not isinstance(data, dict):
        return False
    if data.get("decision") not in DECISIONS:
        return False
    if not isinstance(data.get("findings"), list):
        return False
    s = data.get("summary")
    return isinstance(s, str) and bool(s.strip())


class CodeReviewGate(gl.Contract):
    changes: TreeMap[str, str]
    change_count: u256
    approved_count: u256
    review_count: u256

    def __init__(self):
        self.change_count = u256(0)
        self.approved_count = u256(0)
        self.review_count = u256(0)

    @gl.public.write
    def submit_change(self, title: str, spec: str, code: str) -> str:
        title = str(title).strip()
        spec = str(spec).strip()
        code = str(code).strip()
        if not title or not spec or not code:
            raise Exception("title, spec and code required")
        key = str(int(self.change_count))
        rec = {
            "author": str(gl.message.sender_address),
            "title": title[:160],
            "spec": spec[:1000],
            "code": code[:4000],
            "state": "pending",        # pending -> reviewed (approved | needs_changes)
            "decision": "",
            "findings": [],
            "summary": "",
            "revisions": 0,
        }
        self.changes[key] = json.dumps(rec)
        self.change_count += u256(1)
        return key

    @gl.public.write
    def review(self, change_id: str) -> dict:
        change_id = str(change_id)
        if change_id not in self.changes:
            raise Exception("unknown change")
        c = json.loads(self.changes[change_id])
        if c["state"] != "pending":
            raise Exception("not pending review")
        res = self._review(c["title"], c["spec"], c["code"])
        was_approved = c["decision"] == "approved"
        c["decision"] = res["decision"]
        c["findings"] = res["findings"]
        c["summary"] = res["summary"]
        c["state"] = "reviewed"
        self.changes[change_id] = json.dumps(c)
        self.review_count += u256(1)
        if res["decision"] == "approved" and not was_approved:
            self.approved_count += u256(1)
        return {"change": change_id, "decision": res["decision"], "findings": res["findings"]}

    @gl.public.write
    def revise(self, change_id: str, code: str) -> dict:
        """Address findings and re-open for review (only if it needs changes)."""
        change_id = str(change_id)
        if change_id not in self.changes:
            raise Exception("unknown change")
        c = json.loads(self.changes[change_id])
        if not (c["state"] == "reviewed" and c["decision"] == "needs_changes"):
            raise Exception("only a needs_changes review can be revised")
        code = str(code).strip()
        if not code:
            raise Exception("revised code required")
        c["code"] = code[:4000]
        c["state"] = "pending"
        c["decision"] = ""
        c["findings"] = []
        c["revisions"] = int(c["revisions"]) + 1
        self.changes[change_id] = json.dumps(c)
        return {"change": change_id, "revisions": c["revisions"]}

    def _review(self, title: str, spec: str, code: str) -> dict:
        def do_review() -> str:
            prompt = f"""You are a senior code reviewer acting as a merge gate. Review the CODE against the SPEC
for correctness, security, and quality.

CHANGE: {title}

SPEC (what it must do):
{spec}

CODE:
{code}

Decide "approved" only if it correctly and safely meets the spec; else "needs_changes" with concrete findings.
Reply ONLY JSON: {{"decision":"approved|needs_changes","findings":["..."],"summary":"<short>"}}"""
            raw = gl.nondet.exec_prompt(prompt, response_format="json")
            if not isinstance(raw, dict):
                try:
                    raw = json.loads(str(raw))
                except Exception:
                    raw = {}
            return json.dumps(normalize_review(raw))

        result = gl.eq_principle.prompt_comparative(
            do_review,
            principle="The 'decision' (approved / needs_changes) must be identical across validators. Findings and summary wording may differ.",
        )
        data = json.loads(result) if isinstance(result, str) else result
        if not validate_review(data):
            data = normalize_review(data if isinstance(data, dict) else {})
        return data

    @gl.public.view
    def get_change(self, change_id: str) -> dict:
        change_id = str(change_id)
        if change_id not in self.changes:
            return {"exists": False}
        c = json.loads(self.changes[change_id])
        c["exists"] = True
        return c

    @gl.public.view
    def stats(self) -> dict:
        return {"total_changes": int(self.change_count), "approved": int(self.approved_count), "reviews": int(self.review_count)}
