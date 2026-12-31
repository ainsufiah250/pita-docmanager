import { useState } from "react";
import { renameCategory, type Category } from "./api";

interface Props {
  name: string;
  categories: Category[];
  onRenamed: (newName: string) => void;
}

/** Shown when staff select a category that the AI created: rename it, or merge it into another one. */
export default function CategoryEditor({ name, categories, onRenamed }: Props) {
  const [text, setText] = useState(name);
  const [error, setError] = useState("");
  const target = categories.find((c) => c.name !== name && c.name.toLowerCase() === text.trim().toLowerCase());

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (target && !window.confirm(`Merge "${name}" into "${target.name}"? This cannot be undone in one step.`)) return;
    try {
      onRenamed(await renameCategory(name, text));
    } catch {
      setError("Could not rename the category. Please try again.");
    }
  }

  return (
    <form className="toolbar category-editor" onSubmit={save}>
      <span>The AI created this category. You can rename it or merge it.</span>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={40} list="category-names" aria-label="Category name" />
      <datalist id="category-names">
        {categories.filter((c) => c.name !== name).map((c) => <option key={c.name} value={c.name} />)}
      </datalist>
      <button type="submit" disabled={!text.trim() || text.trim() === name}>{target ? "Merge" : "Rename"}</button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}
