import { useMemo, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';

interface DesignViewProps {
  content: string;
  streaming: boolean;
}

export function DesignView({ content, streaming }: DesignViewProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [showCode, setShowCode] = useState(false);

  const srcDoc = useMemo(
    () => `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 18px;
        font-family: Inter, system-ui, -apple-system, sans-serif;
        background: #020617;
        color: #f8fafc;
        min-height: 100vh;
      }
    </style>
  </head>
  <body>${content}</body>
</html>`,
    [content],
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setViewport('desktop')}
            className={`p-1 rounded border transition ${
              viewport === 'desktop'
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                : 'border-slate-700 text-slate-400 hover:bg-slate-800'
            }`}
            title="Desktop preview"
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setViewport('mobile')}
            className={`p-1 rounded border transition ${
              viewport === 'mobile'
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                : 'border-slate-700 text-slate-400 hover:bg-slate-800'
            }`}
            title="Mobile preview"
          >
            <Smartphone className="w-3.5 h-3.5" />
          </button>
          {streaming && <span className="ml-1 text-sky-400 animate-pulse">Rendering live…</span>}
        </div>
        <button
          onClick={() => setShowCode((v) => !v)}
          className="px-2 py-0.5 rounded border border-slate-700 hover:bg-slate-800 text-slate-300 transition"
        >
          {showCode ? 'Show Preview' : 'View HTML'}
        </button>
      </div>

      {showCode ? (
        <pre className="text-[11px] leading-relaxed bg-slate-950/80 border border-slate-800 rounded-lg p-3 overflow-x-auto text-slate-300 max-h-72">
          {content}
        </pre>
      ) : (
        <div className="flex justify-center rounded-lg bg-slate-950/70 border border-slate-800 p-2 overflow-hidden">
          <iframe
            title="Live UI Design Preview"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className={`rounded-md bg-slate-950 border border-slate-800 transition-all duration-200 ${
              viewport === 'mobile' ? 'w-[360px] h-[420px]' : 'w-full h-[360px]'
            }`}
          />
        </div>
      )}
    </div>
  );
}
