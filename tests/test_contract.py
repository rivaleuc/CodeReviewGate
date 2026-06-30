"""CodeReviewGate tests: review guards + submit→review→revise gate loop incl. an approval."""


def test_normalize_review(contract):
    n = contract.normalize_review
    assert n({"decision": "approved", "findings": ["nit"], "summary": "lgtm"})["decision"] == "approved"
    assert n({"decision": "needs-changes", "findings": [], "summary": "x"})["decision"] == "needs_changes"
    assert n({"decision": "NEEDS CHANGES", "findings": [], "summary": "x"})["decision"] == "needs_changes"
    assert n({})["decision"] == "needs_changes"        # gate defaults closed
    assert n({"findings": ["a"] * 20, "summary": "x", "decision": "approved"})["findings"].__len__() == 8

def test_validate_review(contract):
    v = contract.validate_review
    assert v({"decision": "approved", "findings": [], "summary": "ok"})
    assert not v({"decision": "merge", "findings": [], "summary": "x"})
    assert not v({"decision": "approved", "findings": "nope", "summary": "x"})
    assert not v({"decision": "approved", "findings": [], "summary": "  "})


def _new(contract):
    return contract, contract.CodeReviewGate()

def test_gate_loop(contract):
    mod, c = _new(contract)
    cid = c.submit_change("Add login", "Validate password and rate-limit attempts", "def login(p): return True")
    out = c.review(cid)
    assert out["decision"] == "needs_changes"     # offline default — gate closed
    ch = c.get_change(cid)
    assert ch["state"] == "reviewed"
    # revise + re-open
    r = c.revise(cid, "def login(p):\n  if not strong(p): raise\n  ratelimit()\n  return verify(p)")
    assert r["revisions"] == 1 and c.get_change(cid)["state"] == "pending"
    # now validators approve
    mod.gl.nondet.exec_prompt = staticmethod(lambda *a, **k: {"decision": "approved", "findings": [], "summary": "meets spec"})
    c.review(cid)
    assert c.get_change(cid)["decision"] == "approved"
    assert c.stats()["approved"] == 1
    mod.gl.nondet.exec_prompt = staticmethod(lambda *a, **k: {})

def test_cannot_revise_approved(contract):
    mod, c = _new(contract)
    cid = c.submit_change("t", "spec", "code")
    mod.gl.nondet.exec_prompt = staticmethod(lambda *a, **k: {"decision": "approved", "findings": [], "summary": "ok"})
    c.review(cid)
    try:
        c.revise(cid, "new"); assert False, "cannot revise an approved change"
    except Exception:
        pass
    mod.gl.nondet.exec_prompt = staticmethod(lambda *a, **k: {})
