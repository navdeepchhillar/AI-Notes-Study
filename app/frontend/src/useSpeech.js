import { useCallback, useEffect, useRef, useState } from "react";

const Recognition = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
const synth = typeof window !== "undefined" ? window.speechSynthesis : null;

export const voiceInputSupported = Boolean(Recognition);
export const voiceOutputSupported = Boolean(synth);

/** Web Speech API: speech-to-text for questions, text-to-speech for answers. */
export function useSpeech(lang, { onText, onError }) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const recognition = useRef(null);
  const handlers = useRef({ onText, onError });
  handlers.current = { onText, onError };

  const stopListening = useCallback(() => {
    if (!recognition.current) return;
    recognition.current.onresult = null;
    recognition.current.onend = null;
    recognition.current.abort();
    recognition.current = null;
    setListening(false);
  }, []);

  /** Listens for one question. `onDone` gets the final text ("" if nothing was heard). */
  const listen = useCallback((onDone) => {
    if (!Recognition) return;
    stopListening();
    const r = new Recognition();
    r.lang = lang;
    r.interimResults = true;
    let heard = "";
    let failed = false;
    r.onresult = (event) => {
      heard = Array.from(event.results).map((res) => res[0].transcript).join("");
      handlers.current.onText(heard);
    };
    r.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      failed = true;
      const messages = {
        "not-allowed": "Microphone access is blocked. Allow it in your browser's address bar.",
        network: "Voice input needs an internet connection.",
      };
      handlers.current.onError(messages[event.error] || `Voice input failed (${event.error}).`);
    };
    r.onend = () => {
      recognition.current = null;
      setListening(false);
      onDone?.(failed ? null : heard.trim());
    };
    recognition.current = r;
    r.start();
    setListening(true);
  }, [lang, stopListening]);

  /** Stops listening but keeps what was heard. */
  const finish = useCallback(() => recognition.current?.stop(), []);

  const current = useRef(0);
  const stopSpeaking = useCallback(() => {
    current.current += 1;
    synth?.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback((markdown, onDone) => {
    if (!synth) return onDone?.();
    stopSpeaking();
    const id = current.current;
    const text = markdown
      .replace(/\[(\d+)\]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[#*`|>_-]{1,}/g, " ");
    // Some browsers cut off long utterances, so speak sentence by sentence.
    const parts = text.match(/[^.!?।\n]+[.!?।]?/g)?.map((p) => p.trim()).filter(Boolean) || [];
    const voiceLang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : lang;
    let index = 0;
    const next = () => {
      if (id !== current.current) return;
      if (index >= parts.length) {
        setSpeaking(false);
        onDone?.();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(parts[index++]);
      utterance.lang = voiceLang;
      utterance.onend = next;
      utterance.onerror = next;
      synth.speak(utterance);
    };
    setSpeaking(true);
    next();
  }, [lang, stopSpeaking]);

  useEffect(() => () => { stopListening(); stopSpeaking(); }, [stopListening, stopSpeaking]);

  return { listening, speaking, listen, finish, stopListening, speak, stopSpeaking };
}
