import AiDecision from "./AiDecision";
import { fileUrl, type ProjectDocument } from "./api";

export interface UploadResult {
  fileName: string;
  doc?: ProjectDocument; // missing when the upload failed
}

interface Props {
  results: UploadResult[];
  onChange: (doc: ProjectDocument) => void;
  onClose: () => void;
}

/** After an upload: shows what the AI decided for each file. Staff only act if something is wrong. */
export default function UploadResults({ results, onChange, onClose }: Props) {
  return (
    <section className="card results" aria-label="Upload results">
      <div className="list-head">
        <h2>What the AI did</h2>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <ul>
        {results.map(({ fileName, doc }, i) => (
          <li key={i}>
            {!doc ? (
              <p><strong>{fileName}</strong> could not be uploaded. Use a PDF, PNG or JPG of up to 15 MB.</p>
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
        ))}
      </ul>
    </section>
  );
}
