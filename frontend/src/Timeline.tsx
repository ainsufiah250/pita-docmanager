import { useEffect, useState } from "react";
import { listDocuments, NO_FILTERS, type ProjectDocument } from "./api";

/** Part of UC-05: documents grouped by the ACTUAL project year (not the upload date), oldest year first. */
export default function Timeline({ onOpen }: { onOpen: (d: ProjectDocument) => void }) {
  const [docs, setDocs] = useState<ProjectDocument[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listDocuments(NO_FILTERS) // the backend already sorts by project year, oldest first
      .then(setDocs)
      .catch(() => setError("Cannot load the timeline. Is Spring Boot running on port 8080?"));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!docs) return <p className="sub">Loading...</p>;
  if (docs.length === 0) return <div className="card empty">No documents yet. Upload one on the Documents page.</div>;

  // Build groups such as { 2015: [doc, doc], 2019: [doc] }
  const byYear = new Map<number, ProjectDocument[]>();
  for (const d of docs) {
    if (d.projectYear != null) byYear.set(d.projectYear, [...(byYear.get(d.projectYear) ?? []), d]);
  }
  const noYear = docs.filter((d) => d.projectYear == null);

  return (
      <ol className="timeline">
        {[...byYear].map(([year, items], i) => (
          <li key={year}>
            <h2>{year}{i === 0 && <span className="oldest"> Oldest</span>}</h2>
            <Items docs={items} onOpen={onOpen} />
          </li>
        ))}
        {noYear.length > 0 && (
          <li className="unknown">
            <h2>Year not found</h2>
            <Items docs={noYear} onOpen={onOpen} />
          </li>
        )}
      </ol>
  );
}

function Items({ docs, onOpen }: { docs: ProjectDocument[]; onOpen: (d: ProjectDocument) => void }) {
  return (
    <ul className="timeline-items">
      {docs.map((d) => (
        <li key={d.id}>
          <button type="button" className="link" onClick={() => onOpen(d)}>{d.projectName || d.originalFileName}</button>
          <span className="hint">{d.category ?? "-"}</span>
          {d.status === "NEEDS_REVIEW" && <span className="badge NEEDS_REVIEW">Needs review</span>}
        </li>
      ))}
    </ul>
  );
}
