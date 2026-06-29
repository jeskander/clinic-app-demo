# Clinic App — Public demo

Interactive portfolio demo of an orthopaedic clinic workflow: prepare a case from typed context, record consultation notes (including ambient dictation), and generate a clinic letter with AI.

- **Synthetic patients only** — sample data is not real
- **In-memory sessions** — nothing is stored on a server; refresh or reset clears your work
- **Not for clinical use**

## Setup

```bash
cp .env.example .env.local
# Add ANTHROPIC_API_KEY and OPENAI_API_KEY

npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy

Set on your host (Vercel, Railway, etc.):

| Variable | Value |
|----------|--------|
| `DEMO_MODE` | `true` |
| `NEXT_PUBLIC_DEMO_MODE` | `true` |
| `ANTHROPIC_API_KEY` | your key |
| `OPENAI_API_KEY` | your key |

## Regenerate from private app

This tree is produced by the private repo script:

```bash
npm run prepare-public-demo
```
