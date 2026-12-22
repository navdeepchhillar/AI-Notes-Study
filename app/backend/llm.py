"""Groq chat completions with a fallback model and readable errors."""
import logging
import os

import groq
from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool

MODEL = os.getenv("GROQ_MODEL") or "openai/gpt-oss-120b"
FALLBACK_MODEL = os.getenv("GROQ_FALLBACK_MODEL") or "openai/gpt-oss-20b"
MAX_OUTPUT_TOKENS = 2500

_client = None


class TooLarge(Exception):
    """The request does not fit the account's token limit."""


def client():
    global _client
    if _client is None:
        key = os.getenv("GROQ_API_KEY")
        if not key:
            raise HTTPException(500, "GROQ_API_KEY is missing. Add it to app/backend/.env and restart.")
        _client = groq.Groq(api_key=key, max_retries=1, timeout=90)
    return _client


def _call(model: str, messages: list):
    extra = {"reasoning_effort": "low", "include_reasoning": False} if "gpt-oss" in model else {}
    return client().chat.completions.create(
        model=model,
        messages=messages,
        temperature=0.3,
        max_completion_tokens=MAX_OUTPUT_TOKENS,
        extra_body=extra or None,
    )


async def complete(messages: list) -> str:
    rate_limited = False
    for model in dict.fromkeys([MODEL, FALLBACK_MODEL]):
        try:
            response = await run_in_threadpool(_call, model, messages)
        except groq.RateLimitError as e:
            logging.warning(f"Rate limit on {model}: {e}")
            rate_limited = True
            continue
        except groq.APIStatusError as e:
            if e.status_code == 413:
                raise TooLarge()
            logging.error(f"Groq error on {model}: {e}")
            if e.status_code == 401:
                raise HTTPException(502, "Groq rejected the API key. Check GROQ_API_KEY.")
            continue
        except groq.APIConnectionError as e:
            logging.error(f"Cannot reach Groq: {e}")
            raise HTTPException(502, "Could not reach Groq. Check your internet connection.")
        text = response.choices[0].message.content
        if text and text.strip():
            return text.strip()
    if rate_limited:
        raise HTTPException(429, "Groq's free limit was reached. Wait a minute and try again.")
    raise HTTPException(502, "The AI did not return an answer. Please try again.")
