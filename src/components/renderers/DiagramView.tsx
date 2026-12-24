import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';
import { repairMermaidSyntax } from '../../engine/repair';

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'loose',
  fontFamily: 'Inter, system-ui, sans-serif',
});

interface DiagramViewProps {
  content: string;
  streaming: boolean;
}

export function DiagramView({ content, streaming }: DiagramViewProps) {
  const uniqueId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [wasRepaired, setWasRepaired] = useState(false);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    if (!content.trim() || streaming) return;

    let cancelled = false;
    const render = async () => {
      const cleaned = repairMermaidSyntax(content);
      try {
        const renderId = `mmd-${uniqueId}-${Date.now()}`;
        const result = await mermaid.render(renderId, content.trim());
        if (!cancelled) {
          setSvg(result.svg);
          setError(null);
          setWasRepaired(false);
        }
      } catch {
        try {
          const retryId = `mmd-fix-${uniqueId}-${Date.now()}`;
          const result = await mermaid.render(retryId, cleaned.value);
          if (!cancelled) {
            setSvg(result.svg);
            setError(null);
            setWasRepaired(cleaned.repaired);
          }
        } catch (err) {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Unable to parse diagram');
          }
        }
      }
    };

    const timer = window.setTimeout(render, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [content, streaming, uniqueId]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span className="flex items-center gap-2">
          <span>{streaming ? 'Streaming Mermaid diagram…' : 'Mermaid diagram'}</span>
          {wasRepaired && !streaming && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
              auto-repaired
            </span>
          )}
        </span>
        <button
          onClick={() => setShowCode((v) => !v)}
          className="px-2 py-0.5 rounded border border-slate-700 hover:bg-slate-800 text-slate-300 transition"
        >
          {showCode ? 'Show Diagram' : 'View Source'}
        </button>
      </div>

      {showCode || (streaming && !svg) ? (
        <pre className="text-[11px] leading-relaxed bg-slate-950/80 border border-slate-800 rounded-lg p-3 overflow-x-auto text-slate-300 max-h-64">
          {content}
        </pre>
      ) : error ? (
        <div className="space-y-2">
          <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            Diagram syntax error: {error}
          </div>
          <pre className="text-[11px] leading-relaxed bg-slate-950/80 border border-slate-800 rounded-lg p-3 overflow-x-auto text-slate-300">
            {content}
          </pre>
        </div>
      ) : (
        <div
          className="w-full overflow-x-auto rounded-lg bg-slate-950/60 border border-slate-800 p-4 flex justify-center [&>svg]:max-w-full [&>svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
}
