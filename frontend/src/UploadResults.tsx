import AiDecision from "./AiDecision";
import { activityText, fileUrl, type ProjectDocument } from "./api";

export interface UploadResult {
  fileName: string;
  doc?: ProjectDocument; // the new record
  existing?: ProjectDocument; // the same file is already stored: the user must choose
  file?: File; // kept only while the user chooses
  error?: string; // why the upload failed
}

interface Props {
  results: UploadResult[];
  busy: boolean;
  onChange: (doc: ProjectDocument) => void;
  onClose: () => void;
  onOpen: (doc: ProjectDocument) => void;
  onUploadAnyway: (result: UploadResult) => void;
  onCancel: (result: UploadResult) => void;
}

/** After an upload: shows what the AI decided for each file. Staff only act if something is wrong. */
export default function UploadResults({ results, busy, onChange, onClose, onOpen, onUploadAnyway, onCancel }: Props) {
  return (
    <section className="card results" aria-label="Upload results">
      <div className="list-head">
        <h2>What the AI did</h2>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <ul>
        {results.map((result, i) => {
          const { fileName, doc, existing, error } = result;
          return (
          <li key={i}>
            {existing ? (
              <div className="warning" role="alert">
                <p><strong>{fileName}</strong> is already in the system. It was not uploaded again.</p>
                <p>
                  Existing record: <button type="button" className="link" onClick={() => onOpen(existing)}>{existing.projectName || existing.originalFileName}</button>
                  {" "}({existing.originalFileName}, year {existing.projectYear ?? "not found"}, {existing.category ?? "no category"})
                </p>
                <p className="hint">{activityText("Uploaded", existing.uploadedBy, existing.uploadedAt)}</p>
                <div className="row">
                  <button type="button" onClick={() => onCancel(result)}>Cancel</button>
                  <button type="button" disabled={busy} onClick={() => onUploadAnyway(result)}>Upload anyway</button>
                </div>
              </div>
            ) : !doc ? (
              <p><strong>{fileName}</strong> could not be uploaded. {error}</p>
            ) : (
              <>
                <div className="result-head">
                  <div>
                    <a href={fileUrl(doc.id)} target="_blank" rel="noopener noreferrer">{doc.projectName || fileName}</a>
                    <div className="hint">{fileName}</div>
                  </div>
                  {doc.status === "NEEDS_REVIEW"
                    ? <span className="badge NEEDS_REVIEW">Needs a person to check</span>
                    : <span className="badge AUTO_ACCEPTED">Filed in {doc.folder?.replace("/", " → ")}</span>}
                  <button type="button" onClick={() => onChange(doc)}>{doc.status === "NEEDS_REVIEW" ? "Review" : "Change"}</button>
                </div>
                <AiDecision doc={doc} />
                {doc.summary && <p>{doc.summary}</p>}
              </>
            )}
          </li>
          );
        })}
      </ul>
    </section>
  );
}
