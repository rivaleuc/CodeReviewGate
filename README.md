# CodeReviewGate

**An approval gate where GenLayer consensus is the reviewer.**

Submit a change (a title, a spec of what it should do, and the code). `review` has every validator
independently review the code against the spec for correctness, security and quality and decide
**approved / needs_changes** with concrete findings; the result is accepted only when validators agree
on the **decision** (comparative equivalence). A `needs_changes` change can be `revise`d and
re-reviewed — a real merge gate, not a one-shot score.

The verb is **"gate a change until consensus approves"** — the decision defaults **closed**
(needs_changes), so nothing merges on an unclear or failed review.

- **Live demo:** https://codereviewgate.pages.dev
- **Contract (Bradbury, chain 4221):** `0xd8EB3Cef9AC665f333A49e9f4Ee2b8e2CE905c22`
- **Deployed from:** `rivale` (`0xc388…51A44`)
- **Explorer:** https://explorer-bradbury.genlayer.com/contract/0xd8EB3Cef9AC665f333A49e9f4Ee2b8e2CE905c22

---

## Why GenLayer is essential

Code review is judgment over correctness and intent — not something a deterministic EVM can perform.
GenLayer has multiple validators review the same change and agree before it passes, making the gate
decentralized and reproducible, with a revise→re-review loop like a real PR.

## Workflow

| Step | Method | What happens |
| --- | --- | --- |
| Submit | `submit_change(title, spec, code)` | Opens a change for review. |
| Review | `review(id)` | Consensus decision approved/needs_changes + findings. |
| Revise | `revise(id, code)` | Address findings, re-open for review (loop). |
| Read | `get_change(id)` / `stats()` | Decision, findings, revision count. |

### Correctness check

`_review` wraps the decision in **`gl.eq_principle.prompt_comparative`** — principle: *"the decision
(approved / needs_changes) must be identical across validators."* `validate_review` enforces the
decision enum + a findings list + non-empty summary; `normalize_review` maps `needs-changes`/`needs
changes` variants and defaults the unclear case to **needs_changes** (gate closed). `revise` only works
on a `needs_changes` change. Unit-tested incl. the submit→review→revise→approve gate loop.

## Architecture

```
CodeReviewGate/
├── contracts/code_review_gate.py  ← GenLayer Intelligent Contract (consensus review gate + revise loop)
├── tests/                         ← pytest: review guards + gate loop incl. approval + revise guard
└── app/                           ← React + Vite + Tailwind v4 + Framer Motion (21st.dev style)
                                     github green/blue theme, PR-style gate with findings + revise box
```

## Tests

```bash
cd CodeReviewGate
python3 -m venv .venv && .venv/bin/pip install pytest -q
.venv/bin/python -m pytest tests/ -q
```
Covers `normalize_review` / `validate_review`, the full **submit → review(needs_changes) → revise →
review(approved)** loop, and a revise guard (shim auto-inits `TreeMap`). **On-chain smoke-tested:**
`submit_change` write + `get_change` read verified live on Bradbury.

## Deploy

```bash
genlayer deploy --contract contracts/code_review_gate.py
```
