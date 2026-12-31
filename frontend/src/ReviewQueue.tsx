import { useCallback, useEffect, useState } from "react";
import { listDocuments, NO_FILTERS, type ProjectDocument } from "./api";
import ReviewForm from "./ReviewForm";

/** Part of UC-02: documents the AI was not sure about. The least certain ones come first. */
export default function ReviewQueue({ onChanged }: { onChanged: () => void }) {
  const [docs, setDocs] = useState<ProjectDocument[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<ProjectDocument | null>(null);

  const load = useCallback(async () => {
    try {
      const waiting = await listDocuments({ ...NO_FILTERS, status: "NEEDS_REVIEW" });
      setDocs(waiting.sort((a, b) => (a.confidence ?? 0) - (b.confidence ?? 0)));
      setError("");
    } catch {
      setError("Cannot load the review queue. Is Spring Boot running on port 8080?");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <div className="error">{error}</div>;
  if (!docs) return <p className="sub">Loading...</p>;

  if (docs.length === 0) return <div className="card empty">Nothing to review. Every document is accepted or confirmed.</div>;

  return (
    <>
      <ul className="queue panel">
        {docs.map((d) => (
          <li key={d.id} className="queue-item">
            <div className="queue-info">
              <strong>{d.projectName || "Project name not found"}</strong>
              <span className="hint">{d.originalFileName}</span>
              <span className="hint">
                Year: {d.projectYear ?? "not found"} · Category: {d.category ?? "-"} · Confidence:{" "}
                {Math.round((d.confidence ?? 0) * 100)}%
              </span>
            </div>
            <button className="primary" onClick={() => setOpen(d)}>Review</button>
          </li>
        ))}
      </ul>
      {open && (
        <ReviewForm key={open.id} doc={open} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load(); onChanged(); }} />
      )}
    </>
  );
}
