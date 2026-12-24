# PulseEngine

**Ultra-fast, open-source live meeting inference workspace.**  
Connect your own LLM API key (Groq, Google Gemini, OpenAI, OpenRouter, or local Ollama/vLLM) and generate **meeting notes, graphs, Mermaid diagrams, and UI wireframe designs live as you go**.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Why PulseEngine?

Most AI meeting tools wait for the whole call to end—or wait several seconds for a complete JSON response—before showing anything. PulseEngine is built for **real-time meetings**:

- **Direct browser → API SSE streaming:** No backend proxy hop, lowest possible latency.
- **Incremental `<<<BLOCK>>>` parser:** Notes, charts, diagrams, and UI designs stream onto independent cards token-by-token.
- **Zero-latency local two-tier routing:** Automatically routes notes & quick charts to your **Fast** model (`llama-3.1-8b-instant` / `gemini-3.5-flash-lite`) and diagrams & UI designs to your **Smart** model (`llama-3.3-70b-versatile` / `gemini-3.5-flash-lite` / `gpt-4.1-mini`).
- **Strict single-task scope:** Ask for notes → get *only* notes. Ask for a chart → get *only* a chart. Faster output and fewer hallucinations.
- **"Pulse, ..." wake-word mode:** Leave **Live Mic** on during meetings—background chatter is silently buffered as context, and commands only fire when you say **"Pulse ..."** (or **"Hey Pulse ..."**).
- **Content-aware live in-place updates:** When requirements change mid-meeting (*"Pulse, add a Fraud Check step before Payment"* or *"change May to 5200"*), PulseEngine edits the exact existing card in place instead of creating duplicates.
- **Auto-repair sanitizers:** Automatically recovers minor JSON and Mermaid syntax mistakes from fast, lightweight models.
- **Privacy-first BYO key:** Your API key stays strictly in your browser's `localStorage`.

## Features

| Artifact | Renderer | Highlights |
|---|---|---|
| **Live Notes** | `react-markdown` + `remark-gfm` | Decisions, action items with checkboxes, open questions, Markdown export |
| **Live Graphs** | `recharts` | Bar, line, area, and pie charts with JSON toggle & auto-repair |
| **Live Diagrams** | `mermaid` | Flowcharts, sequence, state, ER, and class diagrams with syntax auto-repair |
| **Live UI Designs** | Sandboxed `<iframe srcDoc>` | Live HTML/SVG preview with Desktop/Mobile viewport toggle |

Also includes:
- **Live latency meter** showing status, **TTFT** (time to first token), **tok/s**, and active **FAST / SMART** tier.
- **Run Demo** mode to preview all 4 live panels without an API key.
- **Simulate Meeting** mode to replay a realistic 12-cue changing product meeting through your connected API.

## Quick Start

```bash
git clone https://github.com/rahulsaw13/pulseengine.git
cd pulseengine
npm install
npm run dev
```

Open the local URL Vite prints (usually `http://localhost:5173/`):
1. Click **Run Demo** to preview instantly, **or**
2. Click **Connect API**, pick a provider (**Groq**, **Google Gemini**, **OpenAI**, **OpenRouter**, or **Custom / Ollama**), paste your key, and click **Save & Close**.
3. Try typing or speaking (with **Live Mic** enabled):
   - `"Pulse, take structured meeting notes on what we just discussed."`
   - `"Pulse, create a bar chart comparing Jan 1200, Feb 1850, Mar 2400."`
   - `"Pulse, create a flowchart for checkout: Browse -> Cart -> Payment -> Done."`
   - `"Pulse, add a Fraud Check step before Payment."`
   - `"Pulse, design a clean dark-mode login card."`

## Project Structure

```text
src/
├─ components/
│  ├─ TopBar.tsx            # Latency meter (TTFT, tok/s, tier), demo, export, settings
│  ├─ SettingsModal.tsx     # BYO-API provider presets, routing mode, wake word
│  ├─ InputPanel.tsx        # Live mic, wake-word mode, meeting simulator, composer
│  ├─ CanvasPanel.tsx       # Filterable live artifact grid
│  └─ renderers/
│     ├─ NotesView.tsx
│     ├─ ChartView.tsx
│     ├─ DiagramView.tsx
│     └─ DesignView.tsx
├─ engine/
│  ├─ providers.ts          # Groq, Gemini, OpenAI, OpenRouter, Custom presets
│  ├─ prompts.ts            # Static cache-friendly system prompt
│  ├─ blockParser.ts        # Tolerant incremental <<<BLOCK>>> stream parser
│  ├─ router.ts             # Zero-latency tier & task-scope router + wake word parser
│  ├─ repair.ts             # JSON & Mermaid auto-repair sanitizers
│  ├─ llmClient.ts          # Direct SSE streaming client + metrics
│  ├─ demoStream.ts         # Built-in instant demo payload
│  └─ meetingSimulator.ts   # 12-cue live changing meeting simulator
├─ hooks/
│  └─ useSpeechInput.ts     # Web Speech API continuous mic hook
└─ store/
   └─ useMeetingStore.ts    # Zustand store with rAF throttling & in-place context
```

## Build

```bash
npx tsc
npm run build
```

## License

MIT — see [LICENSE](LICENSE).
