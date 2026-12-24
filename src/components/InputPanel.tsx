import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Radio, PlayCircle, StopCircle } from 'lucide-react';
import { useMeetingStore } from '../store/useMeetingStore';
import { useSpeechInput } from '../hooks/useSpeechInput';
import { extractWakeCommand } from '../engine/router';
import { SAMPLE_LIVE_MEETING } from '../engine/meetingSimulator';

const QUICK_PROMPTS = [
  { label: 'Meeting Notes', text: 'Take structured meeting notes with decisions and action items for: ' },
  { label: 'Bar Chart', text: 'Create a bar chart comparing Q1: 42k, Q2: 68k, Q3: 91k, Q4: 134k revenue.' },
  { label: 'Flow Diagram', text: 'Create a Mermaid flowchart of user signup, email verification, onboarding, and dashboard.' },
  { label: 'UI Card Design', text: 'Design a sleek dark-mode KPI dashboard summary card with 3 metrics and a CTA button.' },
];

export function InputPanel() {
  const [input, setInput] = useState('');
  const [wakeStatus, setWakeStatus] = useState<string | null>(null);
  const [simPlaying, setSimPlaying] = useState(false);
  const [simStep, setSimStep] = useState(0);
  const simTimerRef = useRef<number | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const transcript = useMeetingStore((s) => s.transcript);
  const metrics = useMeetingStore((s) => s.metrics);
  const autoNotes = useMeetingStore((s) => s.settings.autoNotes);
  const wakeWordMode = useMeetingStore((s) => s.settings.wakeWordMode);
  const updateSettings = useMeetingStore((s) => s.updateSettings);
  const submitPrompt = useMeetingStore((s) => s.submitPrompt);
  const addTranscript = useMeetingStore((s) => s.addTranscript);

  const isBusy = metrics.status === 'streaming' || metrics.status === 'connecting';

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript.length]);

  const stopSimulator = () => {
    if (simTimerRef.current !== null) {
      window.clearTimeout(simTimerRef.current);
      simTimerRef.current = null;
    }
    setSimPlaying(false);
    setSimStep(0);
  };

  useEffect(() => {
    return () => {
      if (simTimerRef.current !== null) {
        window.clearTimeout(simTimerRef.current);
      }
    };
  }, []);

  const startSimulator = () => {
    stopSimulator();
    setSimPlaying(true);

    const runCue = (idx: number) => {
      if (idx >= SAMPLE_LIVE_MEETING.length) {
        setSimPlaying(false);
        setSimStep(0);
        return;
      }
      const cue = SAMPLE_LIVE_MEETING[idx];
      setSimStep(idx + 1);
      simTimerRef.current = window.setTimeout(() => {
        const line = `${cue.speaker}: ${cue.text}`;
        const command = extractWakeCommand(cue.text);
        if (command) {
          setWakeStatus(`Triggered: "${command}"`);
          window.setTimeout(() => setWakeStatus(null), 2500);
          addTranscript(line, 'mic');
          void submitPrompt(command, 'mic');
        } else {
          addTranscript(line, 'mic');
        }
        runCue(idx + 1);
      }, cue.delayMs);
    };

    runCue(0);
  };

  const speech = useSpeechInput((finalText) => {
    if (wakeWordMode) {
      const command = extractWakeCommand(finalText);
      if (command) {
        setWakeStatus(`Triggered: "${command}"`);
        window.setTimeout(() => setWakeStatus(null), 2500);
        void submitPrompt(command, 'mic');
      } else {
        // Silently record normal meeting speech into context buffer
        addTranscript(finalText, 'mic');
      }
      return;
    }

    if (autoNotes) {
      void submitPrompt(finalText, 'mic');
    } else {
      addTranscript(finalText, 'mic');
      setInput((prev) => (prev ? `${prev} ${finalText}` : finalText));
    }
  });

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;
    setInput('');
    void submitPrompt(text, 'user');
  };

  return (
    <aside className="w-full lg:w-[370px] border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-950/70 flex flex-col shrink-0 max-h-[45vh] lg:max-h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Meeting Feed & Commands
          </span>
          <button
            onClick={speech.toggle}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
              speech.listening
                ? 'border-rose-500/60 bg-rose-500/20 text-rose-200 animate-pulse'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
            title={speech.supported ? 'Toggle live microphone' : 'Speech API unavailable'}
          >
            {speech.listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {speech.listening ? 'Listening…' : 'Live Mic'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px]">
          <button
            type="button"
            onClick={() => updateSettings({ wakeWordMode: !wakeWordMode })}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition ${
              wakeWordMode
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
            title="When ON, Live Mic records meeting context quietly and only runs when you say 'Pulse ...'"
          >
            <Radio className="w-3 h-3" />
            Wake Word: {wakeWordMode ? '"Pulse …" ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={simPlaying ? stopSimulator : startSimulator}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition ${
              simPlaying
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
            }`}
            title="Play a realistic changing live meeting through your connected API"
          >
            {simPlaying ? (
              <>
                <StopCircle className="w-3 h-3" />
                Stop ({simStep}/{SAMPLE_LIVE_MEETING.length})
              </>
            ) : (
              <>
                <PlayCircle className="w-3 h-3" />
                Simulate Meeting
              </>
            )}
          </button>
        </div>
        {wakeStatus && (
          <div className="text-[10px] text-emerald-300 truncate">{wakeStatus}</div>
        )}
      </div>

      {/* Transcript Feed */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {transcript.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 text-center space-y-2">
            <Sparkles className="w-5 h-5 text-sky-400 mx-auto" />
            <p className="text-xs text-slate-300 font-medium">Ready for your live meeting</p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Type a command, paste a meeting transcript, toggle <strong className="text-slate-300">Live Mic</strong>, or click <strong className="text-emerald-300">Run Demo</strong> in the top bar.
            </p>
          </div>
        ) : (
          transcript.map((item) => (
            <div
              key={item.id}
              className={`p-2.5 rounded-xl border text-xs leading-relaxed ${
                item.source === 'system'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                  : item.source === 'mic'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                    : 'border-slate-800 bg-slate-900/80 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] opacity-70 mb-1">
                <span className="uppercase font-semibold tracking-wider">{item.source}</span>
                <span>{item.timestamp}</span>
              </div>
              <p className="whitespace-pre-wrap break-words">{item.text}</p>
            </div>
          ))
        )}

        {speech.interim && (
          <div className="p-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-xs text-emerald-300 italic">
            “{speech.interim}”
          </div>
        )}

        {speech.error && (
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
            {speech.error}
          </div>
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Quick Actions */}
      <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q.label}
            onClick={() => setInput(q.text)}
            className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 hover:border-sky-500/50 hover:text-sky-300 text-[11px] text-slate-400 whitespace-nowrap transition shrink-0"
          >
            + {q.label}
          </button>
        ))}
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-slate-800 bg-slate-950">
        <div className="relative">
          <textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask for notes, a graph, a diagram, or a UI design… (Ctrl+Enter to send)"
            className="w-full resize-none rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none px-3 py-2.5 pr-12 text-xs text-slate-100 placeholder-slate-500"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isBusy}
            className="absolute bottom-2.5 right-2.5 p-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 transition"
            title="Send (Ctrl+Enter)"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
