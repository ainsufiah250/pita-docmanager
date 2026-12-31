import type { ProjectDocument } from "./api";

/** Shows why the AI chose this year, with the proof from the document. */
export default function AiDecision({ doc }: { doc: ProjectDocument }) {
  if (doc.aiYear != null && doc.projectYear !== doc.aiYear) {
    return (
      <p className="decision">
        Staff changed the year from {doc.aiYear} to {doc.projectYear ?? "-"}. The AI uses this as an example next time.
      </p>
    );
  }
  if (!doc.yearReason && !doc.yearProof) return null;
  return (
    <div className="decision">
      {doc.yearReason && <p>{doc.yearReason}</p>}
      {doc.yearProof && (
        <p>
          Proof{doc.yearPage ? ` (page ${doc.yearPage})` : ""}: <q>{doc.yearProof}</q>
        </p>
      )}
    </div>
  );
}
