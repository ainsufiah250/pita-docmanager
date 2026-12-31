import { useEffect, useRef, useState } from "react";
import { fileUrl, type ProjectDocument } from "./api";

interface Props {
  doc: ProjectDocument;
  onOpen: () => void;
  onEdit: () => void;
  onReadAgain?: () => void; // missing while the AI is busy
  onDelete: () => void;
}

const MENU_HEIGHT = 250;

/** The "⋯" button of a table row. It keeps all the actions in one small menu. */
export default function RowMenu({ doc, onOpen, onEdit, onReadAgain, onDelete }: Props) {
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null); // null = closed
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = position !== null;

  // While the menu is open: close it on a click outside, Escape or scrolling.
  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    const onPointer = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function toggle() {
    if (open || !button.current) return setPosition(null);
    const r = button.current.getBoundingClientRect();
    const fitsBelow = r.bottom + MENU_HEIGHT < window.innerHeight;
    setPosition({
      top: fitsBelow ? r.bottom + 4 : Math.max(4, r.top - MENU_HEIGHT),
      right: document.documentElement.clientWidth - r.right,
    });
  }

  function run(action: () => void) {
    setPosition(null);
    action();
  }

  return (
    <div ref={box}>
      <button ref={button} type="button" className="more" onClick={toggle} aria-expanded={open}
              aria-label={`More actions for ${doc.originalFileName}`}>⋯</button>
      {position && (
        <div className="menu" style={position}>
          <button type="button" onClick={() => run(onOpen)}>Main points and questions</button>
          <a href={fileUrl(doc.id)} target="_blank" rel="noopener noreferrer" onClick={() => setPosition(null)}>Open original file</a>
          <a href={fileUrl(doc.id, true)} onClick={() => setPosition(null)}>Download</a>
          <button type="button" onClick={() => run(onEdit)}>Edit details</button>
          <button type="button" disabled={!onReadAgain} onClick={() => onReadAgain && run(onReadAgain)}>Read again with AI</button>
          <button type="button" className="danger" onClick={() => run(onDelete)}>Delete</button>
        </div>
      )}
    </div>
  );
}
