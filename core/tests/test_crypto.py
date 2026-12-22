import json
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from kinshield import curve, frost, oprf

V = Path(__file__).parent / "vectors"
hx = bytes.fromhex


def test_base_point_matches_the_cryptography_library():
    for _ in range(5):
        k = Ed25519PrivateKey.generate()
        import hashlib
        h = bytearray(hashlib.sha512(k.private_bytes_raw()).digest()[:32]); h[0] &= 248; h[31] = h[31] & 127 | 64
        assert curve.base_mul(int.from_bytes(h, "little")).encode() == k.public_key().public_bytes_raw()


def test_small_order_and_non_canonical_points_are_refused():
    for bad in (curve.ZERO.encode(), (curve.P - 1).to_bytes(32, "little"), bytes(32), b"\xff" * 32, curve.P.to_bytes(32, "little")):
        with pytest.raises(ValueError):
            curve.decode(bad)
    mixed = curve.BASE + curve.decode((curve.P - 1).to_bytes(32, "little"), prime_order=False)
    with pytest.raises(ValueError):
        curve.decode(mixed.encode())


def test_frost_rfc9591_vectors():
    v = json.loads((V / "rfc9591-frost-ed25519.json").read_text())
    i = v["inputs"]
    shares = {s.id: s for s in frost.deal(2, 3, curve.scalar(hx(i["group_secret_key"])), [curve.scalar(hx(c)) for c in i["share_polynomial_coefficients"]])}
    assert shares[1].group_key.hex() == i["group_public_key"]
    for p in i["participant_shares"]:
        assert curve.enc_scalar(shares[p["identifier"]].secret).hex() == p["participant_share"]
    msg, nonces = hx(i["message"]), {}
    for o in v["round_one_outputs"]["outputs"]:
        n = nonces[o["identifier"]] = frost.commit(shares[o["identifier"]], (hx(o["hiding_nonce_randomness"]), hx(o["binding_nonce_randomness"])))
        assert (n.commitment[0].hex(), n.commitment[1].hex()) == (o["hiding_nonce_commitment"], o["binding_nonce_commitment"])
    coms = {k: n.commitment for k, n in nonces.items()}
    z = {k: frost.sign_share(shares[k], n, msg, coms) for k, n in nonces.items()}
    for o in v["round_two_outputs"]["outputs"]:
        assert curve.enc_scalar(z[o["identifier"]]).hex() == o["sig_share"]
    assert frost.aggregate(shares[1].group_key, shares[1].public_shares, msg, coms, z).hex() == v["final_output"]["sig"]


def test_any_two_of_three_make_a_normal_ed25519_signature():
    q = frost.Quorum(["Rohan", "Meera", "Arjun"], 2)
    pub = Ed25519PublicKey.from_public_bytes(q.group_key)
    for who in ([1, 2], [1, 3], [2, 3], [1, 2, 3]):
        pub.verify(q.sign(who, b"pay 4999"), b"pay 4999")
    with pytest.raises(InvalidSignature):
        pub.verify(q.sign([1, 2], b"pay 4999"), b"pay 9999")
    with pytest.raises(frost.FrostError):
        q.sign([1], b"pay 4999")


def test_cheating_relative_is_named():
    q = frost.Quorum(["A", "B", "C"], 2)
    n = {i: frost.commit(q.shares[i]) for i in (1, 3)}
    coms = {i: x.commitment for i, x in n.items()}
    z = {i: frost.sign_share(q.shares[i], n[i], b"m", coms) for i in n}
    z[3] += 1
    with pytest.raises(frost.FrostError) as e:
        frost.aggregate(q.group_key, q.shares[1].public_shares, b"m", coms, z)
    assert e.value.culprit == 3
    with pytest.raises(frost.FrostError, match="used already"):
        frost.sign_share(q.shares[1], n[1], b"other", coms)


def test_dkg_catches_rogue_key_and_bad_share():
    ctx, st = b"t", {i: frost.dkg_start(i, 2, 3, b"t") for i in (1, 2, 3)}
    sent = {i: frost.dkg_shares(c, 3) for i, (c, _) in st.items()}
    r1 = [m for _, m in st.values()]
    with pytest.raises(frost.FrostError) as e:
        frost.dkg_finish(1, 2, 3, ctx, r1, {1: sent[1][1], 2: sent[2][1] + 1, 3: sent[3][1]})
    assert e.value.culprit == 2
    rogue = curve.base_mul(5) - curve.decode(r1[0].commitments[0]) - curve.decode(r1[1].commitments[0])
    r1[2].commitments[0] = rogue.encode()
    with pytest.raises(frost.FrostError, match="rogue"):
        frost.dkg_finish(1, 2, 3, ctx, r1, {j: sent[j][1] for j in sent})


@pytest.mark.parametrize("mode", [0, 1])
def test_oprf_rfc9497_vectors(mode):
    v = next(x for x in json.loads((V / "rfc9497-ristretto255.json").read_text()) if x["mode"] == mode)
    k = oprf.derive_key(hx(v["seed"]), hx(v["keyInfo"]), mode)
    assert curve.enc_scalar(k).hex() == v["skSm"]
    pk = curve.r_encode(curve.base_mul(k))
    for t in v["vectors"]:
        col = lambda n: [hx(s) for s in t[n].split(",")]  # noqa: E731
        xs, rs, bs, es, outs = col("Input"), col("Blind"), col("BlindedElement"), col("EvaluationElement"), col("Output")
        for x, r, b in zip(xs, rs, bs):
            assert oprf.blind(x, mode, curve.scalar(r))[1] == b
        ev = oprf.evaluate(k, bs, mode, curve.scalar(hx(t["Proof"]["r"])) if mode else None)
        assert ev.elements == es
        if mode:
            assert ev.proof.hex() == t["Proof"]["proof"] and oprf.verify(bs, es, pk, ev.proof)
            assert not oprf.verify(bs, es, pk, ev.proof[:-1] + bytes([ev.proof[-1] ^ 1]))
        for x, r, e, o in zip(xs, rs, es, outs):
            assert oprf.finalize(x, curve.scalar(r), e) == o


def test_private_lookup_hides_the_question_and_pins_the_key():
    s = oprf.ScamList()
    for v in ("rbi.verify@ybl", "booknest-pay@okaxis"):
        s.add(v)
    pub, seen = s.publish(), []

    def server(b):
        seen.append(b)
        return s.answer(b)
    assert oprf.ask("RBI.verify@ybl ", server, s.pk, pub) and not oprf.ask("booknest@okaxis", server, s.pk, pub)
    oprf.ask("rbi.verify@ybl", server, s.pk, pub)
    assert seen[0] != seen[2]  # the same question never looks the same twice
    tagged = oprf.ScamList()
    with pytest.raises(ValueError, match="published key"):
        oprf.ask("rbi.verify@ybl", tagged.answer, s.pk, pub)
