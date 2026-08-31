# Kids AI Buddy V21 — Deployment Ready

First visit: Sign Up / Sign In. After sign-in, the browser keeps the session until the user explicitly logs out, so closing and reopening the app does not ask for login again. Logout clears the session. There is no automatic time-based session expiry.

Removed: video generation, image/reference generation, and media API endpoints. Drawing Studio remains as a local drawing canvas. Use the AI chat's Drawing Idea action for guided instructions.

AI fallback: Gemini 3.5 Flash-Lite -> Groq Compound Mini -> optional local Ollama. Google currently lists Gemini 3.5 Flash-Lite as a stable high-throughput model and documents free-tier access with model-specific limits.

## Local
`cd backend` -> create/activate venv -> `pip install -r requirements.txt` -> copy `.env.example` to `.env` -> add at least one provider key -> `uvicorn main:app --reload --port 8000`. Then `cd frontend`, `npm install`, `npm run dev`, and open http://localhost:5173.

## Production
The Dockerfile builds the Vite frontend and serves it from FastAPI on one origin. Set API keys as deployment secrets. SQLite is appropriate for a single instance/development; use a managed persistent database for multi-instance production. For a real child-facing launch, add parental consent, HTTPS, backups, monitoring, privacy policy, and appropriate child-safety/legal compliance.


## V21 Study Edition
For ages 14–18, Study Mode supports school and Intermediate-style learning across Mathematics, Physics, Chemistry, Biology, English, Social Studies, Computer Science and GK. Academic prompts emphasize step-by-step solutions, formulas, units, reasoning, hints and practice.
