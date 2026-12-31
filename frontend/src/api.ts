import axios from "axios";

export interface ProjectDocument {
  id: number;
  originalFileName: string;
  projectName: string | null;
  projectYear: number | null;
  category: string | null;
  tags: string | null;
  confidence: number | null;
  status: "AUTO_ACCEPTED" | "NEEDS_REVIEW" | "CONFIRMED";
  aiSource: string | null;
  folder: string | null; // "2026/Proposal", or null when it is not in a folder yet
  yearProof: string | null; // the words in the document that show the year
  yearPage: number | null;
  yearReason: string | null;
  summary: string | null;
  mainPoints: string | null; // one point per line, null = not written yet
  aiYear: number | null; // what the AI decided before any staff correction
  aiCategory: string | null;
  uploadedBy: string | null; // null for files from before this was recorded
  uploadedAt: string | null;
  editedBy: string | null; // the last person who confirmed or changed the details
  editedAt: string | null;
}

const API_BASE = "http://localhost:8080/api";
const http = axios.create({ baseURL: API_BASE, withCredentials: true }); // sends the login cookie

/** Browser event: the backend says that nobody is logged in (any more). */
export const SIGNED_OUT = "signed-out";
http.interceptors.response.use(undefined, (error) => {
  if (axios.isAxiosError(error) && error.response?.status === 401) window.dispatchEvent(new Event(SIGNED_OUT));
  return Promise.reject(error);
});

/** The message of the backend, or a general one. */
export function errorText(e: unknown): string {
  if (!axios.isAxiosError(e)) return "Something went wrong. Please try again.";
  if (!e.response) return "Cannot reach the backend. Is Spring Boot running on port 8080?";
  if (e.response.status === 403) return "Only the CDO Office Manager can do this.";
  return e.response.data?.error ?? "Something went wrong. Please try again.";
}

// ---------- Login ----------

export type Role = "STAFF" | "ADMIN";
export const ROLE_LABEL = { STAFF: "Staff", ADMIN: "CDO Office Manager" };

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export async function getAuthStatus(): Promise<{ setupNeeded: boolean; user: User | null }> {
  return (await http.get("/auth/status")).data;
}

export async function setupAdmin(name: string, email: string, password: string): Promise<User> {
  return (await http.post<User>("/auth/setup", { name, email, password })).data;
}

export async function login(email: string, password: string): Promise<User> {
  return (await http.post<User>("/auth/login", { email, password })).data;
}

export async function logout(): Promise<void> {
  await http.post("/auth/logout");
}

export async function changePassword(current: string, next: string): Promise<User> {
  return (await http.post<User>("/auth/password", { current, next })).data;
}

// ---------- CDO Office Manager (role ADMIN) ----------

export interface NewPassword {
  user: User;
  temporaryPassword: string;
}

export async function listUsers(): Promise<User[]> {
  return (await http.get<User[]>("/admin/users")).data;
}

export async function addUser(name: string, email: string, role: Role): Promise<NewPassword> {
  return (await http.post<NewPassword>("/admin/users", { name, email, role })).data;
}

export async function changeUser(id: number, change: { role?: Role; active?: boolean }): Promise<void> {
  await http.put(`/admin/users/${id}`, change);
}

export async function resetPassword(id: number): Promise<NewPassword> {
  return (await http.post<NewPassword>(`/admin/users/${id}/reset-password`)).data;
}

/** Adds a main category, or keeps one that the AI created as a main category. */
export async function addCategory(name: string): Promise<void> {
  await http.post("/admin/categories", { name });
}

export async function renameAnyCategory(from: string, to: string): Promise<void> {
  await http.put("/admin/categories", { from, to });
}

export async function deleteCategory(name: string): Promise<void> {
  await http.delete("/admin/categories", { params: { name } });
}

// ---------- Documents ----------

/** URL of the original file. download=true makes the browser save it instead of showing it. */
export function fileUrl(id: number, download = false): string {
  return `${API_BASE}/documents/${id}/file${download ? "?download=true" : ""}`;
}

/** allowCopy: store the file although the same file is already in the system. */
export async function uploadDocument(file: File, allowCopy = false): Promise<ProjectDocument> {
  const form = new FormData();
  form.append("file", file);
  const res = await http.post<ProjectDocument>("/documents", form, { params: { allowCopy } });
  return res.data;
}

/** After a refused upload: the record that already has the same file, if that was the reason. */
export function existingDocument(e: unknown): ProjectDocument | undefined {
  return axios.isAxiosError(e) && e.response?.status === 409 ? e.response.data?.existing : undefined;
}

/** For example "Uploaded by Aminah, 31 Dec 2026, 21:40". The name is left out when it was not recorded. */
export function activityText(action: string, by: string | null, at: string | null): string {
  const when = at && new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return [by ? `${action} by ${by}` : action, when].filter(Boolean).join(", ");
}

export const STATUSES = ["AUTO_ACCEPTED", "NEEDS_REVIEW", "CONFIRMED"] as const;

/** The words shown on the website for each status. */
export const STATUS_LABEL = { AUTO_ACCEPTED: "Auto accepted", NEEDS_REVIEW: "Needs review", CONFIRMED: "Confirmed" };

export interface ListFilters {
  sort: "oldest" | "newest";
  q: string;
  category: string; // "" = all
  status: string; // "" = all
  yearFrom: string; // "" = no limit
  yearTo: string; // "" = no limit
  folder: string; // "" = all, "2026", "2026/Proposal", "none" = not in a folder yet
}

export const NO_FILTERS: ListFilters = { sort: "oldest", q: "", category: "", status: "", yearFrom: "", yearTo: "", folder: "" };

/** Leaves out empty filters so the backend ignores them. */
function toParams(f: ListFilters): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(f)) {
    if (value.trim() !== "") params[key] = value.trim();
  }
  return params;
}

export async function listDocuments(f: ListFilters): Promise<ProjectDocument[]> {
  const res = await http.get<ProjectDocument[]>("/documents", { params: toParams(f) });
  return res.data;
}

/** Download link of a report with the same filters as the list. */
export function reportUrl(format: "excel" | "pdf", f: ListFilters): string {
  return `${API_BASE}/reports/${format}?${new URLSearchParams(toParams(f))}`;
}

export interface AgentReply {
  reply: string;
  steps: { tool: string; input: string; result: string }[];
  documents: ProjectDocument[];
  mode: string; // "GEMINI (...)" or "DEMO (...)"
}

export async function askAgent(
  message: string,
  history: { role: "user" | "assistant"; text: string }[]
): Promise<AgentReply> {
  const res = await http.post<AgentReply>("/agent/chat", { message, history });
  return res.data;
}

const reading = new Map<number, Promise<ProjectDocument>>();

/** One document with its main points. Asking twice at the same time uses the AI only once. */
export function getMainPoints(id: number): Promise<ProjectDocument> {
  let request = reading.get(id);
  if (!request) {
    request = http.post<ProjectDocument>(`/documents/${id}/main-points`).then((r) => r.data).finally(() => reading.delete(id));
    reading.set(id, request);
  }
  return request;
}

/** Asks a question about one document. The AI answers only from that file. */
export async function askDocument(
  id: number,
  message: string,
  history: { role: "user" | "assistant"; text: string }[]
): Promise<string> {
  return (await http.post<{ answer: string }>(`/agent/documents/${id}`, { message, history })).data.answer;
}

export interface Summary {
  total: number;
  needsReview: number;
  confirmed: number;
  autoAccepted: number;
  averageConfidence: number | null; // 0..1, null when there are no documents
  byCategory: { name: string; count: number }[];
  byYear: { year: number; count: number }[];
  withoutYear: number;
  readByAi: number; // files read by the real AI (not MOCK)
  doneByAi: number; // of those, files that needed no staff
}

export async function getSummary(): Promise<Summary> {
  const res = await http.get<Summary>("/documents/summary");
  return res.data;
}

export interface Folder {
  name: string | null; // null = not in a folder yet
  count: number;
}

export async function listFolders(): Promise<Folder[]> {
  const res = await http.get<Folder[]>("/documents/folders");
  return res.data;
}

export interface Category {
  name: string;
  count: number;
  createdByAi: boolean;
}

export async function listCategories(): Promise<Category[]> {
  const res = await http.get<Category[]>("/documents/categories");
  return res.data;
}

/** Renames a category the AI created. If the new name exists, the two are merged. Returns the final name. */
export async function renameCategory(from: string, to: string): Promise<string> {
  const res = await http.put<{ name: string }>("/documents/categories", { from, to });
  return res.data.name;
}

/** The AI reads an existing document again. */
export async function readAgain(id: number): Promise<ProjectDocument> {
  const res = await http.post<ProjectDocument>(`/documents/${id}/read-again`);
  return res.data;
}

export async function deleteDocument(id: number): Promise<void> {
  await http.delete(`/documents/${id}`);
}

export async function confirmDocument(
  id: number,
  data: { projectName: string; projectYear: number | null; category: string; tags: string }
): Promise<ProjectDocument> {
  const res = await http.put<ProjectDocument>(`/documents/${id}/confirm`, data);
  return res.data;
}

// ---------- Records Agent (works by itself) ----------

export interface Recommendation {
  id: number;
  type: "MISSING_REPORT" | "YEAR_CONFLICT" | "DUPLICATE" | "SAME_CATEGORY" | "WAITING_REVIEW";
  title: string;
  reason: string;
  proof: string;
  oldValue: string | null;
  newValue: string | null;
  foundBy: "RULE" | "AI";
  status: "OPEN" | "APPROVED" | "REJECTED" | "CLOSED" | "OUT_OF_DATE";
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionNote: string | null;
}

export interface AgentDocument {
  id: number;
  fileName: string;
  projectYear: number | null;
  category: string | null;
  status: ProjectDocument["status"];
  target: boolean; // an approval changes this document
}

export interface AgentAction {
  id: number;
  runId: number;
  type: "LOOK" | "FIX_NAME" | "READ_AGAIN" | "RECOMMEND" | "SKIP" | "CLOSE" | "PROBLEM";
  details: string;
  doneAt: string;
  undoneAt: string | null;
  undoneBy: string | null;
}

export interface AgentOverview {
  running: boolean;
  lastRun: { startedBy: "SCHEDULE" | "UPLOAD" | "MANUAL"; status: string; aiUsed: boolean; finishedAt: string; briefing: string } | null;
  open: { recommendation: Recommendation; documents: AgentDocument[]; canApprove: boolean }[];
  decided: Recommendation[];
  log: AgentAction[];
}

export async function getAgentOverview(): Promise<AgentOverview> {
  return (await http.get<AgentOverview>("/agent/records")).data;
}

/** How many recommendations wait for a decision. */
export async function countRecommendations(): Promise<number> {
  return (await http.get<{ open: number }>("/agent/records/count")).data.open;
}

export async function runAgent(): Promise<void> {
  await http.post("/agent/records/run");
}

export async function approveRecommendation(id: number): Promise<void> {
  await http.post(`/agent/records/recommendations/${id}/approve`);
}

export async function rejectRecommendation(id: number, reason: string): Promise<void> {
  await http.post(`/agent/records/recommendations/${id}/reject`, { reason });
}

export async function undoAgentAction(id: number): Promise<void> {
  await http.post(`/agent/records/actions/${id}/undo`);
}
