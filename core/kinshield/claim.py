"""Proof pack for a coerced or fraudulent payment.

RBI's directions of 24 June 2026 (RBI/2026-27/167), in force from 1 January 2027, are reported to
protect customers whose payment was approved under coercion or duress, not only unauthorised ones.
A PIN log cannot show duress. This pack can: what the stranger said, which part of the payment came from
the stranger, unusual timing, whether the family was asked, each with a receipt that verifies offline.

The figures below come from published summaries, not from the directions themselves. A bank must check
the original text; every pack says so."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from .translog import verify_receipt

IST = timezone(timedelta(hours=5, minutes=30))
RULES = {"ref": "RBI/2026-27/167", "from": "2027-01-01", "report_days": 5, "loss_cap": 50_000_00, "share_pct": 85, "pay_cap": 25_000_00,
         "settle_days": 45, "settle_days_cross_border": 60, "status": "from published summaries; confirm against the RBI text"}


def estimate(net_loss: int, paid_at: float, reported_at: float) -> dict:
    """Possible small-value compensation in paise."""
    paid, rep = (datetime.fromtimestamp(t, IST).date() for t in (paid_at, reported_at))
    no = lambda why: {"paise": 0, "why": why}  # noqa: E731
    if paid.isoformat() < RULES["from"]:
        return no("The payment was made before the new rules start on 1 January 2027.")
    if net_loss > RULES["loss_cap"]:
        return no("The loss is above ₹50,000, so the small-value scheme does not apply. Other protection may.")
    if (rep - paid).days > RULES["report_days"]:
        return no("It was reported after five days.")
    return {"paise": min(net_loss * RULES["share_pct"] // 100, RULES["pay_cap"]), "why": "85% of the net loss, at most ₹25,000. Once in a lifetime."}


def pack(receipts: list[dict], bank_key: bytes, *, reported_at: float, recovered: int = 0, complaint: str | None = None) -> dict:
    bad = [i for i, r in enumerate(receipts) if not verify_receipt(r, bank_key)]
    if bad or not receipts:
        raise ValueError(f"receipt {bad[0] + 1} does not verify" if bad else "no receipts")
    ds = [r["entry"] for r in receipts if r["entry"].get("t") == "decision"]
    if not ds:
        raise ValueError("no payment among the receipts")
    signs = []
    for d in ds:
        for f in d["found"]:
            if f["act"] != "pay":
                signs.append({"decision": d["id"], "check": f["check"], "what": f["why"], **({"source": f["src"]} if f.get("src") else {})})
    lost = max(sum(d["pay"]["paise"] for d in ds) - recovered, 0)
    first = min(d["ts"] for d in ds)
    kinds = {s["check"] for s in signs}
    duress = "strong" if "pressure" in kinds and any(k.startswith("origin") for k in kinds) else "some" if signs else "none recorded"
    settle = datetime.fromtimestamp(reported_at, IST).date() + timedelta(days=RULES["settle_days"])
    return {"payments": [{"id": d["id"], "to": d["pay"]["pa"], "paise": d["pay"]["paise"], "ts": d["ts"], "advice_given": d["act"]} for d in ds],
            "net_loss_paise": lost, "signs_of_duress": signs, "strength": duress, "complaint": complaint,
            "bank_must_settle_by": settle.isoformat(), "possible_compensation": estimate(lost, first, reported_at), "rules": RULES,
            "receipts": receipts, "note": "These are recorded signals, not a legal finding. A person at the bank decides."}
