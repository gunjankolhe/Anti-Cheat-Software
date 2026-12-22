/**
 * On-device Voice Detection Engine for ProctorPulse.
 * Two-layer architecture supporting Marathi (mr-IN), Hindi (hi-IN), and English (en-IN):
 *
 * Layer 1 — Language-agnostic Voice Activity Detection (Web Audio API):
 *   Monitors speech-band frequencies (300 Hz – 3400 Hz) with an adaptive ambient noise floor.
 *   Detects talking/whispering in Marathi, Hindi, English, or any other language on every browser.
 *
 * Layer 2 — Optional Speech-to-Text Transcript (Web Speech API):
 *   When supported (Chrome / Edge / Android Chrome), attaches the latest spoken phrase in the
 *   selected locale (en-IN, hi-IN, or mr-IN) to the VOICE_DETECTED violation details.
 */

export type AudioStatus = 'idle' | 'ok' | 'speaking' | 'alert' | 'unavailable';
export type SpeechLang = 'en-IN' | 'hi-IN' | 'mr-IN';

export const SPEECH_LANG_LABELS: Record<SpeechLang, string> = {
  'en-IN': 'English',
  'hi-IN': 'हिंदी',
  'mr-IN': 'मराठी',
};

export type AudioViolationEvent = 'VOICE_DETECTED' | 'MIC_STOPPED';

export interface AudioViolationPayload {
  eventType: AudioViolationEvent;
  severity: 'medium' | 'high' | 'critical';
  details: string;
}

export interface AudioProctorCallbacks {
  onStatus?: (status: AudioStatus, message: string) => void;
  onViolation: (payload: AudioViolationPayload) => void;
}

export interface AudioProctorHandle {
  stop: () => void;
}

const CHECK_INTERVAL_MS = 250;
const SUSTAINED_VOICE_MS = 2500;
const COOLDOWN_MS = 14000;
const SPEECH_MIN_HZ = 300;
const SPEECH_MAX_HZ = 3400;

export async function requestMicrophoneStream(): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch {
    return null;
  }
}

export function stopAudioStream(stream: MediaStream | null): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((t) => t.stop());
  } catch {
    // ignore
  }
}

export function startAudioProctor(
  stream: MediaStream,
  lang: SpeechLang,
  callbacks: AudioProctorCallbacks
): AudioProctorHandle {
  let stopped = false;
  let timerId: number | null = null;
  let audioCtx: AudioContext | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let recognition: any = null;
  let lastTranscript = '';
  let lastTranscriptAt = 0;

  let voiceStartedAt: number | null = null;
  let lastFiredAt = 0;
  let ambientFloor = 14; // Adaptive noise baseline (0-255 scale)

  const audioTrack = stream.getAudioTracks()[0];
  const onTrackEnded = () => {
    if (stopped) return;
    callbacks.onStatus?.('alert', 'Mic disconnected');
    callbacks.onViolation({
      eventType: 'MIC_STOPPED',
      severity: 'high',
      details: 'Microphone stream was stopped or disconnected during the exam',
    });
  };
  audioTrack?.addEventListener('ended', onTrackEnded);

  // --- Layer 1: Web Audio API speech-band VAD ---
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    source.connect(analyser);

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const nyquist = audioCtx.sampleRate / 2;
    const minBin = Math.max(0, Math.floor((SPEECH_MIN_HZ / nyquist) * analyser.frequencyBinCount));
    const maxBin = Math.min(
      analyser.frequencyBinCount - 1,
      Math.ceil((SPEECH_MAX_HZ / nyquist) * analyser.frequencyBinCount)
    );

    callbacks.onStatus?.('ok', 'Mic OK');

    timerId = window.setInterval(() => {
      if (stopped || document.hidden) return;
      if (audioCtx?.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      let count = 0;
      for (let i = minBin; i <= maxBin; i++) {
        sum += freqData[i];
        count += 1;
      }
      const speechEnergy = count > 0 ? sum / count : 0;
      const threshold = Math.max(26, ambientFloor * 2.1 + 10);
      const now = Date.now();

      if (speechEnergy > threshold) {
        if (voiceStartedAt === null) {
          voiceStartedAt = now;
        }
        const heldMs = now - voiceStartedAt;
        if (heldMs >= SUSTAINED_VOICE_MS && now - lastFiredAt >= COOLDOWN_MS) {
          lastFiredAt = now;
          voiceStartedAt = null;
          const recentTranscript =
            lastTranscript && now - lastTranscriptAt < 10000 ? lastTranscript.slice(0, 90) : '';
          const details = recentTranscript
            ? `Sustained voice detected (${SPEECH_LANG_LABELS[lang]}): "${recentTranscript}"`
            : `Sustained talking/voice detected (speech-band energy ${Math.round(speechEnergy)})`;
          callbacks.onStatus?.('alert', 'Voice detected');
          callbacks.onViolation({
            eventType: 'VOICE_DETECTED',
            severity: 'high',
            details,
          });
        } else {
          callbacks.onStatus?.('speaking', 'Voice activity');
        }
      } else {
        voiceStartedAt = null;
        // Slowly adapt ambient noise floor when room is quiet
        ambientFloor = ambientFloor * 0.96 + speechEnergy * 0.04;
        callbacks.onStatus?.('ok', 'Mic OK');
      }
    }, CHECK_INTERVAL_MS);
  } catch {
    callbacks.onStatus?.('unavailable', 'Mic unavailable');
  }

  // --- Layer 2: Optional Web Speech API transcript (mr-IN / hi-IN / en-IN) ---
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        if (stopped) return;
        let text = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          text += event.results[i][0]?.transcript || '';
        }
        const cleaned = text.trim();
        if (cleaned.length >= 2) {
          lastTranscript = cleaned;
          lastTranscriptAt = Date.now();
        }
      };

      recognition.onend = () => {
        if (stopped) return;
        try {
          recognition.start();
        } catch {
          // ignore restart errors when tab loses focus
        }
      };

      recognition.onerror = () => {
        // Silent fallback — Layer 1 VAD remains active for all languages
      };

      recognition.start();
    }
  } catch {
    recognition = null;
  }

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (timerId !== null) window.clearInterval(timerId);
      audioTrack?.removeEventListener('ended', onTrackEnded);
      try {
        recognition?.stop?.();
      } catch {
        // ignore
      }
      recognition = null;
      try {
        audioCtx?.close?.();
      } catch {
        // ignore
      }
      audioCtx = null;
    },
  };
}
