"""Web search. Uses Tavily when TAVILY_API_KEY is set, otherwise DuckDuckGo (no key needed)."""
import logging
import os

import httpx
from fastapi.concurrency import run_in_threadpool

MAX_RESULTS = 4
SNIPPET_CHARS = 600


def provider() -> str:
    return "tavily" if os.getenv("TAVILY_API_KEY") else "duckduckgo"


def _duckduckgo(query: str) -> list:
    from ddgs import DDGS
    return [
        {"title": r.get("title", ""), "url": r.get("href", ""), "text": r.get("body", "")}
        for r in DDGS(timeout=10).text(query, max_results=MAX_RESULTS)
    ]


async def _tavily(query: str) -> list:
    async with httpx.AsyncClient(timeout=15) as client:
        response = await client.post(
            "https://api.tavily.com/search",
            headers={"Authorization": f"Bearer {os.environ['TAVILY_API_KEY']}"},
            json={"query": query, "max_results": MAX_RESULTS},
        )
        response.raise_for_status()
    return [
        {"title": r.get("title", ""), "url": r.get("url", ""), "text": r.get("content", "")}
        for r in response.json().get("results", [])
    ]


async def search(query: str) -> list:
    """Return results, or [] if the search fails (the caller tells the user)."""
    query = " ".join(query.split())[:300]
    try:
        if provider() == "tavily":
            results = await _tavily(query)
        else:
            results = await run_in_threadpool(_duckduckgo, query)
    except Exception as e:
        logging.warning(f"Web search failed: {e}")
        return []
    return [
        {**r, "text": r["text"][:SNIPPET_CHARS]}
        for r in results[:MAX_RESULTS]
        if r["url"].startswith(("http://", "https://"))
    ]
