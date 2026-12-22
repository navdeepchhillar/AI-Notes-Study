export default function Citations({ citations = [] }) {
  if (!citations.length) return null;
  return (
    <ul className="mt-3 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-500">
      {citations.map((c) => (
        <li key={c.n} className="break-words">
          <span className="font-semibold text-slate-700">[{c.n}]</span>{" "}
          {c.url ? (
            <a href={c.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{c.title}</a>
          ) : (
            <>
              {c.title}
              {c.coverage < 100 && <span className="text-amber-600"> (read about {c.coverage}% of it)</span>}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
