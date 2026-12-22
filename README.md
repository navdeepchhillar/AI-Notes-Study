# AI Study Notebook

Add your study files, ask questions by typing or speaking, compare sources, and download the results.

## Features

- **Sources:** PDF, Word, PowerPoint, TXT and Markdown (up to 8 at a time)
- **Chat with citations:** answers point to the file or web page they came from
- **Voice:** speech input and read-aloud using the Web Speech API, plus a hands-free voice mode (Chrome, Edge or Safari)
- **Compare & pick best:** scores each source, shows agreements and conflicts, and merges the best points
- **Create:** study notes, slides, mind map, quiz
- **Download:** PDF, Word, PowerPoint or Markdown
- **Web search:** Tavily if a key is set, otherwise DuckDuckGo

## Run it

Backend (Python 3.10+):

```bash
cd app/backend
pip install -r requirements.txt
cp .env.example .env        # then add your GROQ_API_KEY
uvicorn server:app --reload --port 8000
```

Frontend:

```bash
cd app/frontend
npm install --legacy-peer-deps
npm start
```

Open http://localhost:3000. If the backend is elsewhere, set `REACT_APP_BACKEND_URL` in `app/frontend/.env`.

Tests (no API key needed): `cd app/backend && pytest backend_test.py`

## Storage

With `MONGO_URL` set, data goes to MongoDB. Without it, a local SQLite file (`app/backend/notes.db`) is used.
Only the extracted text is stored, not the uploaded files.

## Limits

- Groq's free plan has small per-minute limits, so long files are not read in full. The app picks the most relevant
  parts and shows roughly how much of each file was read. Raise `CONTEXT_CHARS` if your plan allows more.
- Scanned PDFs (images) have no text to read.
- PDF export uses DejaVu Sans, which does not render Hindi correctly or at all. Use Word or PPT for Hindi.
- Browser voice input may send audio to the browser vendor's speech service.
- **There is no login.** Do not deploy publicly without adding one: anyone with the URL could read your files
  and use your API key.
