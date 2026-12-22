import { useDropzone } from "react-dropzone";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";

export default function SourcesPanel({ sources, selected, onToggle, onToggleAll, onUpload, onDelete, uploading }) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: onUpload,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
      "text/plain": [".txt"],
      "text/markdown": [".md"],
    },
  });

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <h2 className="font-semibold">1. Your sources</h2>
      <div
        {...getRootProps()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center text-sm transition-colors ${
          isDragActive ? "border-indigo-500 bg-indigo-50" : "border-slate-300 hover:border-indigo-400"
        }`}
      >
        <input {...getInputProps()} />
        {uploading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : <Upload className="mx-auto h-5 w-5" />}
        <p className="mt-1 font-medium">{uploading ? "Reading file..." : "Add files"}</p>
        <p className="text-xs text-slate-500">PDF, Word, PPT or text</p>
      </div>

      {sources.length > 0 && (
        <label className="flex items-center gap-2 px-2 text-xs text-slate-500">
          <input type="checkbox" checked={selected.length === sources.length} onChange={onToggleAll} />
          Select all ({selected.length} of {sources.length} selected)
        </label>
      )}
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {sources.map((s) => (
          <li key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-100">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
              <input type="checkbox" checked={selected.includes(s.id)} onChange={() => onToggle(s.id)} />
              <FileText className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate text-sm" title={s.filename}>{s.filename}</span>
            </label>
            <button onClick={() => onDelete(s)} aria-label={`Remove ${s.filename}`} className="text-slate-400 hover:text-red-600">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {sources.length === 0 && <p className="text-sm text-slate-500">Add 1 or more files to start.</p>}
    </div>
  );
}
