import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Radio, PlayCircle, StopCircle, Headphones, Square, Upload } from 'lucide-react';
import { useMeetingStore } from '../store/useMeetingStore';
import { useSpeechInput } from '../hooks/useSpeechInput';
import { useCallAudio } from '../hooks/useCallAudio';
import { extractWakeCommand } from '../engine/router';
import { SAMPLE_LIVE_MEETING } from '../engine/meetingSimulator';
import { analyzeRecordingFile } from '../engine/recordingAnalyzer';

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
  const [recordMp4, setRecordMp4] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeMsg, setAnalyzeMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const transcript = useMeetingStore((s) => s.transcript);
  const frames = useMeetingStore((s) => s.frames);
  const metrics = useMeetingStore((s) => s.metrics);
  const autoNotes = useMeetingStore((s) => s.settings.autoNotes);
  const wakeWordMode = useMeetingStore((s) => s.settings.wakeWordMode);
  const updateSettings = useMeetingStore((s) => s.updateSettings);
  const submitPrompt = useMeetingStore((s) => s.submitPrompt);
  const addTranscript = useMeetingStore((s) => s.addTranscript);
  const addFrame = useMeetingStore((s) => s.addFrame);

  const isBusy = metrics.status === 'streaming' || metrics.status === 'connecting';

  const callAudio = useCallAudio(
    () => useMeetingStore.getState().settings,
    {
      onTranscript: (text) => {
        const s = useMeetingStore.getState().settings;
        if (s.wakeWordMode) {
          const command = extractWakeCommand(text);
          if (command) {
            setWakeStatus(`Triggered: "${command}"`);
            window.setTimeout(() => setWakeStatus(null), 2500);
            addTranscript(text, 'mic');
            void submitPrompt(command, 'mic');
          } else {
            addTranscript(text, 'mic');
          }
          return;
        }
        if (s.autoNotes) {
          void submitPrompt(text, 'mic');
        } else {
          addTranscript(text, 'mic');
        }
      },
      onKeyframe: (dataUrl) => addFrame(dataUrl),
      onError: (msg) => addTranscript(`Audio error: ${msg}`, 'system'),
    },
  );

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

  const handleFileUpload = async (file: File) => {
    setAnalyzing(true);
    setAnalyzeMsg(`Loading ${file.name}…`);
    const controller = new AbortController();
    try {
      const result = await analyzeRecordingFile(file, useMeetingStore.getState().settings, {
        signal: controller.signal,
        onProgress: (p) => setAnalyzeMsg(p.message),
        onTranscript: (text) => addTranscript(text, 'mic'),
        onKeyframe: (dataUrl) => addFrame(dataUrl),
      });
      if (result.transcriptCount > 0 || result.frameCount > 0) {
        addTranscript(
          `Loaded recording "${file.name}" (${result.transcriptCount} transcript chunk(s), ${result.frameCount} slide(s)).`,
          'system',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze recording';
      setAnalyzeMsg(msg);
      addTranscript(`Recording error: ${msg}`, 'system');
    } finally {
      setAnalyzing(false);
    }
  };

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
            Meeting Feed
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                if (callAudio.capturing) {
                  callAudio.stop();
                } else {
                  if (speech.listening) speech.stop();
                  void callAudio.start({ includeMic: true, recordMp4 });
                }
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                callAudio.capturing
                  ? 'border-rose-500/60 bg-rose-500/20 text-rose-200 animate-pulse'
                  : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
              }`}
              title="Capture Meet/Zoom/Teams/YouTube call audio + your Mic (with 3.5s fast STT)"
            >
              {callAudio.capturing ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  Stop Call
                </>
              ) : (
                <>
                  <Headphones className="w-3.5 h-3.5" />
                  Call Audio
                </>
              )}
            </button>
            <button
              onClick={() => {
                if (callAudio.capturing) callAudio.stop();
                speech.toggle();
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                speech.listening
                  ? 'border-rose-500/60 bg-rose-500/20 text-rose-200 animate-pulse'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
              title={speech.supported ? 'Toggle live microphone' : 'Speech API unavailable'}
            >
              {speech.listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {speech.listening ? 'Mic ON' : 'Mic'}
            </button>
          </div>
        </div>

        {/* Live Call Audio Meters (Meet Recorder style) */}
        {callAudio.capturing ? (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px]">
            <div className="flex items-center gap-2.5">
              <span className="flex items-center gap-1 text-slate-400">
                Call
                <span className="w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden inline-block">
                  <span
                    className="block h-full bg-emerald-400 transition-all duration-100"
                    style={{ width: `${callAudio.sysLevel}%` }}
                  />
                </span>
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                Mic
                <span className="w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden inline-block">
                  <span
                    className="block h-full bg-sky-400 transition-all duration-100"
                    style={{ width: `${callAudio.micLevel}%` }}
                  />
                </span>
              </span>
            </div>
            <span className="text-slate-400">
              {callAudio.sttStatus === 'transcribing'
                ? 'STT…'
                : callAudio.sttStatus === 'silence'
                  ? 'quiet (skipped)'
                  : callAudio.lastSttMs !== null
                    ? `STT ${callAudio.lastSttMs}ms`
                    : 'listening'}
              {callAudio.recordingVideo ? ' · ● MP4' : ''}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-slate-300">
              <input
                type="checkbox"
                checked={recordMp4}
                onChange={(e) => setRecordMp4(e.target.checked)}
                className="accent-indigo-500"
              />
              Also save MP4 video when capturing Call Audio
            </label>
          </div>
        )}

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
                Simulate
              </>
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={analyzing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-indigo-500/40 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50 transition"
            title="Upload a meeting recording (.mp4/.webm/.mp3/.wav) to extract slides and transcribe"
          >
            <Upload className="w-3 h-3" />
            {analyzing ? 'Reading…' : 'Upload File'}
          </button>
        </div>
        {analyzeMsg && (
          <div className="text-[10px] text-indigo-200 truncate">{analyzeMsg}</div>
        )}
        {wakeStatus && (
          <div className="text-[10px] text-emerald-300 truncate">{wakeStatus}</div>
        )}
        {frames.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
            <span className="text-[9px] uppercase tracking-wider text-indigo-300 shrink-0">
              Slides ({frames.length})
            </span>
            {frames.map((f) => (
              <img
                key={f.id}
                src={f.dataUrl}
                alt={`Captured slide at ${f.timestamp}`}
                title={`Slide captured at ${f.timestamp}`}
                className="h-7 w-12 object-cover rounded border border-slate-700 shrink-0"
              />
            ))}
          </div>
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
