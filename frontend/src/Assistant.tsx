import { useState } from "react";
import { askAgent, fileUrl, type AgentReply } from "./api";

export interface Message {
  role: "user" | "assistant";
  text: string;
  answer?: AgentReply; // only for assistant messages
}

interface Props {
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}

const EXAMPLES = ["Which project is the oldest?", "How many documents are there?", "Projek mana yang paling lama?"];

/** The AI agent. It chooses which tools to use, and every step it took is shown under its answer. */
export default function Assistant({ messages, setMessages }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = messages.slice(-10).map(({ role, text }) => ({ role, text }));
    setMessages((m) => [...m, { role: "user", text: q }]);
    setText("");
    setError("");
    setBusy(true);
    try {
      const answer = await askAgent(q, history);
      setMessages((m) => [...m, { role: "assistant", text: answer.reply, answer }]);
    } catch {
      setError("The assistant did not answer. Is Spring Boot running on port 8080?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card chat">
      {messages.length === 0 && (
        <div className="examples">
          {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => ask(e)} disabled={busy}>{e}</button>)}
        </div>
      )}

      <div className="messages" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={"message " + m.role}>
            <p>{m.text}</p>
            {m.answer && <Details answer={m.answer} />}
          </div>
        ))}
        {busy && <p className="hint">Thinking and searching...</p>}
      </div>

      {error && <div className="error">{error}</div>}

      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
               placeholder="e.g. Show proposals before 2020" aria-label="Your question" />
        <button type="submit" className="primary" disabled={busy || !text.trim()}>Ask</button>
      </form>
    </div>
  );
}

function Details({ answer }: { answer: AgentReply }) {
  return (
    <>
      {answer.documents.length > 0 && (
        <ul className="found">
          {answer.documents.map((d) => (
            <li key={d.id}>
              <a href={fileUrl(d.id)} target="_blank" rel="noopener noreferrer">{d.projectName || d.originalFileName}</a>{" "}
              <span className="hint">{d.projectYear ?? "no year"} · {d.category ?? "-"}</span>
            </li>
          ))}
        </ul>
      )}
      <details className="steps">
        <summary>How I got this ({answer.steps.length} step{answer.steps.length === 1 ? "" : "s"})</summary>
        <ol>
          {answer.steps.map((s, i) => <li key={i}><code>{s.tool} {s.input}</code><br />{s.result}</li>)}
        </ol>
        <p>Answered by: {answer.mode}</p>
      </details>
      {answer.mode.startsWith("DEMO") && <p className="demo">Demo mode: simple keyword rules, not real AI.</p>}
    </>
  );
}
