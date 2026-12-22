"""Pick the parts of each source that matter, so requests fit Groq's free token limits."""
import math
import re
from collections import Counter

CHUNK_SIZE = 1100
CHUNK_OVERLAP = 150


def tokenize(text: str) -> list:
    # \S+ split plus punctuation strip keeps Hindi and other scripts intact.
    return [w for w in (t.strip(".,;:!?()[]{}\"'`*#|<>-").lower() for t in text.split()) if len(w) > 1]


def chunk_text(text: str) -> list:
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    chunks, start = [], 0
    while start < len(text):
        end = min(start + CHUNK_SIZE, len(text))
        if end < len(text):
            cut = max(text.rfind("\n", start + CHUNK_SIZE // 2, end), text.rfind(". ", start + CHUNK_SIZE // 2, end))
            if cut != -1:
                end = cut + 1
        chunks.append(text[start:end].strip())
        if end >= len(text):
            break
        start = end - CHUNK_OVERLAP
    return [c for c in chunks if c]


def rank(chunks: list, query: str) -> list:
    """Return chunk indexes, best BM25 match first."""
    docs = [Counter(tokenize(c)) for c in chunks]
    lengths = [sum(d.values()) for d in docs]
    average = (sum(lengths) / len(lengths)) or 1
    terms = set(tokenize(query))
    idf = {}
    for term in terms:
        hits = sum(1 for d in docs if term in d)
        idf[term] = math.log(1 + (len(docs) - hits + 0.5) / (hits + 0.5))

    def score(i):
        return sum(
            idf[t] * docs[i][t] * 2.5 / (docs[i][t] + 1.5 * (0.25 + 0.75 * lengths[i] / average))
            for t in terms if docs[i][t]
        )

    return sorted(range(len(chunks)), key=lambda i: (-score(i), i))


def spread(count: int) -> list:
    """Order indexes so that any prefix covers the whole document evenly."""
    order, seen, step = [], set(), max(count, 1)
    while len(order) < count:
        for i in range(0, count, step):
            if i not in seen:
                seen.add(i)
                order.append(i)
        step = max(step // 2, 1)
    return order


def select(sources: list, query: str, budget: int) -> list:
    """Share `budget` characters fairly between sources.

    Returns [{id, title, text, coverage}] where coverage is the percent of the source that was read.
    """
    # Short sources go first so the space they do not use passes to longer ones.
    order = sorted(range(len(sources)), key=lambda i: len(sources[i]["extracted_text"]))
    results, remaining = [None] * len(sources), budget
    for position, index in enumerate(order):
        source = sources[index]
        share = remaining // (len(order) - position)
        text = source["extracted_text"].strip()
        if len(text) <= share:
            picked, coverage = text, 100
        else:
            chunks = chunk_text(text)
            ranked = rank(chunks, query) if query.strip() else spread(len(chunks))
            chosen, used = [], 0
            for i in ranked:
                if used + len(chunks[i]) > share:
                    continue
                chosen.append(i)
                used += len(chunks[i])
            if not chosen:
                chosen, used = [ranked[0]], share
            picked = "\n[...]\n".join(chunks[i] for i in sorted(chosen))[:share]
            coverage = max(1, min(99, round(100 * len(picked) / len(text))))
        remaining -= len(picked)
        results[index] = {"id": source["id"], "title": source["filename"], "text": picked, "coverage": coverage}
    return results
