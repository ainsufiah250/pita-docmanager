# My project guide

## 1. How to run it

**One command** (in a VS Code terminal):

```powershell
cd C:\Users\user\Downloads\pita-docmanager; .\start.cmd
```

It starts Docker, the database, the backend and the frontend, then opens the website. You can also double-click `start.cmd`.
Keep the two minimized black windows open while you use it. To stop everything, run `.\stop.cmd`. Your documents stay saved.

### The same thing by hand

Open **Docker Desktop** first and wait until it says it is running. Then use two terminals in VS Code (Terminal > New Terminal).

**Terminal 1: database and backend**

```powershell
cd C:\Users\user\Downloads\pita-docmanager\backend
docker compose up -d
mvn spring-boot:run
```

Wait for the line `Started DocManagerApplication`. Keep this terminal open.

**Terminal 2: frontend**

```powershell
cd C:\Users\user\Downloads\pita-docmanager\frontend
npm run dev
```

Open http://localhost:5173 in Chrome. Press `Ctrl + C` in a terminal to stop it.

### Turn on the real AI

Without a key, the system only guesses from the file name (MOCK / DEMO mode).

1. Go to https://aistudio.google.com, sign in and create an API key.
2. In the `backend` folder, copy `.env.example` and name the copy `.env`.
3. Paste the key after `GEMINI_API_KEY=` and save.
4. Stop the backend (`Ctrl + C`) and start it again.

Never share the key, put it in the code or show it on screen.

**Privacy:** on the free Gemini plan, Google may use what you send to improve its products. Use only the fictional
files in `sample-documents` until the CDO's Office agrees that real documents can be sent.

## 2. What each part does

Think of a restaurant:

| Part | Like | Its job | Folder |
|---|---|---|---|
| React + TypeScript (frontend) | Menu and waiter | Shows the pages; sends what the user clicks to the backend | `frontend/src` |
| Spring Boot, Java (backend) | Kitchen | Does the work: rules, saving, calling the AI, reports | `backend/src` |
| PostgreSQL (database) | Store room | Keeps the records, even after the computer is turned off | runs in Docker |
| Gemini (AI) | Expert the kitchen phones | Reads PDFs and images; chooses the agent's steps | Google's server |
| Docker | Box for the store room | Runs PostgreSQL without installing it on Windows | `docker-compose.yml` |

The original PDF or image is saved in a year and category folder, such as `backend/uploads/2026/Proposal`. The database keeps only its details.

**What happens when you upload a file**

1. `App.tsx` gets the file and calls `uploadDocument()` in `api.ts`.
2. `api.ts` sends `POST /api/documents` to the backend.
3. `DocumentController.java` receives it and checks that it is a PDF, PNG or JPG.
4. `DocumentService.java` checks if the same file is already stored. If yes, the website shows the existing record, and you choose **Cancel** or **Upload anyway**. If no, it saves the file and asks `AiService.java` to read it.
5. Gemini returns the project name, year, proof, reason, category, tags, summary, main points and confidence.
   If the AI is sure, the system creates the folder and puts the file in it (see section 4).
6. `ProjectDocumentRepository.java` saves the record in PostgreSQL, with the name of the person who uploaded it. If this fails, the file is removed again.
7. The result goes back to React, which shows it in the table.

## 3. CRUD: where it is

CRUD means the four basic things you can do with data.

| | Meaning | On the website | API | Java method (`DocumentService`) | SQL |
|---|---|---|---|---|---|
| **C** | Create | Upload a file | `POST /api/documents` | `upload()` | INSERT |
| **R** | Read | Document list, search, click a name to open | `GET /api/documents` | `list()` | SELECT |
| **U** | Update | Review, or ⋯ > Edit details, then Confirm | `PUT /api/documents/{id}/confirm` | `confirm()` | UPDATE |
| **D** | Delete | ⋯ > Delete | `DELETE /api/documents/{id}` | `delete()` | DELETE |

You do not see SQL in the code because JPA/Hibernate writes it: `repo.save(...)` becomes INSERT or UPDATE.

## 4. The AI features

| AI feature | How it works | Where |
|---|---|---|
| 1. Reads the file | The PDF or image is sent to Gemini, which returns the project name and the year written inside | `AiService.java` |
| 2. Shows proof | The AI must copy the words that show the year, with the page number, and give a reason | `AiService.java`, `AiDecision.tsx` |
| 3. Reads again | If the AI is not sure, it reads the file a second time by itself | `AiService.analyse()` |
| 4. Checks related files | If a file has no year, the system uses the year of another file from the same project | `DocumentService.relatedTo()` |
| 5. Categories and tags | The AI uses an existing category first. If none fits, it creates a new one, marked "AI". Staff can rename or merge it | `AiService.java`, `CategoryEditor.tsx` |
| 6. Main points | The AI writes a summary and 3 to 6 main points when it reads a file. Select a document to see them beside the file | `AiService.java`, `DocumentPage.tsx` |
| 7. Uses staff corrections | See below | `DocumentService.java` |
| 8. Questions about one document | On the document page, the AI answers only from that file | `AgentService.askDocument()`, `DocumentPage.tsx` |
| 9. Review queue | Only for files with no year, or confidence below 80% | `ReviewQueue.tsx` |

### Year and category folders

Example: `2026/Proposal`. The AI decides by itself and does not ask.

| What the AI finds | What the system does |
|---|---|
| One clear year | Files it in that year |
| A session, such as 2025/2026 | Uses the first year, 2025, unless staff corrected a session before |
| No year, but a related file has one | Uses the related file's year |
| No year at all, or not sure | Sends it to the review queue |

If staff change the year or category, the file moves to the right folder. Empty folders are removed.

### How it uses staff corrections

- If staff change a session from the first year to the second (2025/2026 → 2026), later sessions use the second year too.
  This rule is normal code, so it always works. One correction is enough to change it, and the newest correction wins.
- Recent corrections are also sent to Gemini as examples. It usually follows them, but this is not guaranteed.
- Do **not** say "I trained the AI". Say "the system uses staff corrections as examples and rules".

### Two AI models

The main model is `gemini-3.8-flash`. If it is busy or too slow, the system uses `gemini-3.5-flash-lite` for 5 minutes.
If both fail, the file name is used for a guess, and the file always goes to review. Later, use ⋯ > Read again with AI.

### What is an AI agent?

- **Normal AI call:** one question, one answer. Feature 1 works like this.
- **AI agent:** gets a goal and a set of **tools**, and decides by itself which tools to use and in what order.

This project has two agents. **Ask AI** waits for a question. The **Records Agent** works by itself (see below).

The **Ask AI** page (`AgentService.java`) has three tools:

| Tool | What it does |
|---|---|
| `search_documents` | Searches the records in PostgreSQL |
| `get_summary` | Gets the totals |
| `read_document` | Opens one original file and answers a question about it |

Example: "What is the budget of the mobile app project?"

1. The agent chooses `search_documents` and finds the document.
2. It chooses `read_document` to open that file.
3. It writes the answer.

Click **How I got this** under an answer to see these steps. The agent can only read. It cannot edit or delete, so an AI mistake can never damage the records.

### The Records Agent (works without a user)

It starts by itself every night at 02:00 and one to four minutes after new uploads. The CDO Office Manager can also select **Run now**.
The computer and the backend must be on. The code is in `RecordsAgentService.java` and the page in `RecordsAgent.tsx`.

| Step | Who | What happens |
|---|---|---|
| 1. Check | Java rules | Finds five problems: missing final report, different years in one project, same file twice, categories with the same meaning, files that wait too long for review |
| 2. Look into | AI | Chooses its own tools (list projects, search, read a file), adds notes, and finds what rules cannot see, such as "Minit Mesyuarat" = "Meeting Minutes" |
| 3. Act | Java | Does safe work alone: one spelling for a project name (can be undone), reads unclear files again |
| 4. Recommend | Java | Saves everything else as a recommendation with proof. A person approves or rejects it |
| 5. Report | Java | Writes the activity log and a short briefing |

**It never deletes, merges or changes a year without approval.** The AI cannot hide a problem that the rules found.
If staff reject a recommendation, the agent does not repeat it while the records stay the same.

The time and the number of review days are in `application.properties` (`agent.schedule`, `agent.review-days`). Restart the backend after a change.

## 5. Login and CDO Office Manager

The first time, the website shows **Create the first CDO Office Manager account**. After that it always shows the login page.

| | Staff | CDO Office Manager |
|---|---|---|
| Documents, review, timeline, dashboard, reports, Ask AI | Yes | Yes |
| Rename or merge a category created by the AI | Yes | Yes |
| Add, rename, merge and delete all categories | No | Yes |
| Add users, change roles, deactivate accounts, reset passwords | No | Yes |

**How a new user starts:** CDO Office Manager adds them and gets a temporary password, shown only once.
The user logs in with it and must choose a new password before they can see anything.

**How it is protected**

- The backend checks the role on **every** request (`SecurityConfig.java`). Hiding the Administration page is only for looks.
- Passwords are saved as a BCrypt hash, so nobody can read them, not even in the database.
- After 5 wrong tries, the account waits 1 minute. After 1 hour without activity, the person is logged out.
- If an account is deactivated, it stops working immediately (`SessionFilter.java`).
- CDO Office Manager cannot change their own role or status, so there is always at least one CDO Office Manager account. In the code and the database, this role is called `ADMIN`.

**If you forget the only CDO Office Manager password:** delete all accounts with this command, then refresh the website and create the first account again. Your documents are not deleted.

```powershell
docker exec pita-docmanager-db psql -U postgres -d docmanager -c "truncate app_users"
```

This prototype uses `http` on your own computer. A real server needs `https`.

## 6. Use cases and progress

| Use case | Status | Page |
|---|---|---|
| UC-01 Upload and categorise document | Working, needs an API key | Documents |
| UC-02 Identify and verify actual project year | Working, needs an API key | Documents, Review queue |
| UC-03 Summarise document | Working, needs an API key | Document page (select a document) |
| UC-04 Ask questions about documents | Working, needs an API key | Document page, Ask AI |
| UC-05 View dashboard and timeline, and generate reports | Working | Dashboard, Timeline, Documents |
| UC-06 Search and maintain documents | Working | Documents |
| UC-07 Manage users and categories | Working | Administration |
| UC-08 Monitor and organise records automatically | Working; the AI part needs an API key | Works by itself; see Records Agent |
| UC-09 Review agent recommendations | Working | Records Agent |

Logging in is not a major use case. It is a precondition of all of them.

**In the SPMP but not built yet**

- A separate confidence score for each field (now there is one score per document)
- Tailwind CSS (the pages use normal CSS)
- Google Drive import (the SPMP says this is optional)

**In the SRS and SDD but not built yet**

- The 12-table database of the SDD. The prototype still uses 6 tables. `docs/database.sql` is the design; do not run it on your real database.
- HTTPS, daily backup, and one Docker command for all parts

**To check with the supervisor**

- UC-01 to UC-04 were approved, but the later review asked for an agent that works alone. Show UC-08 and UC-09, and ask if they are enough.
- The interview was with PED. Ask if the CDO's Office has the same needs (SRS assumption A-05).
- The SPMP says "predefined categories". Now the AI can also create new ones.
- The SPMP says "administrator". The SRS, the SDD and the website say "CDO Office Manager". It is the same person.

## 7. Demo for the supervisor (about 8 minutes)

Before the meeting: run the system, delete the old assignment files on the Documents page, and test one upload.

1. **Problem:** "The CDO's Office cannot tell the real project year from the file name or the Google Drive date."
2. **Upload and year:** choose `scan002.pdf`, `scan003.pdf`, `scan004.pdf` and `Proposal_Smart_Campus_2018.pdf` together. The names of the scans say nothing.
   Show "What the AI did": the year, proof, reason and folder.
3. **New category:** `scan004.pdf` is minutes of a meeting, so the AI should create a category for it.
4. **Related file:** upload `scan006.pdf`. It has no year. The AI gets 2018 from the Smart Campus proposal. (Upload the proposal first.)
5. **Correction:** change `scan003.pdf` from 2025 to 2026. Then upload `scan007.pdf` (2023/2024). It becomes 2024.
6. **Main points:** select a document. Show the main points beside the file, then ask "What is the budget?" under it.
7. **Ask AI:** ask "Where will the smart campus sensors be installed?" and open **How I got this**.
8. **Dashboard, Timeline and report:** show the AI automation rate, then download the Excel or PDF report.
9. **Delete:** open ⋯ on one sample and choose Delete.
10. **Login:** show the Administration page, then log in as a staff user to show that this page is gone.
11. **Records Agent:** upload all files in `sample-documents/agent-demo` together. The system warns that `05_final_copy (1).pdf` is the same as another file: select **Upload anyway** so the agent has a copy to find. Then touch nothing. After one to four minutes the number beside **Records Agent** goes up.
    Show the briefing, the proof of a recommendation, approve the extra copy, reject one, then show the activity log.
    Say: "I did not ask it anything. It started by itself, and it asks before every important change."
12. **Next:** testing the AI's accuracy.

### Questions you may get

- **Why not trust the AI fully?** It can be wrong. Low-confidence results go to a person before they are confirmed.
- **Why PostgreSQL?** The data has a fixed structure (name, year, category), which suits a relational database.
- **Why separate frontend and backend?** Each can change without breaking the other, and the API key stays hidden on the backend.
- **What if the AI is offline?** The upload still works. The system guesses from the file name and always sends it to review.

## 8. If something goes wrong

| Message | Fix |
|---|---|
| Cannot reach the backend | Terminal 1 is not running. Run `mvn spring-boot:run` |
| `Connection to localhost:5433 refused` | Open Docker Desktop, then run `docker compose up -d` |
| `Port 8080 was already in use` | The backend is already running in another terminal. Stop that one |
| It still says MOCK or DEMO | Check that the file is named `.env` (not `.env.txt`), is inside `backend`, and restart the backend |
| `AI call failed: HTTP 503` or timed out | Google is busy. Wait, then use ⋯ > Read again with AI |
| Docker says "Reset to factory defaults" | **Do not click it.** It can delete the database. Choose Quit, restart the computer and try again |
| `AI call failed: HTTP 429` | The free limit is used up. Wait, then try again |
