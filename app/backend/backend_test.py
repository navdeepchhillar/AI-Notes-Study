"""Offline tests: run `pytest backend_test.py` (no API key or database needed)."""
import io
import os
import tempfile

os.environ["MONGO_URL"] = ""
os.environ["SQLITE_PATH"] = os.path.join(tempfile.mkdtemp(), "test.db")

import docx
import pypdf
import pytest
from fastapi.testclient import TestClient
from pptx import Presentation

import llm
import retrieval
import server
import websearch

client = TestClient(server.app)
NOTES = "## Cells\n- **Mitochondria** make energy [1]\n\n| Source | Score |\n|---|---|\n| a | 8 |\n\n1. First\n\nडेटा ✓"


@pytest.fixture(autouse=True)
def fake_ai(monkeypatch):
    seen = []

    async def complete(messages):
        seen.append(messages)
        if "Return ONLY JSON" in messages[-1]["content"]:
            return '{"nodes":[{"id":1,"label":"Cell","level":0},{"id":2,"label":"ATP","level":1}],"edges":[{"from":1,"to":2},{"from":1,"to":9}]}'
        return NOTES

    async def search(query):
        return [{"title": "Web", "url": "https://example.com", "text": "web fact"}]

    monkeypatch.setattr(llm, "complete", complete)
    monkeypatch.setattr(websearch, "search", search)
    return seen


def upload(name, text):
    response = client.post("/api/sources", files={"file": (name, text.encode())})
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_upload_chat_compare_and_delete(fake_ai):
    a = upload("a.txt", "Mitochondria produce ATP. " * 20)
    b = upload("b.txt", "Ribosomes build proteins. " * 20)

    reply = client.post("/api/chat", json={"question": "What makes ATP?", "source_ids": [a, b], "web": True}).json()
    assert [c["n"] for c in reply["citations"]] == [1, 2, 3]
    assert reply["citations"][2]["url"] == "https://example.com"

    assert client.post("/api/studio", json={"kind": "compare", "source_ids": [a]}).status_code == 400
    for kind in ("notes", "compare", "slides", "quiz", "mindmap"):
        item = client.post("/api/studio", json={"kind": kind, "source_ids": [a, b]})
        assert item.status_code == 200, item.text
    mindmap = item.json()["mindmap"]
    assert len(mindmap["edges"]) == 1

    items = client.get("/api/items").json()
    assert len(items) == 5
    assert client.delete(f"/api/items/{items[0]['id']}").status_code == 200
    assert client.delete(f"/api/sources/{a}").status_code == 200
    assert client.delete(f"/api/sources/{a}").status_code == 404


def test_rejects_bad_requests():
    assert client.post("/api/chat", json={"question": "hi"}).status_code == 400
    assert client.post("/api/sources", files={"file": ("x.exe", b"abc")}).status_code == 400
    assert client.post("/api/sources", files={"file": ("x.pdf", b"not a pdf")}).status_code == 400


def test_exports_open_correctly():
    def get(fmt):
        response = client.post("/api/export", json={"title": "My: notes / नोट्स", "content": NOTES, "format": fmt})
        assert response.status_code == 200, response.text
        return response.content

    assert "Mitochondria" in pypdf.PdfReader(io.BytesIO(get("pdf"))).pages[0].extract_text()
    assert any("Mitochondria" in p.text for p in docx.Document(io.BytesIO(get("docx"))).paragraphs)
    assert len(Presentation(io.BytesIO(get("pptx"))).slides) >= 3
    assert b"## Cells" in get("md")


def test_retrieval_fits_budget_and_finds_the_match():
    filler = "This paragraph talks about something unrelated. " * 400
    sources = [{"id": "1", "filename": "long", "extracted_text": filler + "\nThe zebra code is 42.\n" + filler},
               {"id": "2", "filename": "short", "extracted_text": "Short note."}]
    parts = retrieval.select(sources, "what is the zebra code", 3000)
    assert "zebra code is 42" in parts[0]["text"]
    assert sum(len(p["text"]) for p in parts) <= 3000
    assert parts[1]["coverage"] == 100 and parts[0]["coverage"] < 100
    assert sorted(retrieval.spread(7)) == list(range(7))


def test_too_large_request_is_retried_smaller(monkeypatch):
    sizes = []

    async def complete(messages):
        sizes.append(len(messages[-1]["content"]))
        if len(sizes) == 1:
            raise llm.TooLarge()
        return "ok"

    monkeypatch.setattr(llm, "complete", complete)
    source = upload("big.txt", "word " * 20000)
    assert client.post("/api/chat", json={"question": "word", "source_ids": [source]}).json()["answer"] == "ok"
    assert sizes[1] < sizes[0]
