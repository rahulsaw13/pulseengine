import { Activity, Download, Play, Settings, Square, Trash2, Zap } from 'lucide-react';
import { useMeetingStore } from '../store/useMeetingStore';
import { PROVIDER_PRESETS } from '../engine/providers';

export function TopBar() {
  const settings = useMeetingStore((s) => s.settings);
  const metrics = useMeetingStore((s) => s.metrics);
  const blocks = useMeetingStore((s) => s.blocks);
  const setSettingsOpen = useMeetingStore((s) => s.setSettingsOpen);
  const runDemo = useMeetingStore((s) => s.runDemo);
  const abortStream = useMeetingStore((s) => s.abortStream);
  const clearWorkspace = useMeetingStore((s) => s.clearWorkspace);

  const isBusy = metrics.status === 'streaming' || metrics.status === 'connecting';
  const preset = PROVIDER_PRESETS[settings.provider];

  const handleExport = () => {
    const list = Object.values(blocks);
    if (list.length === 0) return;
    const md = list
      .map((b) => {
        if (b.type === 'notes') return `# ${b.title}\n\n${b.content}`;
        const lang = b.type === 'chart' ? 'json' : b.type === 'diagram' ? 'mermaid' : 'html';
        return `# ${b.title} (${b.type})\n\n\`\`\`${lang}\n${b.content}\n\`\`\``;
      })
      .join('\n\n---\n\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulseengine-meeting-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <header className="h-14 px-4 border-b border-slate-800 bg-slate-950/90 backdrop-blur flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-sky-500/20">
          <Zap className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-slate-100 leading-tight truncate">
            PulseEngine
          </h1>
          <p className="text-[11px] text-slate-400 leading-tight truncate">
            Live Meeting Inference Workspace
          </p>
        </div>
      </div>

      {/* Live Latency Meter */}
      <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-[11px]">
        <span className="flex items-center gap-1.5 text-slate-300">
          <Activity
            className={`w-3.5 h-3.5 ${
              isBusy ? 'text-sky-400 animate-pulse' : metrics.status === 'error' ? 'text-rose-400' : 'text-emerald-400'
            }`}
          />
          <span className="capitalize">{metrics.status}</span>
        </span>
        <span className="text-slate-600">|</span>
        <span className="text-slate-400">
          TTFT:{' '}
          <strong className="text-slate-200 font-medium">
            {metrics.ttftMs !== null ? `${metrics.ttftMs}ms` : '—'}
          </strong>
        </span>
        <span className="text-slate-400">
          Speed:{' '}
          <strong className="text-sky-300 font-medium">
            {metrics.tokensPerSec > 0 ? `${metrics.tokensPerSec} tok/s` : '—'}
          </strong>
        </span>
        {metrics.tier && (
          <>
            <span className="text-slate-600">|</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                metrics.tier === 'fast'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-indigo-500/15 text-indigo-300'
              }`}
              title={`${metrics.modelUsed ?? ''} — ${metrics.routeReason ?? ''}`}
            >
              {metrics.tier}
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        {isBusy ? (
          <button
            onClick={abortStream}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25 text-xs font-medium transition"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            Stop
          </button>
        ) : (
          <button
            onClick={runDemo}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 text-xs font-medium transition"
          >
            <Play className="w-3.5 h-3.5" />
            Run Demo
          </button>
        )}

        <button
          onClick={handleExport}
          disabled={Object.keys(blocks).length === 0}
          className="p-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition"
          title="Export meeting as Markdown"
        >
          <Download className="w-4 h-4" />
        </button>

        <button
          onClick={clearWorkspace}
          className="p-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-rose-300 transition"
          title="Clear workspace"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition ${
            settings.apiKey || settings.provider === 'custom'
              ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              : 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {settings.apiKey || settings.provider === 'custom' ? preset.name : 'Connect API'}
          </span>
        </button>
      </div>
    </header>
  );
}
