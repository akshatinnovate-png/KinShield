"""KinShield as a service. Interactive docs at /docs, machine-readable contract at /openapi.json.

    kinshield serve --dir ./data            creates its keys and prints one API key on first run

There are no default secrets: without a key file the server makes random ones, readable only by you."""
from __future__ import annotations

import hashlib
import json
import os
import queue
import secrets
import sqlite3
import threading
import time
from contextlib import asynccontextmanager
from dataclasses import asdict
from pathlib import Path
from typing import Annotated, Any, Literal

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field

from . import __version__, claim, grounded, oprf, record, writer
from .access import ROLES, Access
from .agents.case import prepare
from .circle import CircleError
from .codec import b64, canon, unb64
from .curve import enc_scalar, scalar
from .engine import BadRequest, Engine
from .flow import Chase, Rates, Transfer, trace
from .knowledge import Knowledge
from .link import link
from .ring import MAX_BYTES, Node
from .signer import HybridKey, Key
from .translog import hand_over


# --------------------------------------------------------------------- request shapes
class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")  # an unknown field is an error, never ignored


class Source(Strict):
    from_: Literal["stranger", "known"] = Field(alias="from")
    text: str = Field("", max_length=20_000)
    unread: bool = Field(False, description="A picture or recording in which nothing could be read.")
    kind: str | None = Field(None, max_length=40)
    name: str | None = Field(None, max_length=200)


class Tap(Strict):
    kind: Literal["hick", "fitts", "gap"]
    bits: float = Field(ge=0, le=20)
    ms: float = Field(gt=0, le=600_000)


class Pay(Strict):
    pa: str = Field(max_length=255, examples=["booknest@okaxis"])
    paise: int = Field(gt=0, le=10**10, strict=True)
    item: str | None = Field(None, max_length=200)


class Payment(Strict):
    owner: str = Field(max_length=100)
    pay: Pay
    by: Literal["person", "ai"] = "person"
    said: str = Field("", max_length=20_000, description="The owner's own words to the AI agent, recorded by your app.")
    sources: list[Source] = Field([], max_length=50, description="What was on screen or on the call, recorded by your app, never by the agent.")
    on_call: bool = False
    timing: list[Tap] = Field([], max_length=500)
    grant: dict | None = None


class Saved(Strict):
    pa: str = Field(max_length=255)
    pn: str = Field("", max_length=100)
    aka: list[str] = Field([], max_length=20)


class Owner(Strict):
    id: str = Field(max_length=100, pattern=r"^[A-Za-z0-9_.:-]+$")
    sign_key: str | None = None
    family_key: str | None = None
    box_key: str | None = Field(None, description="With this, held payments also travel to the family encrypted, in webhooks too.")
    saved: list[Saved] = Field([], max_length=500)
    proof: str | None = Field(None, max_length=100, description="The present family's signature on this change. Without it, new keys wait a day.")


class NewKey(Strict):
    name: str = Field(max_length=40)
    role: Literal["pay", "desk", "admin"]


class Answer(Strict):
    verdict: Literal["approve", "refuse"]
    sig: str = Field(max_length=100)


class Blinded(Strict):
    blinded: str = Field(max_length=50)


class Question(Strict):
    question: str = Field(min_length=2, max_length=500)


class ClaimReq(Strict):
    decisions: list[str] = Field(min_length=1, max_length=50)
    reported_at: float
    recovered_paise: int = Field(0, ge=0)
    complaint: str | None = Field(None, max_length=100)


class RecordReq(Strict):
    record: dict = Field(description="The file the customer sent, as it is.")
    paid_at: float | None = Field(None, description="The bank's own time for the payment. It wins over what the customer remembers.")
    fingerprint: str | None = Field(None, max_length=60, description="The fingerprint in the customer's complaint. 'known' says how many lines it vouches for.")
    customer: str | None = Field(None, max_length=200, description="The bank's own id for this customer. With it, UPI IDs the scammer gave the Decoy go to the bank circle, which acts only when several people at more than one bank name the same one.")
    lost_paise: int | None = Field(None, gt=0)
    reported_at: float | None = None


class StopReq(Strict):
    message: str | None = Field(None, max_length=6000)
    print: str | None = Field(None, max_length=128)


class LinkReq(Strict):
    records: list[dict] = Field(min_length=2, max_length=100)


class CaseReq(Strict):
    decisions: list[str] = Field(min_length=1, max_length=20)
    words: str = Field("", max_length=20_000, description="What happened, in the victim's own words.")


class Line(Strict):
    text: str = Field(min_length=1, max_length=2000)
    evidence: list[Annotated[str, Field(max_length=20_000)]] = Field(max_length=50)


class Move(Strict):
    id: str
    src: str
    dst: str
    paise: int = Field(gt=0)
    ts: float


class ChaseReq(Strict):
    transfers: list[Move] = Field(min_length=1, max_length=5000)
    stolen: list[str] = Field(min_length=1, max_length=50)
    opening: dict[str, float] = {}
    bank_delay_min: dict[str, float] = {}
    horizon_h: float = Field(24, gt=0, le=168)
    max_holds: int = Field(5, ge=1, le=20)


# --------------------------------------------------------------------- state
class State:
    def __init__(self, directory: Path, hooks: list[str]):
        directory.mkdir(parents=True, exist_ok=True)
        self.dir, self.fresh_key = directory, None
        k = self._keys()
        self.key, self.hook_key = HybridKey(unb64(k["log"])), Key(unb64(k["hook"]))
        self.key_changes = k.get("changes", [])
        self.access = Access(directory, k["api_sha256"])
        self.scam = oprf.ScamList(scalar(unb64(k["lookup"])))
        self.scam_ids: set[str] = set()
        f = directory / "scam-ids.txt"
        for v in f.read_text("utf-8").split() if f.exists() else []:
            self.report(v)
        self.hooks, self.outbox = hooks, queue.Queue(10_000)
        self.ring = Node(directory / "ring", every=float(os.environ.get("KS_RING_EVERY", 30))) if (directory / "ring" / "node.json").exists() else None
        self.engine = Engine(directory, self.key, scam=lambda pa: pa in self.scam_ids, on_event=self.event, circle=self.ring)
        if self.ring:
            self.ring.watch(self.engine.log, self.key_changes)
        self.kb: Knowledge | None = None
        self.idem = sqlite3.connect(str(directory / "idem.db"), check_same_thread=False, isolation_level=None)
        self.idem.execute("PRAGMA secure_delete=ON")
        self.idem.execute("CREATE TABLE IF NOT EXISTS idem(k TEXT PRIMARY KEY, req TEXT, res TEXT, ts REAL)")
        self.lock, self.buckets = threading.Lock(), {}
        if hooks:
            threading.Thread(target=self._send, daemon=True).start()

    def _keys(self) -> dict:
        p = self.dir / "keys.json"
        if not p.exists():
            api = "ks_" + secrets.token_urlsafe(32)
            k = {"log": b64(HybridKey.generate().seed), "hook": b64(Key.generate().seed), "lookup": b64(enc_scalar(oprf.random_scalar())),
                 "api_sha256": hashlib.sha256(api.encode()).hexdigest()}
            fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w") as f:
                json.dump(k, f)
            self.fresh_key = api
        return json.loads(p.read_text())

    def report(self, vpa: str) -> None:
        vpa = vpa.strip().lower()
        if vpa not in self.scam_ids:
            self.scam_ids.add(vpa); self.scam.add(vpa)

    def knowledge(self) -> Knowledge:
        with self.lock:
            self.kb = self.kb or Knowledge(os.environ.get("KS_RAG", "auto"))
            return self.kb

    # signed webhooks: delivered at least once, in the background, with growing pauses
    def event(self, kind: str, body: dict) -> None:
        if self.hooks:
            slim = {k: body.get(k) for k in ("id", "act", "why", "state", "decision") if body.get(k) is not None}
            if (body.get("hold") or {}).get("sealed") and kind == "payment.held":
                slim |= {"hold": body["hold"]["id"], "sealed": body["hold"]["sealed"]}  # only the family can read it
            if kind == "owner.changed":
                slim = body  # tell the customer: "your family key changes tomorrow. If this wasn't you, call us"
            for u in self.hooks:
                try:
                    self.outbox.put_nowait((0, u, {"id": "e_" + secrets.token_hex(8), "type": kind, "ts": int(time.time()), "data": slim}))
                except queue.Full:
                    pass  # events are a convenience; GET /v1/holds is the source of truth

    def _send(self) -> None:
        while True:
            tries, url, ev = self.outbox.get()
            raw = canon(ev)
            try:
                ok = httpx.post(url, content=raw, timeout=5, follow_redirects=False,
                                headers={"content-type": "application/json", "kinshield-signature": b64(self.hook_key.sign("webhook", raw))}).status_code < 300
            except httpx.HTTPError:
                ok = False
            if not ok and tries < 6:
                t = threading.Timer(2 ** tries, lambda x=(tries + 1, url, ev): self.outbox.put(x)); t.daemon = True; t.start()

    def allow(self, who: str, rate: float = 50, burst: float = 200) -> bool:
        with self.lock:
            now = time.monotonic()
            left, last = self.buckets.get(who, (burst, now))
            left = min(burst, left + (now - last) * rate)
            if len(self.buckets) > 10_000:
                self.buckets.clear()
            self.buckets[who] = (left - 1 if left >= 1 else left, now)
            return left >= 1


def rotate_log(directory: str | Path) -> str:
    """Give the log a new signing key. The old key signs the change, then is kept only as a public key."""
    p = Path(directory) / "keys.json"
    k = json.loads(p.read_text())
    old, new = HybridKey(unb64(k["log"])), HybridKey.generate()
    k["changes"] = k.get("changes", []) + [hand_over(old, new)]
    k["log"] = b64(new.seed)
    tmp = p.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(k, f); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, p)
    return new.id


def create(directory: str | Path = "kinshield-data", hooks: list[str] | None = None, lab: bool = False) -> FastAPI:
    """`lab=True` adds unauthenticated practice endpoints that run on synthetic data only."""
    s = State(Path(directory), hooks if hooks is not None else [h for h in os.environ.get("KS_WEBHOOKS", "").split() if h])

    @asynccontextmanager
    async def life(app):
        if s.fresh_key:
            print(f"\n  Your API key (shown once): {s.fresh_key}\n", flush=True)
        if s.ring:
            s.ring.start()
        yield
        if s.ring:
            s.ring.stop.set()
    app = FastAPI(title="KinShield", version=__version__, lifespan=life, description="Was this payment the owner's own idea? Decide, ask the family, prove it, and chase the money.")
    app.state.ks = s

    @app.exception_handler(BadRequest)
    async def bad(_: Request, e: BadRequest):
        return JSONResponse({"detail": str(e)}, 422)

    if s.ring:
        @app.post("/ring", include_in_schema=False)
        async def ring(request: Request):  # other banks talk here. Their signature is the key, so there is no API key
            if not s.allow("ring"):
                raise HTTPException(429, "slow down")
            raw = b""
            async for part in request.stream():
                raw += part
                if len(raw) > MAX_BYTES:
                    raise HTTPException(413, "too long")
            try:
                return Response(await run_in_threadpool(s.ring.receive, raw), media_type="application/json")
            except CircleError as e:
                raise HTTPException(403, str(e)) from None

    def role(*roles: str):
        def caller(request: Request, authorization: str = Header("")) -> str:
            w = s.access.who(authorization.removeprefix("Bearer "))
            if not w:
                raise HTTPException(401, "send Authorization: Bearer <your API key>")
            if not s.allow("api:" + w[0]):  # one busy system cannot use up another's share
                raise HTTPException(429, "slow down", headers={"Retry-After": "1"})
            if w[1] not in (*roles, "admin"):
                raise HTTPException(403, f"this key is for {w[1]}, this needs {' or '.join(roles) or 'admin'}")
            request.state.via = w[0]
            return w[0]
        return caller

    def public(request: Request) -> None:
        if not s.allow(request.client.host if request.client else "?", 5, 40):
            raise HTTPException(429, "slow down", headers={"Retry-After": "1"})
    auth, desk, admin, anyone = [Depends(role("pay"))], [Depends(role("desk"))], [Depends(role())], [Depends(public)]

    @app.get("/healthz", include_in_schema=False)
    def health() -> JSONResponse:
        """Can it really decide? Reads and writes, rather than only being awake."""
        try:
            with s.engine.lock:
                s.engine.db.execute("BEGIN IMMEDIATE"); s.engine.db.execute("ROLLBACK")
            return JSONResponse({"ok": True, "entries": s.engine.log.size})
        except sqlite3.Error:
            return JSONResponse({"ok": False}, 503)

    # ---- payments
    @app.get("/v1/circle", dependencies=desk)
    def circle() -> dict:
        """Which banks this one compares codes with, and whether the shared key is ready."""
        return s.ring.status() if s.ring else {"bank": None, "ready": False}

    @app.post("/v1/decisions", dependencies=auth, tags=["payments"], summary="Check a payment before it is made")
    def decide(p: Payment, idempotency_key: str = Header("", max_length=100)) -> dict:
        req = p.model_dump(by_alias=True)
        if not idempotency_key:
            return s.engine.decide(req)
        h = hashlib.sha256(json.dumps(req, sort_keys=True).encode()).hexdigest()
        with s.lock:  # the same key can never create two decisions, even when both arrive together
            r = s.idem.execute("SELECT req, res FROM idem WHERE k=?", (idempotency_key,)).fetchone()
            if r:
                if r[0] != h:
                    raise HTTPException(409, "this Idempotency-Key was used for a different payment")
                return json.loads(r[1])
            out = s.engine.decide(req)
            s.idem.execute("INSERT INTO idem VALUES(?,?,?,?)", (idempotency_key, h, json.dumps(out), time.time()))
            s.idem.execute("DELETE FROM idem WHERE ts<?", (time.time() - 86400,))
            return out

    @app.get("/v1/decisions/{did}/receipt", dependencies=[Depends(role("pay", "desk"))], tags=["proof"], summary="A receipt that verifies offline")
    def receipt(did: str) -> dict:
        return s.engine.receipt(did)

    @app.put("/v1/owners", dependencies=admin, tags=["customers"], summary="Add or change a customer. New keys for someone known wait a day")
    def owner(o: Owner, request: Request) -> dict:
        return s.engine.enrol(o.id, sign_key=o.sign_key, family_key=o.family_key, box_key=o.box_key, saved=[x.model_dump() for x in o.saved], proof=o.proof, via=request.state.via)

    @app.delete("/v1/owners/{oid}", dependencies=admin, tags=["customers"], summary="Erase a customer. Other receipts, and theirs, still verify")
    def erase(oid: str, request: Request) -> dict:
        r = s.engine.erase(oid, via=request.state.via)
        with s.lock:
            for d in r["decisions"]:
                s.idem.execute("DELETE FROM idem WHERE json_extract(res,'$.id')=?", (d,))
            s.idem.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        return {"erased_entries": r["entries"], "leaf": r["leaf"]}

    # ---- API keys
    @app.get("/v1/keys", dependencies=admin, tags=["keys"], summary="Who can call this, and when each key was last used")
    def api_keys() -> dict:
        return {"keys": s.access.list(), "roles": list(ROLES)}

    @app.post("/v1/keys", dependencies=admin, tags=["keys"], summary="Make a key. It is shown once")
    def api_add(k: NewKey, request: Request) -> dict:
        try:
            out = {"name": k.name, "role": k.role, "key": s.access.add(k.name, k.role)}
        except ValueError as e:
            raise BadRequest(str(e)) from None
        s.engine.log.append({"t": "api-key", "added": k.name, "role": k.role, "via": request.state.via, "ts": int(time.time())})
        return out

    @app.delete("/v1/keys/{name}", dependencies=admin, tags=["keys"], summary="End a key, now or in some hours")
    def api_end(name: str, request: Request, in_hours: float = 0) -> dict:
        if not 0 <= in_hours <= 720:
            raise BadRequest("in_hours is 0 to 720")
        try:
            s.access.end(name, in_hours)
        except ValueError as e:
            raise BadRequest(str(e)) from None
        s.engine.log.append({"t": "api-key", "ended": name, "via": request.state.via, "ts": int(time.time())})
        return {"ended": name}

    @app.post("/v1/owners/{oid}/timing", dependencies=auth, tags=["payments"], summary="Teach the person's normal timing, after a payment that was fine")
    def timing(oid: str, taps: list[Tap]) -> dict:
        s.engine.owner(oid)
        return {"learned": s.engine.learn(oid, [t.model_dump() for t in taps])}

    @app.get("/v1/holds/{hid}", dependencies=[Depends(role("pay", "desk"))], tags=["family"])
    def hold(hid: str) -> dict:
        return s.engine.hold(hid)

    @app.post("/v1/holds/{hid}/answer", dependencies=auth, tags=["family"], summary="The family's signed answer")
    def answer(hid: str, a: Answer) -> dict:
        try:
            sig = unb64(a.sig)
        except ValueError:
            raise BadRequest("the signature is not readable") from None
        return s.engine.answer(hid, a.verdict, sig)

    # ---- proof
    @app.get("/.well-known/kinshield.json", tags=["proof"], summary="Public keys")
    def keys() -> dict:
        return {"log_key": b64(s.key.public), "log_key_id": s.key.id, "webhook_key": b64(s.hook_key.public), "lookup_key": b64(s.scam.pk), "key_changes": s.key_changes, "version": __version__}

    @app.get("/v1/log/head", dependencies=anyone, tags=["proof"], summary="Signed size and root of the decision log")
    def head() -> dict:
        return s.engine.log.head()

    @app.get("/v1/log/consistency", dependencies=anyone, tags=["proof"], summary="Proof that nothing old was changed")
    def consistency(first: int, second: int) -> dict:
        try:
            return {"path": [b64(p) for p in s.engine.log.consistency(first, second)]}
        except IndexError:
            raise BadRequest("no such log size") from None

    @app.get("/v1/log/witnessed", dependencies=anyone, tags=["proof"], summary="The newest log head other banks also signed")
    def witnessed() -> dict:
        return s.engine.log.witnessed or {"head": None, "by": []}

    @app.post("/v1/claims", dependencies=desk, tags=["proof"], summary="Proof pack for a coerced payment")
    def claims(c: ClaimReq) -> dict:
        try:
            return claim.pack([s.engine.receipt(d) for d in c.decisions], s.key.public, reported_at=c.reported_at, recovered=c.recovered_paise, complaint=c.complaint)
        except ValueError as e:
            raise BadRequest(str(e)) from None

    @app.post("/v1/records", dependencies=desk, tags=["proof"], summary="Check the sealed record a customer sent after a scam")
    def records(c: RecordReq) -> dict:
        r = record.verify(c.record, None if c.paid_at is None else round(c.paid_at * 1000), c.fingerprint)
        if r["ok"] and c.lost_paise and r["paid"]:
            r["possible_compensation"] = claim.estimate(c.lost_paise, r["paid"]["at"] / 1000, c.reported_at or time.time())
        if r["ok"] and c.customer and s.ring:
            ids = [g["v"] for g in r["got"] if g["f"] == "upi"][:20]
            for pa in ids:
                s.ring.suspect(pa, c.customer)
            r["sent_to_circle"] = len(ids)
            r["scripts_counted"] = sum(s.ring.met(x["p"], c.customer, x["w"]) for x in r["scripts"][:5]) if s.ring.ready else 0
        return {**r, "note": "Recorded signals, not a legal finding. The keys show which phones signed, not whose they are: ring the relative on a number you already have."}

    @app.post("/v1/records/link", dependencies=desk, tags=["proof"], summary="Which of these complaints describe the same gang?")
    def records_link(c: LinkReq) -> dict:
        rs = [record.verify(x) for x in c.records]
        return {**link(rs), "left_out": [{"record": i, "why": r["why"]} for i, r in enumerate(rs) if not r["ok"]], "note": "Leads, not proof. Scripts are compared by their print, so no message was read. A scammer can name an innocent person's account."}

    @app.get("/v1/bulletin", dependencies=anyone, tags=["scam bulletin"], summary="Prints of the scam scripts going round, signed by several banks together. For phones")
    def get_bulletin() -> dict:
        b = s.ring.bulletin() if s.ring and s.ring.ready else None
        if not b:
            raise HTTPException(404, "no bulletin yet")
        return {k: b[k] for k in ("all", "top", "key")} | {"link": f"#kb={b['key']}.{b['top']}"}  # add it to the address of app.html, or of bulletin/ to print a poster

    @app.post("/v1/bulletin/stop", dependencies=desk, tags=["scam bulletin"], summary="Take an honest message off the bulletin. One bank is enough, and its name is kept")
    def stop_script(c: StopReq) -> dict:
        from .link import is_print
        from .prints import make
        p = c.print if c.print is not None else make(c.message or "")
        if not s.ring or not s.ring.ready or not is_print(p):
            raise BadRequest("send the honest message, or its print. It needs a circle, and at least six words")
        s.ring.stop_script(p)
        return {"stopped": p}

    @app.post("/v1/cases", dependencies=desk, tags=["proof"], summary="A complaint where every sentence cites its evidence")
    def cases(c: CaseReq) -> dict:
        return prepare(s.engine, c.decisions, c.words, now=time.time(), knowledge=s.knowledge(), scam=lambda pa: pa in s.scam_ids, writer=writer.from_env())

    @app.post("/v1/grounded", dependencies=desk, tags=["proof"], summary="May this sentence be said, given this evidence?")
    def is_grounded(x: Line) -> dict:
        return grounded.check(x.text, x.evidence)

    # ---- private lookup
    @app.get("/v1/lookup/list", dependencies=anyone, tags=["private lookup"], summary="Published filter. Contains no UPI IDs")
    def lookup_list() -> dict:
        b = s.scam.publish()
        return {"m": b.m, "k": b.k, "bits": b64(bytes(b.bits)), "count": len(s.scam.outputs), "key": b64(s.scam.pk)}

    @app.post("/v1/lookup", dependencies=anyone, tags=["private lookup"], summary="Blind evaluation. The server cannot see the question")
    def lookup(q: Blinded) -> dict:
        try:
            ev = s.scam.answer(unb64(q.blinded))
        except ValueError:
            raise BadRequest("not a blinded element") from None
        return {"element": b64(ev.elements[0]), "proof": b64(ev.proof)}

    # ---- answers and the chase
    @app.post("/v1/ask", dependencies=anyone, tags=["help"], summary="A quoted, sourced answer, or 'I don't know'")
    def ask(q: Question) -> dict:
        return s.knowledge().ask(q.question)

    @app.post("/v1/chase", dependencies=desk, tags=["chase"], summary="Where the stolen money is, and what to hold")
    def chase(c: ChaseReq) -> dict:
        ts = [Transfer(**m.model_dump()) for m in c.transfers]
        if not {m.id for m in c.transfers} >= set(c.stolen):
            raise BadRequest("a stolen payment is not in the list")
        if len({m.id for m in c.transfers}) != len(ts):
            raise BadRequest("two transfers share an id")
        if len({a for t in ts for a in (t.src, t.dst)}) > 400:
            raise BadRequest("send at most 400 accounts")
        t = trace(ts, c.stolen, c.opening)
        ch = Chase(t, Rates.learn(ts, c.opening), {k: v / 60 for k, v in c.bank_delay_min.items()}, c.horizon_h)
        p = ch.plan(c.max_holds)
        return {"stolen_paise": round(t.total), "already_gone_paise": round(t.gone), "now": {k: round(v) for k, v in t.tainted.items()},
                "in_one_hour": {k: round(v) for k, v in ch.at_time(1).items()}, "path": t.path, "holds": [asdict(h) for h in p.holds],
                "expected_saved_paise": round(p.saved), "needs": "a bank officer must approve each hold", "innocent_balance_left_free_paise": p.innocent_paise_left_free}

    if lab:
        from .lab import router
        app.include_router(router(s, anyone))
    return app


def app_from_env() -> Any:
    return create(os.environ.get("KS_DIR", "kinshield-data"), lab=os.environ.get("KS_LAB") == "1")
