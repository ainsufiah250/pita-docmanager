import { useCallback, useEffect, useState } from "react";
import {
  approveRecommendation,
  errorText,
  getAgentOverview,
  rejectRecommendation,
  runAgent,
  STATUS_LABEL,
  undoAgentAction,
  type AgentOverview,
  type Recommendation,
} from "./api";

const PROBLEM = {
  MISSING_REPORT: "Missing report",
  YEAR_CONFLICT: "Year conflict",
  DUPLICATE: "Duplicate",
  SAME_CATEGORY: "Same category",
  WAITING_REVIEW: "Waiting for review",
};
const STARTED = { SCHEDULE: "started by the schedule", UPLOAD: "started after new uploads", MANUAL: "started by the CDO Office Manager" };
const DECISION = { OPEN: "Open", APPROVED: "Approved", REJECTED: "Rejected", CLOSED: "Closed", OUT_OF_DATE: "Out of date" };
const STEP = { LOOK: "Looked", FIX_NAME: "Corrected", READ_AGAIN: "Read again", RECOMMEND: "Recommended", SKIP: "Skipped", CLOSE: "Closed", PROBLEM: "Problem" };

const when = (time: string) => new Date(time).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

interface Props {
  canRun: boolean;
  onOpen: (documentId: number) => void;
  onChanged: () => void;
}

/** UC-08 and UC-09: what the agent did by itself, and the changes that wait for a person. */
export default function RecordsAgent({ canRun, onOpen, onChanged }: Props) {
  const [data, setData] = useState<AgentOverview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await getAgentOverview());
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  }, [onChanged]);

  // The agent can start by itself at any time, so the page looks for news.
  const running = data?.running ?? false;
  useEffect(() => {
    load();
    const timer = window.setInterval(load, running ? 2000 : 15000);
    return () => window.clearInterval(timer);
  }, [load, running]);

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    }
    setRejecting(null);
    setReason("");
    await load();
    setBusy(false);
  }

  function approve(r: Recommendation, targets: string[]) {
    const question =
      r.type === "DUPLICATE" ? `Delete ${targets.join(", ")}? The file will be removed and cannot be recovered.`
      : r.type === "SAME_CATEGORY" ? `Move all documents from "${r.oldValue}" to "${r.newValue}"?`
      : `Set the project year of ${targets.join(", ")} to ${r.newValue}?`;
    if (window.confirm(question)) act(() => approveRecommendation(r.id));
  }

  if (!data) return error ? <div className="error" role="alert">{error}</div> : <p className="sub">Loading...</p>;
  const last = data.lastRun;

  return (
    <>
      <section className="card briefing">
        <div>
          <h2>Latest briefing</h2>
          <p role="status">{running ? "The agent is checking the records now..." : last ? last.briefing : "The agent has not checked the records yet."}</p>
          {last && !running && <span className="hint">{when(last.finishedAt)}, {STARTED[last.startedBy]}</span>}
        </div>
        {canRun && <button type="button" className="primary" disabled={running || busy} onClick={() => act(runAgent)}>Run now</button>}
      </section>

      {error && <div className="error" role="alert">{error}</div>}

      <section className="panel" aria-label="Recommendations">
        <h2 className="panel-title">Waiting for your decision ({data.open.length})</h2>
        <p className="sub panel-sub">The agent does not make these changes by itself. Check the proof, then approve or reject.</p>
        {data.open.length === 0 && <p className="empty">Nothing to decide.</p>}
        <ul className="recommendations">
          {data.open.map(({ recommendation: r, documents, canApprove }) => (
            <li key={r.id}>
              <div className="result-head">
                <div><strong>{r.title}</strong></div>
                <span className="tag">{PROBLEM[r.type]}</span>
                <span className="tag">{r.foundBy === "AI" ? "Found by the AI" : "Found by a rule"}</span>
              </div>
              <p>{r.reason}</p>
              <p className="hint"><strong>Proof:</strong> {r.proof}</p>
              <ul className="found">
                {documents.map((d) => (
                  <li key={d.id}>
                    <button type="button" className="link" onClick={() => onOpen(d.id)}>{d.fileName}</button>{" "}
                    <span className="hint">
                      number {d.id}, {d.projectYear ?? "no year"}, {d.category ?? "no category"}, {STATUS_LABEL[d.status].toLowerCase()}
                      {canApprove && d.target && (r.type === "DUPLICATE" ? " (extra copy)" : r.type === "YEAR_CONFLICT" ? ` (year becomes ${r.newValue})` : "")}
                    </span>
                  </li>
                ))}
              </ul>
              {rejecting === r.id ? (
                <form className="toolbar" onSubmit={(e) => { e.preventDefault(); act(() => rejectRecommendation(r.id, reason)); }}>
                  <input autoFocus maxLength={300} placeholder="Reason (optional)" aria-label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <button className="primary" disabled={busy}>Reject</button>
                  <button type="button" onClick={() => { setRejecting(null); setReason(""); }}>Cancel</button>
                </form>
              ) : (
                <div className="toolbar">
                  {canApprove && (
                    <button type="button" className="primary" disabled={busy || running} onClick={() => approve(r, documents.filter((d) => d.target).map((d) => `${d.fileName} (number ${d.id})`))}>Approve</button>
                  )}
                  <button type="button" disabled={busy || running} onClick={() => { setRejecting(r.id); setReason(""); }}>Reject</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-label="Activity log">
        <h2 className="panel-title">Activity log</h2>
        <p className="sub panel-sub">Every step of the agent, newest first. A corrected project name can be undone.</p>
        <div className="table-wrap">
          <table className="log">
            <thead><tr><th>Time</th><th>Step</th><th>What the agent did</th><th aria-label="Undo"></th></tr></thead>
            <tbody>
              {data.log.map((a) => (
                <tr key={a.id}>
                  <td>{when(a.doneAt)}</td>
                  <td>{STEP[a.type]}</td>
                  <td>{a.details}{a.undoneAt && <span className="hint"> Undone by {a.undoneBy}, {when(a.undoneAt)}.</span>}</td>
                  <td>{a.type === "FIX_NAME" && !a.undoneAt && <button type="button" disabled={busy || running} onClick={() => act(() => undoAgentAction(a.id))}>Undo</button>}</td>
                </tr>
              ))}
              {data.log.length === 0 && <tr><td colSpan={4} className="empty">No activity yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {data.decided.length > 0 && (
        <section className="panel" aria-label="Decided recommendations">
          <h2 className="panel-title">Decided</h2>
          <div className="table-wrap">
            <table className="log">
              <thead><tr><th>Time</th><th>Decision</th><th>Recommendation</th><th>By</th></tr></thead>
              <tbody>
                {data.decided.map((r) => (
                  <tr key={r.id}>
                    <td>{r.decidedAt && when(r.decidedAt)}</td>
                    <td>{DECISION[r.status]}</td>
                    <td>{r.title}{r.decisionNote && <span className="hint"> {r.decisionNote}</span>}</td>
                    <td>{r.decidedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
