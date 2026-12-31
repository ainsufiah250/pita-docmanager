import { useCallback, useEffect, useState } from "react";
import {
  countRecommendations,
  deleteDocument,
  errorText,
  existingDocument,
  getSummary,
  listCategories,
  listDocuments,
  listFolders,
  NO_FILTERS,
  readAgain,
  ROLE_LABEL,
  reportUrl,
  STATUS_LABEL,
  STATUSES,
  uploadDocument,
  type Category,
  type Folder,
  type ListFilters,
  type ProjectDocument,
  type User,
} from "./api";
import Admin from "./Admin";
import Assistant, { type Message } from "./Assistant";
import CategoryEditor from "./CategoryEditor";
import Dashboard from "./Dashboard";
import DocumentPage from "./DocumentPage";
import Icon from "./Icon";
import RecordsAgent from "./RecordsAgent";
import ReviewForm from "./ReviewForm";
import ReviewQueue from "./ReviewQueue";
import RowMenu from "./RowMenu";
import Timeline from "./Timeline";
import UploadResults, { type UploadResult } from "./UploadResults";
import "./App.css";

type View = "documents" | "review" | "agent" | "timeline" | "dashboard" | "assistant" | "admin";
const PAGES: { view: View; label: string; about: string }[] = [
  { view: "documents", label: "Documents", about: "Upload project files. The AI finds the real project year and files them for you." },
  { view: "review", label: "Review queue", about: "Files the AI was not sure about. Check the details and confirm them." },
  { view: "agent", label: "Records Agent", about: "The agent checks all records by itself, every night and after new uploads. It never deletes or merges anything without your approval." },
  { view: "timeline", label: "Timeline", about: "Projects by the year written inside each document, oldest first." },
  { view: "dashboard", label: "Dashboard", about: "Totals for all documents. Select a number or a bar to see its files." },
  { view: "assistant", label: "Ask AI", about: "Ask about your documents in English or Bahasa Malaysia. The AI can search and read, but it cannot change or delete." },
  { view: "admin", label: "Administration", about: "Manage user accounts and document categories." },
];

const MAX_BYTES = 15 * 1024 * 1024; // the same limit as in application.properties

interface Props {
  user: User;
  onLogout: () => void;
  onChangePassword: () => void;
}

export default function App({ user, onLogout, onChangePassword }: Props) {
  const [docs, setDocs] = useState<ProjectDocument[]>([]);
  const [filters, setFilters] = useState<ListFilters>(NO_FILTERS);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [results, setResults] = useState<UploadResult[]>([]); // what the AI did with the last upload
  const [busy, setBusy] = useState(""); // text to show while the AI works, "" = not busy
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ProjectDocument | null>(null);
  const [view, setView] = useState<View>("documents");
  const [opened, setOpened] = useState<ProjectDocument | null>(null); // the document page, shown instead of the list
  const [toReview, setToReview] = useState(0); // the number beside "Review queue" in the sidebar
  const [toDecide, setToDecide] = useState(0); // the number beside "Records Agent"
  const [dragging, setDragging] = useState(false); // files are held over the upload box
  const [messages, setMessages] = useState<Message[]>([]); // kept here so the chat stays when you change page

  /** From the dashboard: show the document list with only these filters set. */
  function openFiltered(f: Partial<ListFilters>) {
    setOpened(null);
    setFilters({ ...NO_FILTERS, sort: filters.sort, ...f });
    setView("documents");
  }

  const setFilter = (key: keyof ListFilters, value: string) =>
    setFilters((f) => ({ ...f, [key]: value }));

  const filtersActive =
    filters.q !== "" || filters.category !== "" || filters.status !== "" ||
    filters.yearFrom !== "" || filters.yearTo !== "" || filters.folder !== "";

  const load = useCallback(async () => {
    try {
      const [list, allFolders, allCategories] = await Promise.all([listDocuments(filters), listFolders(), listCategories()]);
      setDocs(list);
      setFolders(allFolders);
      setCategories(allCategories);
      setError("");
    } catch {
      setError("Cannot reach the backend. Is Spring Boot running on port 8080?");
    }
  }, [filters]);

  // Load again when the filters change, and when the user comes back to this page.
  useEffect(() => {
    if (view === "documents") load();
  }, [load, view]);

  const countToReview = useCallback(() => {
    getSummary().then((s) => setToReview(s.needsReview)).catch(() => {}); // the page itself shows the error
    countRecommendations().then(setToDecide).catch(() => {});
  }, []);

  // Count again when the page changes and after the list is loaded again.
  useEffect(countToReview, [countToReview, view, docs]);

  // The Records Agent works by itself, so look once a minute.
  useEffect(() => {
    const timer = window.setInterval(countToReview, 60000);
    return () => window.clearInterval(timer);
  }, [countToReview]);

  /** From the Records Agent page: open a document by its number. */
  async function openById(id: number) {
    const found = (await listDocuments(NO_FILTERS).catch(() => [])).find((d) => d.id === id);
    if (found) setOpened(found);
  }

  /** Uploads one file and tells what happened to it. */
  async function send(file: File, allowCopy: boolean): Promise<UploadResult> {
    if (file.size > MAX_BYTES) return { fileName: file.name, error: "This file is larger than 15 MB." };
    try {
      return { fileName: file.name, doc: await uploadDocument(file, allowCopy) };
    } catch (e) {
      const existing = existingDocument(e);
      return existing ? { fileName: file.name, file, existing } : { fileName: file.name, error: errorText(e) };
    }
  }

  /** The same file is already stored, but the user wants a second copy. */
  async function onUploadAnyway(result: UploadResult) {
    if (!result.file || busy) return;
    setBusy(`AI is reading ${result.fileName}...`);
    const next = await send(result.file, true);
    setResults((r) => r.map((x) => (x === result ? next : x)));
    setBusy("");
    load();
  }

  /** Uploads the chosen files one by one. The AI reads each file and decides by itself. */
  async function onFiles(files: File[]) {
    if (files.length === 0 || busy) return;
    setResults([]);
    for (const [i, file] of files.entries()) {
      setBusy(files.length === 1 ? "AI is reading the file..." : `AI is reading file ${i + 1} of ${files.length}: ${file.name}`);
      const result = await send(file, false);
      setResults((r) => [...r, result]);
    }
    setBusy("");
    load();
  }

  async function onReadAgain(d: ProjectDocument) {
    setBusy(`AI is reading ${d.originalFileName} again...`);
    try {
      const doc = await readAgain(d.id);
      setResults([{ fileName: doc.originalFileName, doc }]);
      await load();
    } catch {
      setError("The AI could not read the file now. Check the internet and the Gemini limit, then try again.");
    } finally {
      setBusy("");
    }
  }

  /** After staff change a record: show the new details in the upload results too. */
  function onSaved(saved: ProjectDocument) {
    setEditing(null);
    setOpened((o) => (o?.id === saved.id ? saved : o));
    setResults((r) => r.map((x) => (x.doc?.id === saved.id ? { ...x, doc: saved } : x.existing?.id === saved.id ? { ...x, existing: saved } : x)));
    load();
  }

  const [folderYear] = filters.folder.split("/"); // the year part of "2026/Proposal"
  const years = [...new Set(folders.flatMap((f) => (f.name ? [f.name.split("/")[0]] : [])))];
  const countIn = (year: string) =>
    folders.filter((f) => f.name?.startsWith(year + "/")).reduce((sum, f) => sum + f.count, 0);
  const waiting = folders.find((f) => f.name === null);
  const page = PAGES.find((p) => p.view === view)!;
  const selectedCategory = categories.find((c) => c.name === filters.category);

  async function onDelete(d: ProjectDocument) {
    if (!window.confirm(`Delete "${d.originalFileName}"? The file will be removed and cannot be recovered.`)) return;
    try {
      await deleteDocument(d.id);
      setResults((r) => r.filter((x) => x.doc?.id !== d.id && x.existing?.id !== d.id));
      await load();
    } catch {
      setError("Delete failed. Please try again.");
    }
  }

  return (
    <div className="app">
      <header className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <div>
            <strong>Document Manager</strong>
            <span>CDO’s Office, UMT</span>
          </div>
        </div>
        <nav className="nav" aria-label="Pages">
          {PAGES.filter((p) => p.view !== "admin" || user.role === "ADMIN").map((p) => (
            <button key={p.view} type="button" aria-current={view === p.view ? "page" : undefined} onClick={() => { setOpened(null); setView(p.view); }}>
              <Icon name={p.view} />
              {p.label}
              {p.view === "review" && toReview > 0 && <span className="nav-count" title={`${toReview} waiting`}>{toReview}</span>}
              {p.view === "agent" && toDecide > 0 && <span className="nav-count" title={`${toDecide} to decide`}>{toDecide}</span>}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <strong>{user.name}</strong>
          <span>{ROLE_LABEL[user.role]}</span>
          <div>
            <button type="button" onClick={onChangePassword}>Change password</button>
            <button type="button" onClick={onLogout}>Log out</button>
          </div>
        </div>
      </header>

      <main className="page">
      {opened ? (
        <DocumentPage key={"page" + opened.id} doc={opened} backTo={page.label} onBack={() => setOpened(null)} onEdit={() => setEditing(opened)} />
      ) : (
      <>
      <div className="page-head">
        <h1>{page.label}</h1>
        <p className="sub">{page.about}</p>
      </div>

      {view === "dashboard" && <Dashboard onOpen={openFiltered} />}
      {view === "review" && <ReviewQueue onChanged={countToReview} />}
      {view === "agent" && <RecordsAgent canRun={user.role === "ADMIN"} onOpen={openById} onChanged={countToReview} />}
      {view === "timeline" && <Timeline onOpen={setOpened} />}
      {view === "assistant" && <Assistant messages={messages} setMessages={setMessages} />}

      {view === "admin" && user.role === "ADMIN" && <Admin me={user} />}

      {view === "documents" && (
      <>
      <label
        className={"upload" + (busy ? " busy" : "") + (dragging ? " over" : "")}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); onFiles([...e.dataTransfer.files]); }}
      >
        <Icon name="upload" />
        <span className="upload-text" role="status">
          <strong>{busy || "Drop files here, or choose them"}</strong>
          {busy ? <span className="progress" /> : <span className="hint">PDF, PNG or JPG, up to 15 MB each. You can add many at once.</span>}
        </span>
        {!busy && <span className="fake-button">Choose files</span>}
        <input type="file" accept=".pdf,.png,.jpg,.jpeg" multiple disabled={busy !== ""}
               onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; onFiles(files); }} />
      </label>

      {error && <div className="error" role="alert">{error}</div>}
      {results.length > 0 && (
        <UploadResults results={results} busy={busy !== ""} onChange={setEditing} onClose={() => setResults([])}
                       onOpen={setOpened} onUploadAnyway={onUploadAnyway}
                       onCancel={(result) => setResults((r) => r.filter((x) => x !== result))} />
      )}

      <div className="folders" role="group" aria-label="Year folders">
        <button type="button" aria-pressed={filters.folder === ""} onClick={() => setFilter("folder", "")}>All files</button>
        {years.map((y) => (
          <button key={y} type="button" aria-pressed={folderYear === y} onClick={() => setFilter("folder", y)}>
            <Icon name="folder" />{y} <span className="hint">{countIn(y)}</span>
          </button>
        ))}
        {waiting && (
          <button type="button" aria-pressed={filters.folder === "none"} onClick={() => setFilter("folder", "none")}>
            Not in a folder yet <span className="hint">{waiting.count}</span>
          </button>
        )}
      </div>
      {years.includes(folderYear) && (
        <div className="folders inside" role="group" aria-label={`Folders inside ${folderYear}`}>
          {folders.filter((f) => f.name?.startsWith(folderYear + "/")).map((f) => (
            <button key={f.name} type="button" aria-pressed={filters.folder === f.name}
                    onClick={() => setFilter("folder", filters.folder === f.name ? folderYear : f.name!)}>
              <Icon name="folder" />{f.name!.split("/")[1]} <span className="hint">{f.count}</span>
            </button>
          ))}
        </div>
      )}

      <section className="panel" aria-label="Document list">
      <div className="toolbar">
        <div className="search">
          <Icon name="search" />
          <input placeholder="Search name, tag, category or summary" aria-label="Search" value={filters.q} onChange={(e) => setFilter("q", e.target.value)} />
        </div>
        <select value={filters.category} onChange={(e) => setFilter("category", e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.name} value={c.name}>{c.name}{c.createdByAi ? " (AI)" : ""}</option>)}
        </select>
        <select value={filters.status} onChange={(e) => setFilter("status", e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <input type="number" placeholder="Year from" min="1950" max="2100" value={filters.yearFrom}
               onChange={(e) => setFilter("yearFrom", e.target.value)} aria-label="Year from" />
        <input type="number" placeholder="Year to" min="1950" max="2100" value={filters.yearTo}
               onChange={(e) => setFilter("yearTo", e.target.value)} aria-label="Year to" />
        <select value={filters.sort} onChange={(e) => setFilter("sort", e.target.value)} aria-label="Sort">
          <option value="oldest">Oldest project first</option>
          <option value="newest">Newest project first</option>
        </select>
        {filtersActive && (
          <button type="button" onClick={() => setFilters({ ...NO_FILTERS, sort: filters.sort })}>Clear filters</button>
        )}
      </div>

      {selectedCategory?.createdByAi && (
        <CategoryEditor key={selectedCategory.name} name={selectedCategory.name} categories={categories}
                        onRenamed={(name) => { setFilter("category", name); load(); }} />
      )}

      <div className="list-head">
        <p className="count">
          {docs.length} document{docs.length === 1 ? "" : "s"}{filtersActive ? " match your filters" : ""}
        </p>
        <span className="exports">
          <a className="btn" href={reportUrl("excel", filters)}><Icon name="download" />Excel report</a>
          <a className="btn" href={reportUrl("pdf", filters)}><Icon name="download" />PDF report</a>
        </span>
      </div>

      <div className="table-wrap">
      <table className="docs">
        <thead>
          <tr>
            <th>Document</th><th>Year</th><th>Category</th><th>Tags</th>
            <th className="num">Confidence</th><th>Status</th><th aria-label="Actions"></th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <tr key={d.id}>
              <td className="doc">
                <button type="button" className="link" onClick={() => setOpened(d)}>{d.projectName || d.originalFileName}</button>
                <span className="hint">{d.originalFileName}</span>
                {d.summary && <details className="summary"><summary>Summary</summary><p>{d.summary}</p></details>}
              </td>
              <td>{d.projectYear ?? "-"}</td>
              <td>{d.category ?? "-"}{categories.some((c) => c.createdByAi && c.name === d.category) && <>{" "}<span className="ai-mark" title="Category created by the AI">AI</span></>}</td>
              <td>
                {d.tags
                  ? d.tags.split(",").map((t) => t.trim()).filter(Boolean).map((t) => <span key={t} className="tag">{t}</span>)
                  : "-"}
              </td>
              <td className="num">{d.confidence != null ? Math.round(d.confidence * 100) + "%" : "-"}</td>
              <td><span className={"badge " + d.status}>{STATUS_LABEL[d.status]}</span></td>
              <td><div className="actions">
                {d.status === "NEEDS_REVIEW" && <button type="button" onClick={() => setEditing(d)}>Review</button>}
                <RowMenu doc={d} onOpen={() => setOpened(d)} onEdit={() => setEditing(d)} onReadAgain={busy ? undefined : () => onReadAgain(d)} onDelete={() => onDelete(d)} />
              </div></td>
            </tr>
          ))}
          {docs.length === 0 && (
            <tr><td colSpan={7} className="empty">{filtersActive ? "No documents match your filters." : "No documents yet. Upload one above."}</td></tr>
          )}
        </tbody>
      </table>
      </div>
      </section>
      </>
      )}
      </>
      )}

      {editing && (
        <ReviewForm key={editing.id} doc={editing} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
      </main>
    </div>
  );
}
