import { useCallback, useEffect, useState } from "react";
import {
  addCategory,
  addUser,
  changeUser,
  deleteCategory,
  errorText,
  listCategories,
  listUsers,
  renameAnyCategory,
  resetPassword,
  ROLE_LABEL,
  type Category,
  type NewPassword,
  type Role,
  type User,
} from "./api";

/** UC-07, only for CDO Office Manager. The backend checks the role again, so hiding this page is not the protection. */
export default function Admin({ me }: { me: User }) {
  return (
    <>
      <Users me={me} />
      <Categories />
    </>
  );
}

/* ---------- User accounts ---------- */

function Users({ me }: { me: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<NewPassword | null>(null);

  const load = useCallback(() => listUsers().then(setUsers).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); }, [load]);

  /** Runs one change, shows its error if there is one, and loads the list again. */
  async function run(action: () => Promise<NewPassword | void>) {
    setError("");
    setCreated(null);
    try {
      const result = await action();
      if (result) setCreated(result);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      load();
    }
  }

  async function onAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (await run(() => addUser(String(f.get("name")), String(f.get("email")), f.get("role") as Role))) form.reset();
  }

  function onReset(u: User) {
    if (window.confirm(`Reset the password of ${u.name}? Their old password stops working now.`)) run(() => resetPassword(u.id));
  }

  function onActive(u: User) {
    if (u.active && !window.confirm(`Deactivate ${u.name}? They will be logged out and cannot log in.`)) return;
    run(() => changeUser(u.id, { active: !u.active }));
  }

  function onRole(u: User, role: Role) {
    if (role === "ADMIN" && !window.confirm(`Make ${u.name} a CDO Office Manager? They can then manage all users and categories.`)) return;
    run(() => changeUser(u.id, { role }));
  }

  return (
    <section className="panel" aria-label="User accounts">
      <h2 className="panel-title">User accounts</h2>
      <form className="toolbar" onSubmit={onAdd}>
        <input name="name" placeholder="Name" aria-label="Name" maxLength={100} required />
        <input name="email" type="email" placeholder="Email" aria-label="Email" maxLength={150} required />
        <select name="role" aria-label="Role" defaultValue="STAFF">
          <option value="STAFF">Staff</option>
          <option value="ADMIN">CDO Office Manager</option>
        </select>
        <button type="submit" className="primary">Add user</button>
      </form>
      {error && <div className="error inside" role="alert">{error}</div>}
      {created && (
        <div className="notice inside" role="status">
          <span>
            Temporary password for <strong>{created.user.email}</strong>: <code className="secret">{created.temporaryPassword}</code>
            <br />
            Give it to them privately. It is shown only once, and they must change it when they log in.
          </span>
          <button type="button" onClick={() => setCreated(null)}>Done</button>
        </div>
      )}
      <div className="table-wrap">
        <table className="admin-table">
          <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last login</th><th aria-label="Actions"></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.name}</strong>{u.id === me.id && " (you)"}<br /><span className="hint">{u.email}</span></td>
                <td>
                  {u.id === me.id ? ROLE_LABEL[u.role] : (
                    <select value={u.role} onChange={(e) => onRole(u, e.target.value as Role)} aria-label={`Role of ${u.name}`}>
                      <option value="STAFF">Staff</option>
                      <option value="ADMIN">CDO Office Manager</option>
                    </select>
                  )}
                </td>
                <td><span className={"badge " + (u.active ? "AUTO_ACCEPTED" : "INACTIVE")}>{u.active ? "Active" : "Not active"}</span></td>
                <td>{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Never"}</td>
                <td>
                  {u.id !== me.id && (
                    <div className="actions">
                      <button type="button" onClick={() => onReset(u)}>Reset password</button>
                      <button type="button" onClick={() => onActive(u)}>{u.active ? "Deactivate" : "Activate"}</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------- Categories ---------- */

function Categories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(""); // the category that is being renamed
  const [text, setText] = useState("");

  const load = useCallback(() => listCategories().then(setCategories).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); }, [load]);

  async function run(action: () => Promise<unknown>) {
    setError("");
    try {
      await action();
      setEditing("");
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      load();
    }
  }

  async function onAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (await run(() => addCategory(String(new FormData(form).get("name"))))) form.reset();
  }

  const target = categories.find((c) => c.name !== editing && c.name.toLowerCase() === text.trim().toLowerCase());

  function onRename(e: React.FormEvent) {
    e.preventDefault();
    if (target && !window.confirm(`Move all documents from "${editing}" to "${target.name}"? This cannot be undone in one step.`)) return;
    run(() => renameAnyCategory(editing, text));
  }

  function onDelete(c: Category) {
    if (window.confirm(`Delete the category "${c.name}"?`)) run(() => deleteCategory(c.name));
  }

  return (
    <section className="panel" aria-label="Categories">
      <h2 className="panel-title">Categories</h2>
      <p className="sub panel-sub">
        The AI uses these categories first and creates a new one only when none fits. To merge two categories, rename one to the name of the other.
      </p>
      <form className="toolbar" onSubmit={onAdd}>
        <input name="name" placeholder="New category" aria-label="New category" maxLength={40} required />
        <button type="submit" className="primary">Add category</button>
      </form>
      {error && <div className="error inside" role="alert">{error}</div>}
      <div className="table-wrap">
        <table className="admin-table">
          <thead><tr><th>Category</th><th>Type</th><th className="num">Documents</th><th aria-label="Actions"></th></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.name}>
                <td>
                  {editing === c.name ? (
                    <form className="rename" onSubmit={onRename}>
                      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={40} aria-label={`New name for ${c.name}`} autoFocus />
                      <button type="submit" className="primary" disabled={!text.trim() || text.trim() === c.name}>{target ? "Merge" : "Save"}</button>
                      <button type="button" onClick={() => setEditing("")}>Cancel</button>
                    </form>
                  ) : <strong>{c.name}</strong>}
                </td>
                <td>{c.createdByAi ? <>Created by <span className="ai-mark">AI</span></> : "Main"}</td>
                <td className="num">{c.count}</td>
                <td>
                  {c.name === "Other" ? <span className="hint">Used when nothing fits</span> : editing !== c.name && (
                    <div className="actions">
                      {c.createdByAi && <button type="button" onClick={() => run(() => addCategory(c.name))}>Keep as main</button>}
                      <button type="button" onClick={() => { setEditing(c.name); setText(c.name); setError(""); }}>Rename or merge</button>
                      {!c.createdByAi && (
                        <button type="button" onClick={() => onDelete(c)} disabled={c.count > 0}
                                title={c.count > 0 ? "It still has documents. Merge it instead." : undefined}>Delete</button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
