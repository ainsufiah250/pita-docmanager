# PED Document Manager - Langkah 1 (backend + React)

Keperluan: VS Code, Docker Desktop (running), Java 17+, Node.js 20+.

## A. Backend (Terminal 1)
1. Buka folder `backend` dalam VS Code (File > Open Folder).
2. Terminal: `docker compose up -d`   (database PostgreSQL hidup)
3. Buka `DocManagerApplication.java` > klik **Run** di atas `main`.
4. Test: buka http://localhost:8080/api/documents  -> nampak `[]`.

## B. Frontend (Terminal 2)
1. Buka folder `frontend` dalam VS Code window baru.
2. `npm install`
3. `npm run dev`
4. Buka http://localhost:5173 , upload satu PDF/PNG/JPG.

Tanpa GEMINI_API_KEY, AI jalan mod MOCK (teka dari nama fail). Itu OK untuk demo awal.

Panduan penuh (cara guna, CRUD, AI agent, demo untuk penyelia): lihat `GUIDE.md`.
