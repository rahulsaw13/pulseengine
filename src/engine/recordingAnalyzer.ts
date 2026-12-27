import type { ApiSettings } from './providers';
import { transcribeAudioChunk } from './sttClient';

export interface RecordingProgress {
  stage: 'preparing' | 'transcribing' | 'frames' | 'done';
  current: number;
  total: number;
  message: string;
}

/**
 * Decodes a local meeting recording (.mp4/.webm/.mp3/.wav) in the browser,
 * extracts distinct slide keyframes via the same 64x36 pixel-diff detector,
 * and transcribes active speech windows cleanly using the user's connected API.
 */
export async function analyzeRecordingFile(
  file: File,
  settings: ApiSettings,
  callbacks: {
    onProgress: (p: RecordingProgress) => void;
    onTranscript: (text: string, timeLabel: string) => void;
    onKeyframe: (dataUrl: string) => void;
    signal: AbortSignal;
  },
): Promise<{ transcriptCount: number; frameCount: number }> {
  const url = URL.createObjectURL(file);
  let transcriptCount = 0;
  let frameCount = 0;

  try {
    // 1. Sample distinct visual frames from video files (up to 4 key slides)
    if (file.type.startsWith('video/') || /\.(mp4|webm|mkv|mov)$/i.test(file.name)) {
      callbacks.onProgress({
        stage: 'frames',
        current: 0,
        total: 1,
        message: 'Scanning video for shared slides & diagrams…',
      });

      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = url;

      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Could not decode video file.'));
      });

      const duration = video.duration || 0;
      if (duration > 0 && video.videoWidth > 0) {
        const samples = Math.min(14, Math.max(4, Math.floor(duration / 60)));
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = 64;
        thumbCanvas.height = 36;
        const thumbCtx = thumbCanvas.getContext('2d', { willReadFrequently: true });
        const fullCanvas = document.createElement('canvas');
        const fullCtx = fullCanvas.getContext('2d');
        let prevThumb: Uint8ClampedArray | null = null;

        for (let i = 0; i < samples; i++) {
          if (callbacks.signal.aborted) break;
          const targetTime = Math.min(duration - 0.5, (i + 0.5) * (duration / samples));
          video.currentTime = Math.max(0, targetTime);
          await new Promise<void>((resolve) => {
            video.onseeked = () => resolve();
          });

          if (!thumbCtx || !fullCtx) continue;
          thumbCtx.drawImage(video, 0, 0, 64, 36);
          const cur = thumbCtx.getImageData(0, 0, 64, 36).data;
          let changed = prevThumb === null;
          if (!changed && prevThumb) {
            let diff = 0;
            for (let k = 0; k < cur.length; k += 4) {
              diff +=
                Math.abs(cur[k] - prevThumb[k]) +
                Math.abs(cur[k + 1] - prevThumb[k + 1]) +
                Math.abs(cur[k + 2] - prevThumb[k + 2]);
            }
            if (diff / (64 * 36 * 3) > 5) changed = true;
          }
          if (changed && frameCount < 10) {
            prevThumb = new Uint8ClampedArray(cur);
            const scale = Math.min(1, 1024 / video.videoWidth);
            fullCanvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            fullCanvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            fullCtx.drawImage(video, 0, 0, fullCanvas.width, fullCanvas.height);
            callbacks.onKeyframe(fullCanvas.toDataURL('image/jpeg', 0.7));
            frameCount++;
          }
          callbacks.onProgress({
            stage: 'frames',
            current: i + 1,
            total: samples,
            message: `Scanning slides (${i + 1}/${samples}) — captured ${frameCount}`,
          });
        }
      }
    }

    // 2. Transcribe file directly when using Local Offline Whisper (no cloud size cap!)
    //    or when the file is <= 12MB for cloud STT APIs.
    const CHUNK_MB = 12 * 1024 * 1024;
    if (settings.useLocalWhisper || file.size <= CHUNK_MB) {
      callbacks.onProgress({
        stage: 'transcribing',
        current: 1,
        total: 1,
        message: settings.useLocalWhisper
          ? 'Transcribing locally with Whisper (free, may take 1–2 min for long videos)…'
          : 'Transcribing recording…',
      });
      const res = await transcribeAudioChunk(file, settings, callbacks.signal, {
        fullRecording: true,
      });
      if (res.text) {
        callbacks.onTranscript(res.text, '00:00');
        transcriptCount = 1;
      }
    } else {
      callbacks.onProgress({
        stage: 'transcribing',
        current: 0,
        total: 1,
        message:
          'File is larger than 12MB. Turn ON "Use Local Offline Whisper (100% FREE STT)" in Settings to transcribe large MP4s directly, or upload the extracted MP3.',
      });
    }

    callbacks.onProgress({
      stage: 'done',
      current: 1,
      total: 1,
      message: `Done — ${transcriptCount} transcript segment(s), ${frameCount} slide(s) captured.`,
    });

    return { transcriptCount, frameCount };
  } finally {
    URL.revokeObjectURL(url);
  }
}
