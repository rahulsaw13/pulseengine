import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiSettings } from '../engine/providers';
import { transcribeAudioChunk } from '../engine/sttClient';

// Same Windows-friendly codec priority as Meet Recorder
const VIDEO_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1.640028,opus',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm',
];

const AUDIO_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
];

function pickMime(list: string[]): string {
  return list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
}

function measurePeak(analyser: AnalyserNode | null, buf: Float32Array<ArrayBuffer>): number {
  if (!analyser) return 0;
  analyser.getFloatTimeDomainData(buf);
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const abs = Math.abs(buf[i]);
    if (abs > peak) peak = abs;
  }
  return peak;
}

export interface CallAudioCallbacks {
  onTranscript: (text: string, latencyMs: number, provider: string) => void;
  onKeyframe?: (dataUrl: string) => void;
  onError: (message: string) => void;
}

/**
 * Reuses Meet Recorder's AudioContext mixer pattern (getDisplayMedia system/tab audio
 * + user microphone) with:
 * - RMS silence gating (skips API call when nobody is speaking)
 * - Short 3.5s rolling audio chunks for ultra-low transcription latency
 * - Live Meet & Mic audio level meters
 * - Optional simultaneous crash-safe MP4/WebM meeting recording
 */
export function useCallAudio(getSettings: () => ApiSettings, callbacks: CallAudioCallbacks) {
  const [capturing, setCapturing] = useState(false);
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [sysLevel, setSysLevel] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [hasSysAudio, setHasSysAudio] = useState(false);
  const [frameCount, setFrameCount] = useState(0);
  const [lastSttMs, setLastSttMs] = useState<number | null>(null);
  const [sttStatus, setSttStatus] = useState<'idle' | 'listening' | 'transcribing' | 'silence'>('idle');
  const [error, setError] = useState<string | null>(null);

  const cbRef = useRef(callbacks);
  const settingsRef = useRef(getSettings);
  cbRef.current = callbacks;
  settingsRef.current = getSettings;

  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mixedAudioStreamRef = useRef<MediaStream | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const chunkTimerRef = useRef<number | null>(null);
  const frameTimerRef = useRef<number | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const prevThumbRef = useRef<Uint8ClampedArray | null>(null);
  const chunkPeakRef = useRef<number>(0);
  const activeChunkRecorderRef = useRef<MediaRecorder | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const capturingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const cleanup = useCallback(() => {
    capturingRef.current = false;
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (chunkTimerRef.current !== null) {
      window.clearTimeout(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    if (frameTimerRef.current !== null) {
      window.clearInterval(frameTimerRef.current);
      frameTimerRef.current = null;
    }
    if (hiddenVideoRef.current) {
      hiddenVideoRef.current.srcObject = null;
      hiddenVideoRef.current = null;
    }
    prevThumbRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;

    if (activeChunkRecorderRef.current && activeChunkRecorderRef.current.state !== 'inactive') {
      try {
        activeChunkRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    activeChunkRecorderRef.current = null;

    if (videoRecorderRef.current && videoRecorderRef.current.state !== 'inactive') {
      try {
        videoRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    videoRecorderRef.current = null;

    displayStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    displayStreamRef.current = null;
    micStreamRef.current = null;
    mixedAudioStreamRef.current = null;
    sysAnalyserRef.current = null;
    micAnalyserRef.current = null;

    void audioCtxRef.current?.close();
    audioCtxRef.current = null;

    setCapturing(false);
    setRecordingVideo(false);
    setSysLevel(0);
    setMicLevel(0);
    setHasSysAudio(false);
    setFrameCount(0);
    setSttStatus('idle');
  }, []);

  const stop = useCallback(() => {
    cleanup();
  }, [cleanup]);

  const startChunkLoop = useCallback((mixedStream: MediaStream) => {
    const audioMime = pickMime(AUDIO_MIME_CANDIDATES);
    const CHUNK_MS = 3500;
    const SILENCE_THRESHOLD = 0.015;

    const recordNextChunk = () => {
      if (!capturingRef.current || !mixedStream.active) return;

      const peakAtStart = chunkPeakRef.current;
      chunkPeakRef.current = 0;

      const chunks: Blob[] = [];
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(mixedStream, {
          mimeType: audioMime || undefined,
          audioBitsPerSecond: 48000,
        });
      } catch (err) {
        cbRef.current.onError(err instanceof Error ? err.message : 'Unable to start audio chunk recorder');
        return;
      }

      activeChunkRecorderRef.current = rec;
      let peakDuringChunk = peakAtStart;

      const peakPoll = window.setInterval(() => {
        if (chunkPeakRef.current > peakDuringChunk) {
          peakDuringChunk = chunkPeakRef.current;
        }
      }, 150);

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      rec.onstop = () => {
        window.clearInterval(peakPoll);
        if (!capturingRef.current && chunks.length === 0) return;

        // Silence gate: skip API call when nobody spoke during this 3.5s chunk
        if (peakDuringChunk < SILENCE_THRESHOLD) {
          setSttStatus('silence');
          return;
        }

        const blob = new Blob(chunks, { type: audioMime || 'audio/webm' });
        setSttStatus('transcribing');
        const controller = new AbortController();
        abortRef.current = controller;

        void transcribeAudioChunk(blob, settingsRef.current(), controller.signal)
          .then((result) => {
            if (!result.skippedSilence) {
              setLastSttMs(result.latencyMs);
            }
            if (result.text) {
              cbRef.current.onTranscript(result.text, result.latencyMs, result.provider);
            }
            if (capturingRef.current) setSttStatus('listening');
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            const msg = err instanceof Error ? err.message : 'Transcription error';
            setError(msg);
            cbRef.current.onError(msg);
            if (capturingRef.current) setSttStatus('listening');
          });
      };

      rec.start();

      // Rotate seamlessly: stop this chunk and IMMEDIATELY start the next chunk
      chunkTimerRef.current = window.setTimeout(() => {
        if (rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {
            // ignore
          }
        }
        recordNextChunk();
      }, CHUNK_MS);
    };

    setSttStatus('listening');
    recordNextChunk();
  }, []);

  const start = useCallback(
    async (options?: { includeMic?: boolean; recordMp4?: boolean }) => {
      const includeMic = options?.includeMic ?? true;
      const recordMp4 = options?.recordMp4 ?? false;

      if (!navigator.mediaDevices?.getDisplayMedia) {
        const msg = 'Your browser does not support tab/system audio capture. Use Chrome or Edge.';
        setError(msg);
        cbRef.current.onError(msg);
        return;
      }

      setError(null);
      // Create & resume AudioContext inside the user gesture so it never stays suspended
      const audioCtx = new AudioContext();
      void audioCtx.resume();
      audioCtxRef.current = audioCtx;

      try {
        // Optional crash-safe save picker if user wants an MP4 recording too
        let writeSink: { write: (b: Blob) => void; close: () => Promise<void> } | null = null;
        const videoMime = pickMime(VIDEO_MIME_CANDIDATES);

        if (recordMp4 && 'showSaveFilePicker' in window) {
          const ext = videoMime.startsWith('video/mp4') ? '.mp4' : '.webm';
          const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
          try {
            const fh = await (window as unknown as {
              showSaveFilePicker: (opts: unknown) => Promise<FileSystemFileHandle>;
            }).showSaveFilePicker({
              suggestedName: `pulse-meeting_${stamp}${ext}`,
              types: [{ description: 'Video', accept: { [videoMime.split(';')[0] || 'video/webm']: [ext] } }],
            });
            const writable = await fh.createWritable();
            let chain = Promise.resolve();
            writeSink = {
              write: (b) => {
                chain = chain.then(() => writable.write(b));
              },
              close: () => chain.then(() => writable.close()),
            };
          } catch (e) {
            if (e instanceof Error && e.name === 'AbortError') {
              cleanup();
              return;
            }
          }
        }

        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: 30, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        displayStreamRef.current = displayStream;

        if (audioCtx.state !== 'running') await audioCtx.resume();
        const dest = audioCtx.createMediaStreamDestination();

        const sysTracks = displayStream.getAudioTracks();
        if (sysTracks.length > 0) {
          const sysSrc = audioCtx.createMediaStreamSource(new MediaStream(sysTracks));
          sysSrc.connect(dest);
          const sysAn = audioCtx.createAnalyser();
          sysAn.fftSize = 512;
          sysSrc.connect(sysAn);
          sysAnalyserRef.current = sysAn;
          setHasSysAudio(true);
        } else {
          setHasSysAudio(false);
          cbRef.current.onError(
            'No tab/system audio shared. Re-start Call Audio and tick "Also share tab audio" or "Also share system audio".',
          );
        }

        if (includeMic) {
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true },
            });
            micStreamRef.current = micStream;
            const micSrc = audioCtx.createMediaStreamSource(micStream);
            micSrc.connect(dest);
            const micAn = audioCtx.createAnalyser();
            micAn.fftSize = 512;
            micSrc.connect(micAn);
            micAnalyserRef.current = micAn;
          } catch {
            cbRef.current.onError('Mic permission denied — capturing call audio only.');
          }
        }

        mixedAudioStreamRef.current = dest.stream;
        capturingRef.current = true;
        setCapturing(true);

        // Optional video recording using Meet Recorder's crash-safe streaming sink
        if (recordMp4 && writeSink) {
          const combined = new MediaStream([
            ...displayStream.getVideoTracks(),
            ...dest.stream.getAudioTracks(),
          ]);
          const vRec = new MediaRecorder(combined, {
            mimeType: videoMime || undefined,
            videoBitsPerSecond: 3_500_000,
            audioBitsPerSecond: 128_000,
          });
          const sinkRef = writeSink;
          vRec.ondataavailable = (e) => {
            if (e.data.size > 0) sinkRef.write(e.data);
          };
          vRec.onstop = () => {
            void sinkRef.close();
          };
          vRec.start(1000);
          videoRecorderRef.current = vRec;
          setRecordingVideo(true);
        }

        // Level meter + peak tracker for silence gating
        const sysBuf = new Float32Array(new ArrayBuffer(512 * 4));
        const micBuf = new Float32Array(new ArrayBuffer(512 * 4));
        meterTimerRef.current = window.setInterval(() => {
          const sp = measurePeak(sysAnalyserRef.current, sysBuf);
          const mp = measurePeak(micAnalyserRef.current, micBuf);
          setSysLevel(Math.min(100, Math.round(sp * 260)));
          setMicLevel(Math.min(100, Math.round(mp * 260)));
          const combinedPeak = Math.max(sp, mp);
          if (combinedPeak > chunkPeakRef.current) chunkPeakRef.current = combinedPeak;
        }, 100);

        displayStream.getVideoTracks()[0]?.addEventListener('ended', cleanup);

        // Smart slide/frame detector: compares a tiny 64x36 thumbnail every 3.5s
        // and emits ONE compressed JPEG (~1024px) only when the screen changes.
        if (cbRef.current.onKeyframe && displayStream.getVideoTracks().length > 0) {
          const video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.srcObject = displayStream;
          hiddenVideoRef.current = video;
          void video.play().catch(() => {});

          const thumbCanvas = document.createElement('canvas');
          thumbCanvas.width = 64;
          thumbCanvas.height = 36;
          const thumbCtx = thumbCanvas.getContext('2d', { willReadFrequently: true });

          const fullCanvas = document.createElement('canvas');
          const fullCtx = fullCanvas.getContext('2d');

          const checkFrame = () => {
            if (!capturingRef.current || !video.videoWidth || !video.videoHeight || !thumbCtx || !fullCtx) return;
            thumbCtx.drawImage(video, 0, 0, 64, 36);
            const cur = thumbCtx.getImageData(0, 0, 64, 36).data;
            let changed = prevThumbRef.current === null;
            if (!changed && prevThumbRef.current) {
              const prev = prevThumbRef.current;
              let diffSum = 0;
              const pixels = 64 * 36;
              for (let i = 0; i < cur.length; i += 4) {
                diffSum +=
                  Math.abs(cur[i] - prev[i]) +
                  Math.abs(cur[i + 1] - prev[i + 1]) +
                  Math.abs(cur[i + 2] - prev[i + 2]);
              }
              const avgDiff = diffSum / (pixels * 3);
              if (avgDiff > 12) changed = true;
            }
            if (!changed) return;

            prevThumbRef.current = new Uint8ClampedArray(cur);
            const scale = Math.min(1, 1024 / video.videoWidth);
            fullCanvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            fullCanvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            fullCtx.drawImage(video, 0, 0, fullCanvas.width, fullCanvas.height);
            const dataUrl = fullCanvas.toDataURL('image/jpeg', 0.7);
            setFrameCount((n) => n + 1);
            cbRef.current.onKeyframe?.(dataUrl);
          };

          window.setTimeout(checkFrame, 1200);
          frameTimerRef.current = window.setInterval(checkFrame, 3500);
        }

        // Start fast 3.5s chunked transcription loop
        startChunkLoop(dest.stream);
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          setError(err.message);
          cbRef.current.onError(err.message);
        }
        cleanup();
      }
    },
    [cleanup, startChunkLoop],
  );

  useEffect(() => cleanup, [cleanup]);

  return {
    capturing,
    recordingVideo,
    sysLevel,
    micLevel,
    hasSysAudio,
    frameCount,
    lastSttMs,
    sttStatus,
    error,
    start,
    stop,
  };
}
