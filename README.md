# Tailora – AI resume tailoring with real LaTeX PDF output
Paste or upload your resume and a job description. Tailora rewrites the resume for that job, keeps your
LaTeX template's design, and compiles a real LaTeX PDF you can edit live.

<img width="1731" height="800" alt="image" src="https://github.com/user-attachments/assets/24503f29-ce23-49b7-9e74-7191e1b54c6a" />

## Requirements
- **Node.js 18 or newer** (https://nodejs.org). Nothing else to install: there are no npm dependencies.
- **An AI provider**: Ollama running locally (free), or an API key for OpenAI, Anthropic, Gemini, or any OpenAI-compatible service (OpenRouter, Groq, LM Studio, vLLM).
- **For PDF output** (any one of these):
  - LaTeX on your computer: MiKTeX or TeX Live. Windows: `winget install MiKTeX.MiKTeX`, then restart the app.
  - Or an internet connection: the app falls back to an online TeX Live (texlive.net).
- Internet is also needed for resume uploads (PDF, DOCX and ZIP readers load from cdnjs).

## Quick start
```
cd resume-tailor
npm run dev
```
Open http://localhost:5173 (use `PORT=3000 npm run dev` to change the port; on Windows `set PORT=3000 && npm run dev`).

For Ollama: install it from https://ollama.com, run `ollama pull llama3.1` (or any model), keep `ollama serve` running.

## How to use
1. **Settings > AI provider**: choose a provider and model, add an API key if needed, then press **Test connection**.
2. **Your resume**: upload your LaTeX `.zip` / `.tex` (best: its design is used for the output), or a PDF, DOCX, TXT, MD, or paste text. **Preview** shows how it was read, and the original file.
3. **Job description**: paste the job posting.
4. **Tailor my resume**. Every run starts again from your original resume.
5. **Output**:
   - **Preview**: live template-style preview while the AI works.
   - **LaTeX PDF**: the PDF compiled from your template, fitted to one page automatically.
   - **LaTeX editor**: edit the LaTeX; the PDF recompiles automatically (turn Live off to compile manually; Reset restores the generated version). Compile errors are shown with line numbers and the last good PDF stays visible.
   - **Download PDF**, **Download .tex**, **Copy LaTeX**, **Open in Overleaf**.

## What tailoring does
- Rewrites your bullets one at a time. A rewrite is rejected if it adds a tool, name or number that is not in your resume or profile, or if it is longer than the original. Rejected bullets stay as you wrote them.
- Rewrites the Technical Skills section for the job and ranks skills, projects and certifications by relevance.
- **Settings > Personal configuration** (a LinkedIn-style form): list your real skills, certifications, projects, experience and links. Only what the job asks for AND you list is added. Nothing else is ever invented.
- The keyword cards show the match before and after, and which job keywords are still missing.

## Files
| File | Purpose |
| --- | --- |
| `server.js` | Local server: serves the app, talks to the AI providers, tests connections, compiles LaTeX |
| `index.html`, `style.css`, `app.js` | The app |
| `latex.js` | Resume parsing, the LaTeX template (from your uploaded `main.tex`), tailoring logic |
| `favicon.svg` | App icon |
| `package.json` | `npm run dev` |

## Troubleshooting
- **"Cannot connect to 127.0.0.1:11434"**: start Ollama (`ollama serve`) and press Test connection.
- **"Kept N bullets as written"**: the model's rewrites were rejected (see the reason in Activity). Small models (1B to 3B) rewrite poorly; use a 7B+ model.
- **PDF tab says it could not compile**: install MiKTeX or TeX Live, or check your internet connection, or use Open in Overleaf.
- **Resume runs to 2 pages**: the content is longer than the template allows even with tighter spacing. Remove some bullets in the LaTeX editor.
- **Uploads fail**: the PDF/DOCX/ZIP readers need internet access to cdnjs.cloudflare.com.

## Privacy
Everything runs on your computer. Your resume goes only to the AI provider you choose (nothing leaves your machine with Ollama) and, if LaTeX is not installed locally, to texlive.net for compiling. Settings and API keys are stored in this browser's local storage.
