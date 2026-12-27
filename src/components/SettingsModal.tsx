import { X, ExternalLink, ShieldCheck } from 'lucide-react';
import { useMeetingStore } from '../store/useMeetingStore';
import { PROVIDER_PRESETS } from '../engine/providers';
import type { ProviderId, RoutingMode } from '../engine/providers';

const PROVIDER_LIST = Object.values(PROVIDER_PRESETS);

export function SettingsModal() {
  const open = useMeetingStore((s) => s.settingsOpen);
  const settings = useMeetingStore((s) => s.settings);
  const setSettingsOpen = useMeetingStore((s) => s.setSettingsOpen);
  const updateSettings = useMeetingStore((s) => s.updateSettings);

  if (!open) return null;

  const activePreset = PROVIDER_PRESETS[settings.provider];

  const handleProviderChange = (providerId: ProviderId) => {
    const preset = PROVIDER_PRESETS[providerId];
    updateSettings({
      provider: providerId,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
      fastModel: preset.defaultFastModel,
      smartModel: preset.defaultSmartModel,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Connect Inference API</h2>
            <p className="text-xs text-slate-400">Keys are stored locally in your browser only.</p>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Provider Pills */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Provider Preset</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PROVIDER_LIST.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleProviderChange(p.id)}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    settings.provider === p.id
                      ? 'border-sky-500 bg-sky-500/15 text-slate-100'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between gap-1">
                    <span className="truncate">{p.name}</span>
                  </div>
                  <div className="text-[10px] text-sky-400 mt-0.5">{p.speedTag}</div>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 flex items-center justify-between">
              <span>{activePreset.description}</span>
              {activePreset.docsUrl && (
                <a
                  href={activePreset.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 shrink-0 ml-2"
                >
                  Get key <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </p>
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">API Key</label>
            <input
              type="password"
              value={settings.apiKey}
              onChange={(e) => updateSettings({ apiKey: e.target.value })}
              placeholder={activePreset.keyPlaceholder}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Base URL */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Base URL</label>
            <input
              type="text"
              value={settings.baseUrl}
              onChange={(e) => updateSettings({ baseUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Model */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Model</label>
            {activePreset.models.length > 0 ? (
              <div className="space-y-2">
                <select
                  value={activePreset.models.includes(settings.model) ? settings.model : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      updateSettings({ model: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
                >
                  {activePreset.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value="__custom__">Custom model id…</option>
                </select>
                <input
                  type="text"
                  value={settings.model}
                  onChange={(e) => updateSettings({ model: e.target.value })}
                  placeholder="Enter exact model id"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>
            ) : (
              <input
                type="text"
                value={settings.model}
                onChange={(e) => updateSettings({ model: e.target.value })}
                placeholder="e.g. llama3.2, qwen2.5:7b"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
              />
            )}
          </div>

          {/* Two-Tier Routing */}
          <div className="space-y-2 pt-1 border-t border-slate-800/80">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-300">Two-Tier Model Routing</label>
              <div className="flex rounded-lg border border-slate-800 overflow-hidden text-[11px]">
                {(['auto', 'fast', 'smart'] as RoutingMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateSettings({ routingMode: mode })}
                    className={`px-2.5 py-1 capitalize transition ${
                      settings.routingMode === mode
                        ? 'bg-sky-500/20 text-sky-300 font-medium'
                        : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] text-emerald-300 font-medium">
                  Fast Tier (notes & quick charts)
                </label>
                <input
                  type="text"
                  value={settings.fastModel}
                  onChange={(e) => updateSettings({ fastModel: e.target.value })}
                  placeholder={activePreset.defaultFastModel}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-indigo-300 font-medium">
                  Smart Tier (diagrams & UI designs)
                </label>
                <input
                  type="text"
                  value={settings.smartModel}
                  onChange={(e) => updateSettings({ smartModel: e.target.value })}
                  placeholder={activePreset.defaultSmartModel}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Temperature & Auto Notes */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                Temperature ({settings.temperature.toFixed(1)})
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={settings.temperature}
                onChange={(e) => updateSettings({ temperature: parseFloat(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>

            <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoNotes}
                onChange={(e) => updateSettings({ autoNotes: e.target.checked })}
                className="accent-sky-500"
              />
              <div>
                <div className="text-xs font-medium text-slate-200">Auto-send voice</div>
                <div className="text-[10px] text-slate-400">Run on each finalized phrase</div>
              </div>
            </label>
          </div>

          {/* Local Offline Whisper (100% Free STT) */}
          <div className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 space-y-2">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.useLocalWhisper}
                onChange={(e) => updateSettings({ useLocalWhisper: e.target.checked })}
                className="accent-emerald-500"
              />
              <div>
                <div className="text-xs font-semibold text-emerald-300">
                  Use Local Offline Whisper (100% FREE STT)
                </div>
                <div className="text-[10px] text-slate-400">
                  Transcribes locally via <code>scripts/local_whisper_server.py</code> (zero API calls)
                </div>
              </div>
            </label>
            {settings.useLocalWhisper && (
              <input
                type="text"
                value={settings.localWhisperUrl}
                onChange={(e) => updateSettings({ localWhisperUrl: e.target.value })}
                placeholder="http://localhost:8765"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/30 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
              />
            )}
          </div>

          <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-200">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>
              Requests go directly from your browser to the chosen OpenAI-compatible API endpoint for
              the lowest possible latency. No backend server stores your key.
            </span>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex justify-end">
          <button
            onClick={() => setSettingsOpen(false)}
            className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
}
