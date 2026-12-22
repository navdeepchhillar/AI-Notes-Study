import axios from "axios";

const BASE = process.env.REACT_APP_BACKEND_URL || "http://127.0.0.1:8000";
export const api = axios.create({ baseURL: `${BASE}/api` });

export const errorText = async (e, fallback = "Something went wrong") => {
  if (!e.response) return "Cannot reach the backend. Is it running on port 8000?";
  let data = e.response.data;
  if (data instanceof Blob) {
    try { data = JSON.parse(await data.text()); } catch { return fallback; }
  }
  return typeof data?.detail === "string" ? data.detail : fallback;
};

export const download = async (title, content, format) => {
  const response = await api.post("/export", { title: title.slice(0, 200), content, format }, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 60).trim() || "notes"}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
