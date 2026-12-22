import { useEffect } from "react";
import { Volume2, VolumeX, X } from "lucide-react";
import { useSpeech, voiceOutputSupported } from "../useSpeech";
import Citations from "./Citations";
import DownloadButtons from "./DownloadButtons";
import Markdown from "./Markdown";
import MindMap from "./MindMap";

export default function ItemViewer({ item, onClose }) {
  const voice = useSpeech("en-IN", { onText: () => {}, onError: () => {} });

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={item.title} onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
          <div className="min-w-0">
            <h2 className="break-words font-semibold">{item.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <DownloadButtons title={item.title} content={item.content} />
              {voiceOutputSupported && !item.mindmap && (
                <button onClick={() => (voice.speaking ? voice.stopSpeaking() : voice.speak(item.content))}
                  className="inline-flex items-center gap-1 text-xs text-slate-500">
                  {voice.speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  {voice.speaking ? "Stop" : "Read aloud"}
                </button>
              )}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {item.mindmap ? <MindMap mindMap={item.mindmap} /> : <Markdown>{item.content}</Markdown>}
          <Citations citations={item.citations} />
        </div>
      </div>
    </div>
  );
}
