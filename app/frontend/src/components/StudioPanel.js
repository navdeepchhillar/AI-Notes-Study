import { useState } from "react";
import { BookOpen, Brain, HelpCircle, Loader2, Presentation, Scale, Trash2 } from "lucide-react";

const ACTIONS = [
  { kind: "compare", label: "Compare & pick best", icon: Scale, min: 2 },
  { kind: "notes", label: "Study notes", icon: BookOpen, min: 1 },
  { kind: "slides", label: "Slides (PPT)", icon: Presentation, min: 1 },
  { kind: "mindmap", label: "Mind map", icon: Brain, min: 1 },
  { kind: "quiz", label: "Quiz", icon: HelpCircle, min: 1 },
];

export default function StudioPanel({ items, selectedCount, busyKind, onCreate, onOpen, onDelete }) {
  const [instruction, setInstruction] = useState("");
  const [web, setWeb] = useState(false);

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-4">
      <h2 className="font-semibold">3. Create</h2>
      <input value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={1000}
        placeholder="Focus on a topic (optional)"
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
      <label className="flex items-center gap-2 text-xs text-slate-500">
        <input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} />
        Also check the web (not for mind maps)
      </label>
      <div className="grid grid-cols-2 gap-2">
        {ACTIONS.map(({ kind, label, icon: Icon, min }) => (
          <button key={kind} onClick={() => onCreate(kind, instruction, web)}
            disabled={selectedCount < min || busyKind !== null}
            title={selectedCount < min ? `Tick at least ${min} source${min > 1 ? "s" : ""}` : label}
            className={`flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white p-3 text-center text-xs font-medium hover:border-indigo-400 disabled:cursor-not-allowed disabled:opacity-40 ${kind === "compare" ? "col-span-2" : ""}`}>
            {busyKind === kind ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5 text-indigo-600" />}
            {label}
          </button>
        ))}
      </div>

      <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Saved</h3>
      {items.length === 0 && <p className="text-sm text-slate-500">What you create appears here, ready to download.</p>}
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-100">
            <button onClick={() => onOpen(item)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm">{item.title}</span>
              <span className="text-xs text-slate-400">{new Date(item.created_at).toLocaleString()}</span>
            </button>
            <button onClick={() => onDelete(item)} aria-label={`Delete ${item.title}`} className="text-slate-400 hover:text-red-600">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
