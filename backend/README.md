# AI-Powered Document Management System - Prototype

## What it does
Upload a project file (PDF, PNG, JPG). The AI reads it and extracts the project name,
year, category, tags and a confidence score. The record is saved in PostgreSQL.
The list shows the oldest projects first. Low-confidence results go to "NEEDS_REVIEW"
and the user confirms or corrects them.

## Requirements
- Java 17 or newer
- IntelliJ IDEA (it includes Maven)
- Docker Desktop

## Run it (5 steps)
1. Open a terminal in this folder and start the database:
   `docker compose up -d`
2. (Optional but recommended) Get a Gemini API key from Google AI Studio.
   Copy `.env.example` to `.env` and paste the key after `GEMINI_API_KEY=`.
   Without a key the system runs in MOCK mode (it guesses from the file name; for testing only).
3. In IntelliJ: File > Open > select `pom.xml` > Open as Project.
4. Open `DocManagerApplication.java` and click Run.
5. Open http://localhost:8080 in your browser.

## Test with Postman (API)
- POST   http://localhost:8080/api/documents        (Body: form-data, key `file`, type File)
- GET    http://localhost:8080/api/documents?sort=oldest
- GET    http://localhost:8080/api/documents?sort=oldest&q=2019
- PUT    http://localhost:8080/api/documents/1/confirm   (JSON: projectName, projectYear, category, tags)
- DELETE http://localhost:8080/api/documents/1
- GET    http://localhost:8080/api/reports/excel   (or /pdf; same filters as the list)
- POST   http://localhost:8080/api/agent/chat      (JSON: message)

## Notes
- Never put your API key in the code or on GitHub.
- Check the current model name in Google AI Studio and change `gemini.model` if needed.
