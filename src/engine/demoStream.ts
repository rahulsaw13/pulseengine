import type { StreamCallbacks, StreamMetrics } from './llmClient';

const DEMO_PAYLOAD = `<<<BLOCK type="notes" id="meeting-notes" title="Q4 Product Sync Notes" mode="replace">>>
## Q4 Product Sync — Live Notes
- **Goal:** Launch self-serve team workspaces before end of quarter.
- **Decision:** Prioritize low-latency streaming engine (target TTFT under 250ms).
- **Decision:** Ship Groq + Gemini Flash presets as default fast paths.

### Action Items
- [ ] **Riya:** Finalize pricing tier metrics and share chart data — *Thu*
- [ ] **Arjun:** Ship Mermaid diagram error fallback & zoom toolbar — *Fri*
- [ ] **Dev:** Benchmark Web Speech vs Whisper latency on noisy mic audio — *Mon*

### Open Questions
- Should Team Pro include automatic 15-second rolling notes by default?
<<<END>>>

<<<BLOCK type="chart" id="revenue-forecast" title="Q4 Revenue vs Target ($k)" mode="replace">>>
{
  "kind": "bar",
  "xKey": "month",
  "unit": "$k",
  "series": [
    { "key": "actual", "name": "Actual" },
    { "key": "target", "name": "Target" }
  ],
  "data": [
    { "month": "Sep", "actual": 82, "target": 75 },
    { "month": "Oct", "actual": 108, "target": 95 },
    { "month": "Nov", "actual": 134, "target": 120 },
    { "month": "Dec", "actual": 168, "target": 150 }
  ]
}
<<<END>>>

<<<BLOCK type="diagram" id="streaming-arch" title="Live Streaming Pipeline" mode="replace">>>
flowchart LR
  Mic["Mic / Prompt Input"] --> Buffer["Rolling Context Buffer"]
  Buffer --> LLM["Fast LLM API (SSE)"]
  LLM --> Parser["Incremental Block Parser"]
  Parser --> Notes["Live Notes"]
  Parser --> Charts["Recharts Graph"]
  Parser --> Diagram["Mermaid Diagram"]
  Parser --> Design["Sandboxed UI Design"]
<<<END>>>

<<<BLOCK type="design" id="pricing-card" title="Pro Workspace Card Wireframe" mode="replace">>>
<div style="font-family: Inter, system-ui, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px; border-radius: 16px; border: 1px solid #334155; max-width: 380px; margin: 0 auto; box-shadow: 0 20px 40px rgba(0,0,0,0.35);">
  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
    <span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; color:#38bdf8;">Most Popular</span>
    <span style="font-size:11px; padding:3px 10px; border-radius:999px; background:rgba(16,185,129,0.18); color:#34d399;">Save 20%</span>
  </div>
  <h3 style="margin:0; font-size:22px; font-weight:700;">PulseEngine Pro</h3>
  <p style="margin:6px 0 18px; font-size:13px; color:#94a3b8;">Real-time meeting notes, live charts, diagrams & UI drafts.</p>
  <div style="display:flex; align-items:baseline; gap:4px; margin-bottom:18px;">
    <span style="font-size:38px; font-weight:800;">$29</span>
    <span style="font-size:13px; color:#94a3b8;">/ seat / month</span>
  </div>
  <ul style="list-style:none; padding:0; margin:0 0 20px; font-size:13px; color:#cbd5e1; display:grid; gap:10px;">
    <li>✓ BYO API keys (Groq, Gemini, OpenAI)</li>
    <li>✓ Unlimited live charts & Mermaid diagrams</li>
    <li>✓ Live sandboxed UI wireframe previews</li>
    <li>✓ One-click Markdown & JSON export</li>
  </ul>
  <button style="width:100%; padding:11px 16px; border:none; border-radius:10px; background:linear-gradient(135deg,#0ea5e9,#6366f1); color:white; font-weight:600; font-size:14px; cursor:pointer;">Start Free Trial →</button>
</div>
<<<END>>>`;

export function runDemoStream(signal: AbortSignal, callbacks: StreamCallbacks): void {
  const start = performance.now();
  let index = 0;
  let ttftMs: number | null = null;
  let fullText = '';
  const chunkSize = 18;

  const timer = window.setInterval(() => {
    if (signal.aborted) {
      window.clearInterval(timer);
      const elapsedMs = Math.max(1, Math.round(performance.now() - start));
      callbacks.onComplete(fullText, {
        ttftMs,
        elapsedMs,
        tokens: Math.round(fullText.length / 4),
        tokensPerSec: 280,
        status: 'aborted',
      });
      return;
    }

    const delta = DEMO_PAYLOAD.slice(index, index + chunkSize);
    index += chunkSize;
    fullText += delta;
    if (ttftMs === null) {
      ttftMs = Math.round(performance.now() - start);
    }

    const elapsedMs = Math.max(1, Math.round(performance.now() - start));
    const tokens = Math.max(1, Math.round(fullText.length / 4));
    const metrics: StreamMetrics = {
      ttftMs,
      elapsedMs,
      tokens,
      tokensPerSec: Math.round(tokens / Math.max(0.05, (elapsedMs - ttftMs) / 1000)),
      status: 'streaming',
    };

    callbacks.onChunk(fullText, delta, metrics);

    if (index >= DEMO_PAYLOAD.length) {
      window.clearInterval(timer);
      callbacks.onComplete(fullText, { ...metrics, status: 'done' });
    }
  }, 16);
}
