import pytest

from kinshield.knowledge import Knowledge

ASK = {  # question -> card. Written before tuning; wording differs from the cards on purpose.
    "An inspector on WhatsApp says I am under arrest": "arrest", "CBI officer on skype call wants money": "arrest", "पुलिस वीडियो कॉल पर गिरफ्तार करने की धमकी दे रही है": "arrest",
    "I just lost money to a fraud what now": "1930", "ठगी हो गई पैसे चले गए": "1930", "do I need my PIN to get a refund": "pin", "scan this QR to receive cashback": "pin",
    "customer care wants my OTP": "otp", "how much compensation can I get": "rbi-comp", "when do the new RBI rules start": "rbi-start",
    "how many days can the bank take on my complaint": "rbi-time", "someone says he can recover my stolen money for a fee": "second",
    "my account got a hold because a customer paid me with stolen money": "lien", "a website tricked my AI assistant into paying": "aiagent",
    "telegram group promises guaranteed returns": "invest", "part time job wants a deposit": "job", "he will pay commission to use my bank account": "mule",
    "caller asked me to install anydesk": "remote", "electricity will be cut tonight message": "bill", "which screenshots should I keep as evidence": "evidence"}
OUT = ["what is the capital of France", "who won the cricket match", "write me a poem about rain", "best biryani recipe", "how do black holes form", "क्रिकेट मैच कौन जीता"]


@pytest.fixture(scope="module", params=["bm25", "aegis"])
def kb(request):
    try:
        return Knowledge(request.param)
    except ImportError as e:
        pytest.skip(f"AegisEdge is not installed: {e}")


def test_answers_are_right_quoted_and_sourced(kb):
    wrong = [q for q, want in ASK.items() if (kb.ask(q)["sources"] or [{"id": None}])[0]["id"] != want]
    assert len(wrong) <= 2, wrong
    a = kb.ask("do I need my PIN to get a refund")
    assert a["answer"] in {c["text"] for c in kb.cards.values()} and a["sources"][0]["url"].startswith("https://npci.org.in")


def test_says_i_dont_know(kb):
    assert [q for q in OUT if kb.ask(q)["answer"]] == []


def test_hindi_question_gets_hindi_answer(kb):
    assert "वीडियो कॉल" in kb.ask("पुलिस वीडियो कॉल पर गिरफ्तार करने की धमकी दे रही है")["answer"]
