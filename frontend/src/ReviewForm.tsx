import { useEffect, useState } from "react";
import AiDecision from "./AiDecision";
import { confirmDocument, fileUrl, listCategories, type ProjectDocument } from "./api";

interface Props {
  doc: ProjectDocument;
  onClose: () => void;
  onSaved: (saved: ProjectDocument) => void;
}

/** UPDATE (the U in CRUD): shows the original file beside the form, so staff can check and correct the AI. */
export default function ReviewForm({ doc, onClose, onSaved }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState<string[]>([doc.category ?? "Other"]);

  useEffect(() => {
    listCategories()
      .then((all) => setCategories((now) => [...new Set([...now, ...all.map((c) => c.name)])]))
      .catch(() => setError("Could not load the categories."));
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const year = String(f.get("year") ?? "").trim();
    setSaving(true);
    try {
      const saved = await confirmDocument(doc.id, {
        projectName: String(f.get("name") ?? ""),
        projectYear: year ? Number(year) : null,
        category: String(f.get("category") ?? "Other"),
        tags: String(f.get("tags") ?? ""),
      });
      onSaved(saved);
    } catch {
      setError("Could not save. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div className="overlay">
      <div className="modal" role="dialog" aria-modal="true" aria-label="Review document details">
        <iframe className="preview" src={fileUrl(doc.id) + "#navpanes=0&view=FitH"} title={`Original file: ${doc.originalFileName}`} />
        <form className="modal-form" onSubmit={onSubmit}>
          <h2>Check the details</h2>
          <p className="sub">
            {doc.originalFileName}
            <br />
            AI confidence: {Math.round((doc.confidence ?? 0) * 100)}% · {doc.aiSource?.startsWith("GEMINI") ? `Read by: ${doc.aiSource}` : "The AI could not be reached"}
          </p>
          <AiDecision doc={doc} />
          {doc.summary && <p className="decision">{doc.summary}</p>}
          {error && <div className="error">{error}</div>}
          <label>Project name
            <input name="name" defaultValue={doc.projectName ?? ""} maxLength={255} required />
          </label>
          <label>Project year <span className="hint">(the year written inside the document)</span>
            <input name="year" type="number" min="1950" max="2100" defaultValue={doc.projectYear ?? ""} />
          </label>
          <label>Category
            <select name="category" defaultValue={doc.category ?? "Other"}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Tags <span className="hint">(separate with commas)</span>
            <input name="tags" defaultValue={doc.tags ?? ""} placeholder="e.g. STEM, Outreach" />
          </label>
          <div className="row">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary" disabled={saving}>{saving ? "Saving..." : "Confirm"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
