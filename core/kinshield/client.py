"""For the bank's payment system. If KinShield is slow or down, payments must neither stop nor go unprotected.

    ks = Client("https://ks.bank.example", key)
    d = ks.decide(payment, known=payee_is_saved)      # always answers, within `timeout`
    d["act"]                                          # pay, ask, family or stop
    d.get("down")                                     # why the rule below was used instead of KinShield

The rule when KinShield is away uses only what the bank already has in hand: a stranger or a call involved means
family, a small payment to a saved payee goes, an AI agent waits, and anything else is one question."""
from __future__ import annotations

import secrets
import threading
import time

import httpx


def without_kinshield(p: dict, known: bool, small_paise: int) -> tuple[str, str]:
    if p.get("on_call") or any(s.get("from") == "stranger" for s in p.get("sources") or []):
        return "family", "Someone else is involved in this payment."
    if p.get("by") == "ai":
        return "family", "An AI agent may not pay while its permission cannot be checked."
    if known and p["pay"]["paise"] <= small_paise:
        return "pay", "A small payment to someone they have saved."
    return "ask", "Was this payment your own idea?"


class Client:
    def __init__(self, url: str, key: str, timeout: float = 0.4, small_paise: int = 2000_00, rest: float = 5, trip: int = 5, http: httpx.Client | None = None):
        self.http = http or httpx.Client(base_url=url, headers={"Authorization": f"Bearer {key}"}, timeout=timeout)
        self.small, self.rest, self.trip = small_paise, rest, trip
        self.fails, self.until, self.lock = 0, 0.0, threading.Lock()

    def decide(self, payment: dict, *, known: bool = False, idempotency_key: str | None = None) -> dict:
        now = time.monotonic()
        with self.lock:
            resting = now < self.until
            if not resting and self.fails >= self.trip:
                self.until = now + self.rest  # this call is the one that tries again; the others do not wait with it
        if resting:
            return self._away(payment, known, "not answering")
        try:
            r = self.http.post("/v1/decisions", json=payment, headers={"Idempotency-Key": idempotency_key or secrets.token_hex(16)})
        except httpx.HTTPError as e:
            return self._failed(payment, known, type(e).__name__)
        if r.status_code >= 500 or r.status_code == 429:
            return self._failed(payment, known, f"status {r.status_code}")
        with self.lock:
            self.fails, self.until = 0, 0.0
        if r.status_code != 200:  # our own mistake, such as a wrong key. Hiding it would leave customers unprotected for ever
            raise ValueError(f"KinShield refused the request ({r.status_code}): {r.text[:300]}")
        return r.json()

    def _failed(self, p: dict, known: bool, why: str) -> dict:
        with self.lock:
            self.fails += 1
            if self.fails >= self.trip:
                self.until = time.monotonic() + self.rest
        return self._away(p, known, why)

    def _away(self, p: dict, known: bool, why: str) -> dict:
        act, reason = without_kinshield(p, known, self.small)
        return {"id": None, "act": act, "why": reason, "found": [], "hold": None, "down": why}
