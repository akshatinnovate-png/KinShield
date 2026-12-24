"""Proof pack for a coerced or fraudulent payment.

RBI/2026-27/167 (24 June 2026) covers payments made on or after 1 January 2027. Its paragraph 4(15A) counts a
payment the customer approved "under coercion or duress from the third-party" as a fraudulent one, and 76K puts the
burden of proving the customer liable on the bank. A PIN log cannot show duress. This pack can: what the stranger said,
which part of the payment came from the stranger, unusual timing, whether the family was asked, each with a receipt
that verifies offline.

We read the figures below in RBI's own text for commercial banks. Other kinds of bank have their own versions.
rbi.org.in/Scripts/NotificationUser.aspx?Id=13543"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from .translog import verify_receipt

IST = timezone(timedelta(hours=5, minutes=30))
RULES = {"ref": "RBI/2026-27/167", "from": "2027-01-01", "until": "2027-12-31", "report_days": 5, "loss_cap": 50_000_00, "share_pct": 85, "pay_cap": 25_000_00,
         "settle_days": 45, "settle_days_cross_border": 60, "paragraphs": "4(15A), 76K to 76U", "for": "commercial banks",
         "url": "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13543"}
MUST = "Report it to 1930 or cybercrime.gov.in and to the bank, both within five days."
FULL = ["All of it, if the bank was negligent, for example by sending no alert (76L).",
        "All of it, if neither the bank nor the customer was at fault and it was reported within five days (76M).",
        "Anything taken after the customer told the bank is the bank's loss (76O)."]


def estimate(lost: int, paid_at: float, reported_at: float, recovered: int = 0) -> dict:
    """Possible small-value compensation in paise (76T), and who pays it when the money stayed in India."""
    paid, rep = (datetime.fromtimestamp(t, IST).date() for t in (paid_at, reported_at))
    no = lambda why: {"paise": 0, "why": why}  # noqa: E731
    if paid.isoformat() < RULES["from"]:
        return no("The payment was made before the new rules start on 1 January 2027.")
    if paid.isoformat() > RULES["until"]:
        return no("The small-value scheme covers payments made in its first year, 2027.")
    if lost > RULES["loss_cap"]:  # the whole loss counts here, before anything is recovered
        return no("The loss is above ₹50,000, so the small-value scheme does not apply. Other protection may.")
    if (rep - paid).days > RULES["report_days"]:
        return no("It was reported after five days.")
    net = max(lost - recovered, 0)
    pay = min(net * RULES["share_pct"] // 100, RULES["pay_cap"])
    if pay == RULES["pay_cap"]:
        split = {"rbi": 19_118_00, "customer_bank": 2_941_00, "receiving_bank": 2_941_00}
    else:
        split = {"customer_bank": net // 10, "receiving_bank": net // 10}
        split["rbi"] = pay - sum(split.values())
    return {"paise": pay, "why": "85% of what is still missing, at most ₹25,000, once in a lifetime. For a person, not a company. " + MUST, "paid_by": split}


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
    lost = sum(d["pay"]["paise"] for d in ds)
    first = min(d["ts"] for d in ds)
    kinds = {s["check"] for s in signs}
    duress = "strong" if "pressure" in kinds and any(k.startswith("origin") for k in kinds) else "some" if signs else "none recorded"
    settle = datetime.fromtimestamp(reported_at, IST).date() + timedelta(days=RULES["settle_days"])
    return {"payments": [{"id": d["id"], "to": d["pay"]["pa"], "paise": d["pay"]["paise"], "ts": d["ts"], "advice_given": d["act"]} for d in ds],
            "net_loss_paise": max(lost - recovered, 0), "signs_of_duress": signs, "strength": duress, "complaint": complaint,
            "bank_must_settle_by": settle.isoformat(), "possible_compensation": estimate(lost, first, reported_at, recovered), "full_refund_if": FULL, "rules": RULES,
            "receipts": receipts, "note": "These are recorded signals, not a legal finding. A person at the bank decides."}
