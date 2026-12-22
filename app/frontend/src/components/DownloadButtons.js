import { Download } from "lucide-react";
import { toast } from "sonner";
import { download, errorText } from "../api";

const FORMATS = [["pdf", "PDF"], ["docx", "Word"], ["pptx", "PPT"], ["md", "Text"]];

export default function DownloadButtons({ title, content }) {
  const save = async (format) => {
    try {
      await download(title, content, format);
    } catch (e) {
      toast.error(await errorText(e, "Download failed"));
    }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs text-slate-500">
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      {FORMATS.map(([format, label]) => (
        <button key={format} onClick={() => save(format)} className="rounded px-1.5 py-0.5 hover:bg-slate-100 hover:text-slate-900">
          {label}
        </button>
      ))}
    </span>
  );
}
