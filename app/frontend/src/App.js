import { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { api, errorText } from "./api";
import ChatPanel from "./components/ChatPanel";
import ItemViewer from "./components/ItemViewer";
import SourcesPanel from "./components/SourcesPanel";
import StudioPanel from "./components/StudioPanel";

const TABS = [["sources", "Sources"], ["chat", "Chat"], ["studio", "Create"]];

export default function App() {
  const [sources, setSources] = useState([]);
  const [selected, setSelected] = useState([]);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [busyKind, setBusyKind] = useState(null);
  const [tab, setTab] = useState("chat");

  const refresh = useCallback(async () => {
    try {
      const [s, i] = await Promise.all([api.get("/sources"), api.get("/items")]);
      setSources(s.data);
      setItems(i.data);
      setSelected((current) => current.filter((id) => s.data.some((x) => x.id === id)));
      return s.data;
    } catch (e) {
      toast.error(await errorText(e));
      return [];
    }
  }, []);

  useEffect(() => {
    refresh().then((list) => setSelected(list.slice(0, 8).map((s) => s.id)));
  }, [refresh]);

  const upload = async (files) => {
    setUploading(true);
    for (const file of files) {
      const form = new FormData();
      form.append("file", file);
      try {
        const { data } = await api.post("/sources", form);
        setSelected((current) => (current.length < 8 ? [...current, data.id] : current));
        toast.success(`${file.name} added`);
      } catch (e) {
        toast.error(`${file.name}: ${await errorText(e, "Upload failed")}`);
      }
    }
    setUploading(false);
    refresh();
  };

  const remove = async (path, name) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      await api.delete(path);
    } catch (e) {
      toast.error(await errorText(e, "Delete failed"));
    }
    refresh();
  };

  const create = async (kind, instruction, web) => {
    setBusyKind(kind);
    try {
      const { data } = await api.post("/studio", { kind, instruction, web, source_ids: selected });
      if (data.web_failed) toast.warning("Web search did not work this time.");
      setOpen(data);
      refresh();
    } catch (e) {
      toast.error(await errorText(e));
    } finally {
      setBusyKind(null);
    }
  };

  const toggle = (id) =>
    setSelected((current) => {
      if (current.includes(id)) return current.filter((x) => x !== id);
      if (current.length >= 8) { toast.error("You can use up to 8 sources at a time."); return current; }
      return [...current, id];
    });
  const toggleAll = () => setSelected(selected.length === sources.length ? [] : sources.slice(0, 8).map((s) => s.id));

  // All three panels stay mounted so the chat and voice state survive tab switches on phones.
  const panel = (name) => `min-h-0 rounded-2xl border border-slate-200 bg-white ${tab === name ? "block" : "hidden"} lg:block`;

  return (
    <div className="flex h-[100dvh] flex-col gap-3 bg-slate-50 p-3 text-slate-900">
      <Toaster position="top-center" richColors />
      <header className="flex items-baseline gap-3 px-1">
        <h1 className="text-xl font-bold">AI Study Notebook</h1>
        <p className="hidden text-sm text-slate-500 sm:block">Add files, ask questions, create notes.</p>
      </header>
      <nav className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1 lg:hidden">
        {TABS.map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} className={`rounded-lg py-1.5 text-sm font-medium ${tab === key ? "bg-white shadow-sm" : ""}`}>
            {label}
          </button>
        ))}
      </nav>
      <main className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1 gap-3 lg:grid-cols-[270px_minmax(0,1fr)_300px]">
        <section className={panel("sources")}>
          <SourcesPanel sources={sources} selected={selected} onToggle={toggle} onToggleAll={toggleAll}
            onUpload={upload} uploading={uploading} onDelete={(s) => remove(`/sources/${s.id}`, s.filename)} />
        </section>
        <section className={panel("chat")}>
          <ChatPanel sourceIds={selected} />
        </section>
        <section className={panel("studio")}>
          <StudioPanel items={items} selectedCount={selected.length} busyKind={busyKind} onCreate={create}
            onOpen={setOpen} onDelete={(i) => remove(`/items/${i.id}`, i.title)} />
        </section>
      </main>
      {open && <ItemViewer item={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
