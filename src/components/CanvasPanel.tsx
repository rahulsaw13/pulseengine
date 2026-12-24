import {
  BarChart3,
  Copy,
  FileText,
  GitBranch,
  Layout,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useMeetingStore } from '../store/useMeetingStore';
import type { BlockType } from '../engine/blockParser';
import { NotesView } from './renderers/NotesView';
import { ChartView } from './renderers/ChartView';
import { DiagramView } from './renderers/DiagramView';
import { DesignView } from './renderers/DesignView';

const FILTER_TABS: { id: 'all' | BlockType; label: string; icon: typeof FileText }[] = [
  { id: 'all', label: 'All Live', icon: Sparkles },
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'chart', label: 'Graphs', icon: BarChart3 },
  { id: 'diagram', label: 'Diagrams', icon: GitBranch },
  { id: 'design', label: 'Designs', icon: Layout },
];

const TYPE_META: Record<BlockType, { label: string; badge: string }> = {
  notes: { label: 'Notes', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  chart: { label: 'Chart', badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' },
  diagram: { label: 'Diagram', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  design: { label: 'Design', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
};

export function CanvasPanel() {
  const blocks = useMeetingStore((s) => s.blocks);
  const activeFilter = useMeetingStore((s) => s.activeFilter);
  const setActiveFilter = useMeetingStore((s) => s.setActiveFilter);
  const removeBlock = useMeetingStore((s) => s.removeBlock);
  const runDemo = useMeetingStore((s) => s.runDemo);
  const setSettingsOpen = useMeetingStore((s) => s.setSettingsOpen);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allBlocks = Object.values(blocks);
  const visibleBlocks =
    activeFilter === 'all' ? allBlocks : allBlocks.filter((b) => b.type === activeFilter);

  const handleCopy = (id: string, content: string) => {
    void navigator.clipboard.writeText(content);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1200);
  };

  return (
    <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-950">
      {/* Filter Toolbar */}
      <div className="px-4 py-2.5 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
        {FILTER_TABS.map((tab) => {
          const Icon = tab.icon;
          const count =
            tab.id === 'all'
              ? allBlocks.length
              : allBlocks.filter((b) => b.type === tab.id).length;
          const active = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                active
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 border border-transparent hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              {count > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-slate-800 text-slate-300">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Live Workspace Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {visibleBlocks.length === 0 ? (
          <div className="h-full min-h-[320px] flex items-center justify-center">
            <div className="max-w-md text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500/20 to-indigo-500/20 border border-sky-500/30 flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6 text-sky-400" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-slate-100">
                  Live Artifacts Appear Here As You Go
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Connect any fast OpenAI-compatible API (Groq, Gemini Flash, OpenAI, OpenRouter,
                  or Ollama) and watch meeting notes, charts, Mermaid diagrams, and UI designs
                  stream onto your canvas in real time.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition"
                >
                  Connect API Key
                </button>
                <button
                  onClick={runDemo}
                  className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium transition"
                >
                  Preview Live Demo
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            {visibleBlocks.map((block) => {
              const meta = TYPE_META[block.type];
              return (
                <section
                  key={block.id}
                  className={`rounded-2xl border bg-slate-900/70 overflow-hidden shadow-lg transition ${
                    block.streaming
                      ? 'border-sky-500/60 shadow-sky-500/10'
                      : 'border-slate-800'
                  } ${block.type === 'notes' || block.type === 'design' ? '' : ''}`}
                >
                  <div className="px-4 py-2.5 border-b border-slate-800/80 bg-slate-900 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      <h3 className="text-xs font-semibold text-slate-200 truncate">
                        {block.title}
                      </h3>
                      {block.streaming && (
                        <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleCopy(block.id, block.content)}
                        className="p-1.5 rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition"
                        title="Copy content"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {copiedId === block.id && (
                        <span className="text-[10px] text-emerald-400">Copied</span>
                      )}
                      <button
                        onClick={() => removeBlock(block.id)}
                        className="p-1.5 rounded-md text-slate-400 hover:bg-slate-800 hover:text-rose-300 transition"
                        title="Remove card"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-4">
                    {block.type === 'notes' ? (
                      <NotesView content={block.content} streaming={block.streaming} />
                    ) : block.type === 'chart' ? (
                      <ChartView content={block.content} streaming={block.streaming} />
                    ) : block.type === 'diagram' ? (
                      <DiagramView content={block.content} streaming={block.streaming} />
                    ) : (
                      <DesignView content={block.content} streaming={block.streaming} />
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
