import { useEffect, useState } from "react";
import { getSummary, type ListFilters, type Summary } from "./api";
import "./Dashboard.css";

interface Props {
  /** Opens the document list with these filters applied. */
  onOpen: (filters: Partial<ListFilters>) => void;
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

export default function Dashboard({ onOpen }: Props) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getSummary()
      .then(setSummary)
      .catch(() => setError("Cannot load the dashboard. Is Spring Boot running on port 8080?"));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!summary) return <p className="sub">Loading...</p>;

  if (summary.total === 0) {
    return <div className="card empty">No documents yet. Upload one on the Documents tab to see the dashboard.</div>;
  }

  return (
    <div className="dash">
      <div className="tiles">
        <div className="tile">
          <div className="tile-label">Total documents</div>
          <div className="tile-value">{summary.total.toLocaleString()}</div>
        </div>
        <button type="button" className="tile clickable" onClick={() => onOpen({ status: "NEEDS_REVIEW" })}>
          <div className="tile-label"><span className="dot NEEDS_REVIEW" aria-hidden="true">!</span>Needs review</div>
          <div className="tile-value">{summary.needsReview.toLocaleString()}</div>
          <div className="tile-hint">{summary.needsReview > 0 ? "Select to see them" : "Nothing waiting"}</div>
        </button>
        <button type="button" className="tile clickable" onClick={() => onOpen({ status: "CONFIRMED" })}>
          <div className="tile-label"><span className="dot CONFIRMED" aria-hidden="true">✓</span>Confirmed</div>
          <div className="tile-value">{summary.confirmed.toLocaleString()}</div>
        </button>
        <button type="button" className="tile clickable" onClick={() => onOpen({ status: "AUTO_ACCEPTED" })}>
          <div className="tile-label"><span className="dot AUTO_ACCEPTED" aria-hidden="true">A</span>Auto accepted</div>
          <div className="tile-value">{summary.autoAccepted.toLocaleString()}</div>
        </button>
        <div className="tile">
          <div className="tile-label">AI automation rate</div>
          <div className="tile-value">
            {summary.readByAi > 0 ? Math.round((summary.doneByAi / summary.readByAi) * 100) + "%" : "-"}
          </div>
          <div className="tile-hint">
            {summary.readByAi > 0
              ? `${summary.doneByAi} of ${summary.readByAi} files read by AI needed no staff`
              : "No files read by the real AI yet"}
          </div>
        </div>
        <div className="tile">
          <div className="tile-label">Average AI confidence</div>
          <div className="tile-value">
            {summary.averageConfidence != null ? Math.round(summary.averageConfidence * 100) + "%" : "-"}
          </div>
        </div>
      </div>

      <div className="charts">
        <CategoryChart summary={summary} onOpen={onOpen} />
        <YearChart summary={summary} onOpen={onOpen} />
      </div>
    </div>
  );
}

/* ---------- Documents by category: horizontal bars ---------- */

function CategoryChart({ summary, onOpen }: { summary: Summary; onOpen: Props["onOpen"] }) {
  const rows = summary.byCategory;
  const max = Math.max(1, ...rows.map((r) => r.count));

  return (
    <section className="card chart">
      <h2>Documents by category</h2>
      <div className="hbars">
        {rows.map((r) => {
          const share = Math.round((r.count / summary.total) * 100);
          return (
            <button
              key={r.name}
              type="button"
              className="hbar-row"
              onClick={() => onOpen({ category: r.name })}
              aria-label={`${r.name}: ${plural(r.count, "document")}, ${share}% of all. Show these documents.`}
            >
              <span className="hbar-label">{r.name}</span>
              <span className="hbar-track">
                {r.count > 0 && <span className="hbar" style={{ width: `calc((100% - 40px) * ${r.count / max})` }} />}
                <span className="hbar-value">{r.count}</span>
              </span>
              <span className="tip" role="presentation">
                <strong>{r.name}</strong><br />
                {plural(r.count, "document")} · {share}% of all
              </span>
            </button>
          );
        })}
      </div>
      <TableView
        headers={["Category", "Documents", "Share"]}
        rows={rows.map((r) => [r.name, r.count, Math.round((r.count / summary.total) * 100) + "%"])}
      />
    </section>
  );
}

/* ---------- Documents by project year: columns ---------- */

function YearChart({ summary, onOpen }: { summary: Summary; onOpen: Props["onOpen"] }) {
  const known = summary.byYear;

  // Fill the gaps between the first and last year with 0 so the time axis is even.
  // If the range is very wide, show only the years that have documents.
  let cols = known;
  if (known.length > 1) {
    const first = known[0].year;
    const last = known[known.length - 1].year;
    if (last - first <= 40) {
      const counts = new Map(known.map((k) => [k.year, k.count]));
      cols = [];
      for (let y = first; y <= last; y++) cols.push({ year: y, count: counts.get(y) ?? 0 });
    }
  }
  const max = Math.max(1, ...cols.map((c) => c.count));
  const labelEvery = cols.length > 15 ? 5 : 1;

  return (
    <section className="card chart">
      <h2>Documents by project year</h2>
      <p className="chart-sub">The year written inside the document, not the upload date.</p>

      {cols.length === 0 ? (
        <p className="empty">No document has a project year yet.</p>
      ) : (
        <div className="cols" role="list">
          {cols.map((c, i) => {
            const showYear = labelEvery === 1 || c.year % labelEvery === 0 || i === 0 || i === cols.length - 1;
            return (
              <button
                key={c.year}
                type="button"
                role="listitem"
                className="col"
                onClick={() => onOpen({ yearFrom: String(c.year), yearTo: String(c.year) })}
                aria-label={`${c.year}: ${plural(c.count, "document")}. Show these documents.`}
              >
                <span className="col-plot">
                  {c.count > 0 && <span className="col-value">{c.count}</span>}
                  {c.count > 0 && <span className="col-bar" style={{ height: `${(c.count / max) * 100}%` }} />}
                </span>
                <span className="col-year">{showYear ? c.year : ""}</span>
                <span className="tip" role="presentation">
                  <strong>{c.year}</strong><br />
                  {plural(c.count, "document")}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {summary.withoutYear > 0 && (
        <p className="chart-note">
          {plural(summary.withoutYear, "document")} with no project year {summary.withoutYear === 1 ? "is" : "are"} not
          shown. See the end of the Timeline.
        </p>
      )}
      <TableView headers={["Year", "Documents"]} rows={known.map((k) => [k.year, k.count])} />
    </section>
  );
}

/* ---------- The same numbers as a plain table (for screen readers and exact values) ---------- */

function TableView({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return (
    <details className="table-view">
      <summary>Show as table</summary>
      <table>
        <thead>
          <tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === "number" ? "num" : ""}>{v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
