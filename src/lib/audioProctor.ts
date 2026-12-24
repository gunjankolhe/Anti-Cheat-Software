/**
 * On-device Voice Detection Engine for ProctorPulse.
 * Designed to ignore light background noise (fans, clicks, AC hum, chair scrapes)
 * and trigger ONLY on actual whispering or spoken words in Marathi, Hindi, or English.
 *
 * Warn -> Strike flow:
 *   1. Shows a clear warning first while voice/words are detected.
 *   2. Logs a VOICE_DETECTED strike only if speaking/whispering continues past the warning window.
 */

export type AudioStatus = 'idle' | 'ok' | 'speaking' | 'alert' | 'unavailable';
export type SpeechLang = 'en-IN' | 'hi-IN' | 'mr-IN';

export const SPEECH_LANG_LABELS: Record<SpeechLang, string> = {
  'en-IN': 'English',
  'hi-IN': 'हिंदी',
  'mr-IN': 'मराठी',
};

export type AudioViolationEvent = 'VOICE_DETECTED' | 'MIC_STOPPED';

export interface AudioWarning {
  message: string;
  secondsLeft: number;
}

export interface AudioViolationPayload {
  eventType: AudioViolationEvent;
  severity: 'medium' | 'high' | 'critical';
  details: string;
}

export interface AudioProctorCallbacks {
  onStatus?: (status: AudioStatus, message: string) => void;
  onWarning?: (warning: AudioWarning | null) => void;
  isLipMoving?: () => boolean;
  onViolation: (payload: AudioViolationPayload) => void;
}

export interface AudioProctorHandle {
  stop: () => void;
}

const CHECK_INTERVAL_MS = 250;
const WARN_AFTER_MS = 1200;
const STRIKE_AFTER_MS = 4200;
const COOLDOWN_MS = 15000;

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
  let ambientFloor = 18;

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

  // --- Layer 1: Noise-resistant Web Audio speech-band ratio detector ---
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
    analyser.smoothingTimeConstant = 0.65;
    source.connect(analyser);

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const nyquist = audioCtx.sampleRate / 2;
    const binFor = (hz: number) =>
      Math.min(analyser.frequencyBinCount - 1, Math.max(0, Math.floor((hz / nyquist) * analyser.frequencyBinCount)));

    const rumbleStart = binFor(60);
    const rumbleEnd = binFor(250);
    const speechStart = binFor(300);
    const speechEnd = binFor(3400);
    const hissStart = binFor(4000);
    const hissEnd = binFor(7000);

    const bandAvg = (a: number, b: number) => {
      let sum = 0;
      let count = 0;
      for (let i = a; i <= b; i++) {
        sum += freqData[i];
        count += 1;
      }
      return count > 0 ? sum / count : 0;
    };

    callbacks.onStatus?.('ok', 'Mic OK');

    timerId = window.setInterval(() => {
      if (stopped || document.hidden) return;
      if (audioCtx?.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      analyser.getByteFrequencyData(freqData);
      const rumble = bandAvg(rumbleStart, rumbleEnd);
      const speech = bandAvg(speechStart, speechEnd);
      const hiss = bandAvg(hissStart, hissEnd);
      const nonSpeech = Math.max(1, (rumble + hiss) * 0.5);
      const speechRatio = speech / nonSpeech;
      const now = Date.now();

      const wordsHeard = Boolean(lastTranscript && now - lastTranscriptAt < 3500);
      const lipsMoving = Boolean(callbacks.isLipMoving?.());

      // Whisper/speech requires either:
      // 1) Actual recognized words (mr-IN / hi-IN / en-IN), OR
      // 2) Speech-band spike with lip movement (catches quiet whispering), OR
      // 3) Very strong speech-dominant audio (clearly above ambient floor & non-speech bands)
      const speechWithLips =
        lipsMoving && speech > Math.max(38, ambientFloor * 2.6 + 14) && speechRatio > 1.25;
      const strongVoice =
        speech > Math.max(58, ambientFloor * 3.6 + 22) && speechRatio > 1.5;

      const isActualVoice = wordsHeard || speechWithLips || strongVoice;

      if (isActualVoice) {
        if (voiceStartedAt === null) {
          voiceStartedAt = now;
        }
        const heldMs = now - voiceStartedAt;

        if (heldMs >= STRIKE_AFTER_MS && now - lastFiredAt >= COOLDOWN_MS) {
          lastFiredAt = now;
          voiceStartedAt = null;
          const phrase = wordsHeard ? lastTranscript.slice(0, 90) : '';
          const details = phrase
            ? `Spoken words detected (${SPEECH_LANG_LABELS[lang]}): "${phrase}"`
            : lipsMoving
            ? 'Sustained whispering / voice with lip movement detected'
            : 'Sustained voice detected during exam';
          lastTranscript = '';
          callbacks.onWarning?.(null);
          callbacks.onStatus?.('alert', 'Voice strike');
          callbacks.onViolation({
            eventType: 'VOICE_DETECTED',
            severity: 'high',
            details,
          });
        } else if (heldMs >= WARN_AFTER_MS || wordsHeard) {
          const secsLeft = Math.max(1, Math.ceil((STRIKE_AFTER_MS - heldMs) / 1000));
          callbacks.onWarning?.({
            message: wordsHeard
              ? `Warning: Speaking detected ("${lastTranscript.slice(0, 32)}") — stay silent.`
              : 'Warning: Whispering or voice detected — please remain silent.',
            secondsLeft: secsLeft,
          });
          callbacks.onStatus?.('speaking', 'Voice warning');
        } else {
          callbacks.onStatus?.('speaking', 'Checking audio');
        }
      } else {
        voiceStartedAt = null;
        callbacks.onWarning?.(null);
        // Adapt ambient baseline smoothly to ignore steady room/fan noise
        ambientFloor = ambientFloor * 0.96 + speech * 0.04;
        callbacks.onStatus?.('ok', 'Mic OK');
      }
    }, CHECK_INTERVAL_MS);
  } catch {
    callbacks.onStatus?.('unavailable', 'Mic unavailable');
  }

  // --- Layer 2: Optional Web Speech API (detects actual spoken words in mr-IN / hi-IN / en-IN) ---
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
        // Require at least 3 characters so stray clicks/breaths don't count as words
        if (cleaned.length >= 3) {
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
        // Silent fallback — Layer 1 remains active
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
      callbacks.onWarning?.(null);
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
