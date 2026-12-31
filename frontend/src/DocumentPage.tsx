import { useEffect, useState } from "react";
import AiDecision from "./AiDecision";
import { activityText, askDocument, errorText, fileUrl, getMainPoints, STATUS_LABEL, type ProjectDocument } from "./api";
import type { Message } from "./Assistant";

interface Props {
  doc: ProjectDocument;
  backTo: string; // the page the user came from
  onBack: () => void;
  onEdit: () => void;
}

const EXAMPLES = ["What is the goal of this project?", "Berapakah bajet projek ini?"];

/** UC-03 and UC-04: select a document, see its main points at once, then ask about the same document. */
export default function DocumentPage({ doc, backTo, onBack, onEdit }: Props) {
  return (
    <>
      <button type="button" className="back" onClick={onBack}>← Back to {backTo}</button>
      <div className="page-head">
        <h1>{doc.projectName || doc.originalFileName}</h1>
        <div className="doc-facts">
          <span>{doc.originalFileName}</span>
          <span>Project year: {doc.projectYear ?? "not found"}</span>
          <span>{doc.category ?? "-"}</span>
          <span className={"badge " + doc.status}>{STATUS_LABEL[doc.status]}</span>
          <button type="button" onClick={onEdit}>{doc.status === "NEEDS_REVIEW" ? "Review" : "Edit details"}</button>
          <a className="btn" href={fileUrl(doc.id, true)}>Download</a>
        </div>
        <p className="hint">
          {activityText("Uploaded", doc.uploadedBy, doc.uploadedAt)}
          {doc.editedAt && <>{" · "}{activityText("Last edited", doc.editedBy, doc.editedAt)}</>}
        </p>
      </div>
      <div className="doc-page">
        <div>
          <MainPoints doc={doc} />
          <Questions id={doc.id} />
        </div>
        <div className="doc-file">
          <iframe className="preview" src={fileUrl(doc.id) + "#navpanes=0&view=FitH"} title={`Original file: ${doc.originalFileName}`} />
        </div>
      </div>
    </>
  );
}

function MainPoints({ doc }: { doc: ProjectDocument }) {
  const [points, setPoints] = useState(doc.mainPoints);
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0); // goes up when the user presses "Try again"

  // Older documents have no main points yet: the AI writes them the first time the document is opened.
  useEffect(() => {
    if (points) return;
    let open = true;
    getMainPoints(doc.id)
      .then((d) => open && setPoints(d.mainPoints))
      .catch((e) => open && setError(errorText(e)));
    return () => { open = false; };
  }, [doc.id, points, tries]);

  return (
    <section className="card" aria-live="polite">
      <h2>Main points</h2>
      {points && <ul className="points">{points.split("\n").map((p, i) => <li key={i}>{p}</li>)}</ul>}
      {!points && !error && <p className="hint">The AI is reading the document...<span className="progress" /></p>}
      {error && (
        <div className="error" role="alert">
          {error} <button type="button" onClick={() => { setError(""); setTries(tries + 1); }}>Try again</button>
        </div>
      )}
      <AiDecision doc={doc} />
    </section>
  );
}

function Questions({ id }: { id: number }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const before = messages;
    setMessages([...before, { role: "user", text: q }]);
    setText("");
    setError("");
    setBusy(true);
    try {
      const answer = await askDocument(id, q, before.slice(-10).map(({ role, text }) => ({ role, text })));
      setMessages((m) => [...m, { role: "assistant", text: answer }]);
    } catch (e) {
      setMessages(before); // the question goes back to the box, so it can be sent again
      setText(q);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Ask about this document</h2>
      <p className="hint">The AI answers only from the content of this file.</p>
      {messages.length === 0 && (
        <div className="examples">
          {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => ask(e)} disabled={busy}>{e}</button>)}
        </div>
      )}
      <div className="messages" aria-live="polite">
        {messages.map((m, i) => <div key={i} className={"message " + m.role}><p>{m.text}</p></div>)}
        {busy && <p className="hint">Reading the document...</p>}
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
               placeholder="Type your question" aria-label="Your question about this document" />
        <button type="submit" className="primary" disabled={busy || !text.trim()}>Ask</button>
      </form>
    </section>
  );
}
