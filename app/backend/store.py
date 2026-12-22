"""Small storage layer: MongoDB when MONGO_URL is set, otherwise a local SQLite file."""
import json
import os
import sqlite3
import threading
from pathlib import Path


class MongoStore:
    name = "mongodb"

    def __init__(self, url: str, db_name: str):
        from motor.motor_asyncio import AsyncIOMotorClient
        self.db = AsyncIOMotorClient(url)[db_name]

    async def add(self, collection: str, doc: dict):
        await self.db[collection].insert_one(dict(doc))

    async def all(self, collection: str) -> list:
        return await self.db[collection].find({}, {"_id": 0}).to_list(1000)

    async def get(self, collection: str, ids: list) -> list:
        return await self.db[collection].find({"id": {"$in": ids}}, {"_id": 0}).to_list(1000)

    async def delete(self, collection: str, doc_id: str) -> bool:
        return (await self.db[collection].delete_one({"id": doc_id})).deleted_count > 0


class SqliteStore:
    name = "sqlite"

    def __init__(self, path: Path):
        self.lock = threading.Lock()
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.execute(
            "CREATE TABLE IF NOT EXISTS docs (collection TEXT, id TEXT, body TEXT, PRIMARY KEY (collection, id))"
        )

    def _run(self, sql: str, params: tuple):
        with self.lock, self.conn:
            cursor = self.conn.execute(sql, params)
            return cursor.fetchall(), cursor.rowcount

    async def add(self, collection: str, doc: dict):
        self._run("INSERT OR REPLACE INTO docs VALUES (?, ?, ?)", (collection, doc["id"], json.dumps(doc)))

    async def all(self, collection: str) -> list:
        rows, _ = self._run("SELECT body FROM docs WHERE collection = ?", (collection,))
        return [json.loads(r[0]) for r in rows]

    async def get(self, collection: str, ids: list) -> list:
        wanted = set(ids)
        return [d for d in await self.all(collection) if d["id"] in wanted]

    async def delete(self, collection: str, doc_id: str) -> bool:
        _, count = self._run("DELETE FROM docs WHERE collection = ? AND id = ?", (collection, doc_id))
        return count > 0


def create_store(root: Path):
    url = os.getenv("MONGO_URL")
    if url:
        return MongoStore(url, os.getenv("DB_NAME") or "ai_notes")
    return SqliteStore(Path(os.getenv("SQLITE_PATH") or root / "notes.db"))
