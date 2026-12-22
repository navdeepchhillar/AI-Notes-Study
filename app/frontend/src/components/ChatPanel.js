import { useEffect, useRef, useState } from "react";
import { AudioLines, Globe, Loader2, Mic, Send, Square, Trash2, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { api, errorText } from "../api";
import { useSpeech, voiceInputSupported, voiceOutputSupported } from "../useSpeech";
import Citations from "./Citations";
import DownloadButtons from "./DownloadButtons";
import Markdown from "./Markdown";

const LANGUAGES = [["en-IN", "English (India)"], ["en-US", "English (US)"], ["hi-IN", "हिन्दी"]];
const SUGGESTIONS = ["Summarise these in simple words", "What are the most important points?", "Do my sources disagree anywhere?"];

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is optional */ }
};

export default function ChatPanel({ sourceIds }) {
  const [messages, setMessages] = useState(() => load("chat", []));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [web, setWeb] = useState(false);
  const [lang, setLang] = useState(() => load("lang", "en-IN"));
  const [handsFree, setHandsFree] = useState(false);
  const handsFreeRef = useRef(false);
  const askRef = useRef(null);
  const bottom = useRef(null);

  const voice = useSpeech(lang, {
    onText: setInput,
    onError: (message) => { toast.error(message); stopVoiceMode(); },
  });

  useEffect(() => save("chat", messages.slice(-40)), [messages]);
  useEffect(() => save("lang", lang), [lang]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy]);

  // Voice mode: listen -> ask -> read the answer aloud -> listen again.
  const voiceTurn = () => {
    if (!handsFreeRef.current) return;
    setInput("");
    voice.listen((text) => {
      if (!handsFreeRef.current) return;
      if (!text) return stopVoiceMode();
      askRef.current(text);
    });
  };

  function stopVoiceMode() {
    handsFreeRef.current = false;
    setHandsFree(false);
    voice.stopListening();
    voice.stopSpeaking();
  }

  const startVoiceMode = () => {
    handsFreeRef.current = true;
    setHandsFree(true);
    voice.stopSpeaking();
    voiceTurn();
  };

  const ask = async (text) => {
    const question = text.trim();
    if (!question || busy) return;
    if (!sourceIds.length && !web) {
      toast.error("Tick at least one source, or turn on web search.");
      stopVoiceMode();
      return;
    }
    voice.stopListening();
    voice.stopSpeaking();
    const history = messages.filter((m) => !m.failed).map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: question }]);
    setInput("");
    setBusy(true);
    try {
      const { data } = await api.post("/chat", { question, source_ids: sourceIds, web, history: history.slice(-4) });
      if (data.web_failed) toast.warning("Web search did not work this time. The answer uses your sources only.");
      setMessages((m) => [...m, { role: "assistant", content: data.answer, citations: data.citations }]);
      if (handsFreeRef.current) voice.speak(data.answer, voiceTurn);
    } catch (e) {
      const message = await errorText(e);
      setMessages((m) => [...m, { role: "assistant", content: message, failed: true }]);
      stopVoiceMode();
    } finally {
      setBusy(false);
    }
  };
  askRef.current = ask;

  const toggleMic = () => {
    if (voice.listening) return voice.finish();
    voice.stopSpeaking();
    voice.listen();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold">2. Ask questions</h2>
        <div className="flex items-center gap-2">
          {voiceInputSupported && (
            <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Voice language"
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs">
              {LANGUAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
          {messages.length > 0 && (
            <button onClick={() => { stopVoiceMode(); setMessages([]); }} aria-label="Clear chat" title="Clear chat"
              className="text-slate-400 hover:text-red-600">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-md text-center">
            <p className="text-lg font-semibold">Ask anything about your files</p>
            <p className="mt-1 text-sm text-slate-500">Type, or press the microphone and speak.</p>
            <div className="mt-4 flex flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => ask(s)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm hover:border-indigo-400">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl bg-indigo-600 px-4 py-2 text-sm text-white">
              {m.content}
            </div>
          ) : (
            <div key={i} className={`rounded-2xl border p-4 ${m.failed ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 bg-white"}`}>
              <Markdown>{m.content}</Markdown>
              <Citations citations={m.citations} />
              {!m.failed && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {voiceOutputSupported && (
                    <button onClick={() => voice.speak(m.content)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900">
                      <Volume2 className="h-3.5 w-3.5" /> Read aloud
                    </button>
                  )}
                  <DownloadButtons title={messages[i - 1]?.content || "Answer"} content={m.content} />
                </div>
              )}
            </div>
          )
        )}
        {busy && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Thinking...</p>}
        <div ref={bottom} />
      </div>

      <div className="border-t border-slate-200 p-3">
        {(handsFree || voice.speaking) && (
          <div className="mb-2 flex items-center justify-between rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
            <span>{voice.listening ? "Listening..." : voice.speaking ? "Speaking..." : "Voice mode on"}</span>
            <button onClick={stopVoiceMode} className="inline-flex items-center gap-1 font-medium">
              <Square className="h-3.5 w-3.5" /> Stop
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input); }
            }}
            rows={2}
            maxLength={2000}
            placeholder={voice.listening ? "Listening..." : "Type your question"}
            className="min-w-0 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {voiceInputSupported && !handsFree && (
            <button onClick={toggleMic} aria-label="Voice input" title="Speak your question"
              className={`rounded-xl border p-3 ${voice.listening ? "border-red-500 bg-red-500 text-white" : "border-slate-300 hover:bg-slate-100"}`}>
              <Mic className="h-5 w-5" />
            </button>
          )}
          <button onClick={() => ask(input)} disabled={busy || !input.trim()} aria-label="Send"
            className="rounded-xl bg-indigo-600 p-3 text-white disabled:opacity-40">
            <Send className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <button onClick={() => setWeb(!web)} aria-pressed={web}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${web ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300"}`}>
            <Globe className="h-3.5 w-3.5" /> Web search {web ? "on" : "off"}
          </button>
          {voiceInputSupported && voiceOutputSupported ? (
            !handsFree && (
              <button onClick={startVoiceMode} disabled={busy} className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-3 py-1 disabled:opacity-40">
                <AudioLines className="h-3.5 w-3.5" /> Talk (voice mode)
              </button>
            )
          ) : (
            <span className="text-slate-500">Voice input works in Chrome, Edge or Safari.</span>
          )}
        </div>
      </div>
    </div>
  );
}
