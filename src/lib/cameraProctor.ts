/**
 * On-device Camera Proctoring Engine for ProctorPulse.
 * Runs 100% locally in the browser using @mediapipe/tasks-vision:
 * - FaceLandmarker: face missing, multiple faces, head movement, pupil/iris movement, lip movement
 * - ObjectDetector (efficientdet_lite0): cell phone / book in hand or in front of camera
 *
 * Uses a two-stage Warn -> Strike flow so students are warned BEFORE a strike is logged.
 * Lazy-loaded ONLY when an instructor enables `camera_proctoring` on a quiz.
 */

export type CameraStatus = 'idle' | 'loading' | 'ok' | 'warning' | 'alert' | 'error';

export type CameraViolationEvent =
  | 'PHONE_DETECTED'
  | 'MULTIPLE_FACES'
  | 'FACE_MISSING'
  | 'GAZE_AWAY'
  | 'EYE_GAZE_AWAY'
  | 'LIP_MOVEMENT'
  | 'CAMERA_STOPPED';

export interface ProctorWarning {
  eventType: CameraViolationEvent | 'VOICE_DETECTED';
  message: string;
  secondsLeft: number;
}

export interface CameraViolationPayload {
  eventType: CameraViolationEvent;
  severity: 'medium' | 'high' | 'critical';
  details: string;
  snapshotData: string;
}

export interface CameraProctorCallbacks {
  onStatus?: (status: CameraStatus, message: string) => void;
  onWarning?: (warning: ProctorWarning | null) => void;
  onLipState?: (moving: boolean) => void;
  onViolation: (payload: CameraViolationPayload) => void;
}

const CHECK_INTERVAL_MS = 900;
const COOLDOWN_MS = 14000;

const THRESHOLDS: Record<
  Exclude<CameraViolationEvent, 'CAMERA_STOPPED'>,
  { warnMs: number; strikeMs: number; severity: 'medium' | 'high' | 'critical'; warnText: string }
> = {
  FACE_MISSING: {
    warnMs: 1800,
    strikeMs: 5800,
    severity: 'medium',
    warnText: 'Warning: Face not visible — stay in front of the camera.',
  },
  MULTIPLE_FACES: {
    warnMs: 1000,
    strikeMs: 4200,
    severity: 'high',
    warnText: 'Warning: Multiple people detected in frame.',
  },
  GAZE_AWAY: {
    warnMs: 1600,
    strikeMs: 5000,
    severity: 'medium',
    warnText: 'Warning: Keep your head facing the screen.',
  },
  EYE_GAZE_AWAY: {
    warnMs: 1600,
    strikeMs: 4800,
    severity: 'medium',
    warnText: 'Warning: Pupil gaze off-screen — keep your eyes on the quiz.',
  },
  LIP_MOVEMENT: {
    warnMs: 1800,
    strikeMs: 5200,
    severity: 'medium',
    warnText: 'Warning: Lip movement detected — avoid whispering or reading aloud.',
  },
  PHONE_DETECTED: {
    warnMs: 700,
    strikeMs: 3400,
    severity: 'critical',
    warnText: 'Warning: Phone or book detected — remove it immediately.',
  },
};

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const OBJECT_MODEL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';

export function captureVideoSnapshot(video: HTMLVideoElement | null): string {
  if (!video || video.readyState < 2 || !video.videoWidth) return '';
  try {
    const w = Math.min(640, Math.max(480, video.videoWidth));
    const h = Math.round((video.videoHeight / video.videoWidth) * w) || 360;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, 0, 0, w, h);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    if (dataUrl.length >= 175000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    }
    return dataUrl.length < 175000 ? dataUrl : '';
  } catch {
    return '';
  }
}

export async function requestCameraStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera API is not supported in this browser.');
  }
  return navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: 'user',
      width: { ideal: 640, max: 1280 },
      height: { ideal: 480, max: 720 },
    },
    audio: false,
  });
}

export function stopCameraStream(stream: MediaStream | null): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((t) => t.stop());
  } catch {
    // ignore
  }
}

interface Landmark {
  x: number;
  y: number;
  z: number;
}

function isHeadTurnedAway(landmarks: Landmark[]): { away: boolean; reason: string } {
  if (!landmarks || landmarks.length < 455) return { away: false, reason: '' };
  const nose = landmarks[1];
  const leftCheek = landmarks[234];
  const rightCheek = landmarks[454];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  if (!nose || !leftCheek || !rightCheek || !forehead || !chin) {
    return { away: false, reason: '' };
  }

  const faceWidth = Math.max(0.05, Math.abs(rightCheek.x - leftCheek.x));
  const midX = (leftCheek.x + rightCheek.x) / 2;
  const yawOffset = Math.abs(nose.x - midX) / faceWidth;

  const faceHeight = Math.max(0.05, Math.abs(chin.y - forehead.y));
  const midY = (forehead.y + chin.y) / 2;
  const pitchOffset = (nose.y - midY) / faceHeight;

  if (yawOffset > 0.22) {
    return { away: true, reason: 'Head turned away from screen' };
  }
  if (pitchOffset > 0.22) {
    return { away: true, reason: 'Head tilted down (possible book or second device)' };
  }
  return { away: false, reason: '' };
}

/**
 * Coarse pupil/iris-based gaze tracking using MediaPipe FaceLandmarker iris centers
 * (468 = left iris, 473 = right iris) relative to eye corners and eyelids.
 */
function isPupilGazeAway(landmarks: Landmark[]): { away: boolean; reason: string } {
  if (!landmarks || landmarks.length < 474) return { away: false, reason: '' };

  const lIris = landmarks[468];
  const lOuter = landmarks[33];
  const lInner = landmarks[133];
  const lTop = landmarks[159];
  const lBottom = landmarks[145];

  const rIris = landmarks[473];
  const rInner = landmarks[362];
  const rOuter = landmarks[263];
  const rTop = landmarks[386];
  const rBottom = landmarks[374];

  if (!lIris || !lOuter || !lInner || !rIris || !rInner || !rOuter || !lTop || !lBottom || !rTop || !rBottom) {
    return { away: false, reason: '' };
  }

  const lWidth = Math.max(0.01, Math.abs(lInner.x - lOuter.x));
  const rWidth = Math.max(0.01, Math.abs(rOuter.x - rInner.x));
  const lHoriz = (lIris.x - Math.min(lOuter.x, lInner.x)) / lWidth;
  const rHoriz = (rIris.x - Math.min(rInner.x, rOuter.x)) / rWidth;
  const avgHoriz = (lHoriz + rHoriz) / 2;

  const lHeight = Math.max(0.005, Math.abs(lBottom.y - lTop.y));
  const rHeight = Math.max(0.005, Math.abs(rBottom.y - rTop.y));
  const lVert = (lIris.y - Math.min(lTop.y, lBottom.y)) / lHeight;
  const rVert = (rIris.y - Math.min(rTop.y, rBottom.y)) / rHeight;
  const avgVert = (lVert + rVert) / 2;

  if (avgHoriz < 0.3 || avgHoriz > 0.7) {
    return { away: true, reason: 'Pupil movement off-screen (looking left/right)' };
  }
  if (avgVert > 0.76) {
    return { away: true, reason: 'Pupil movement downward away from screen' };
  }
  return { away: false, reason: '' };
}

/**
 * Computes inner-lip Mouth Aspect Ratio (MAR) using landmarks 13 (top), 14 (bottom),
 * 78 (left corner), 308 (right corner).
 */
function getMouthAspectRatio(landmarks: Landmark[]): number | null {
  if (!landmarks || landmarks.length < 309) return null;
  const top = landmarks[13];
  const bottom = landmarks[14];
  const left = landmarks[78];
  const right = landmarks[308];
  if (!top || !bottom || !left || !right) return null;
  const width = Math.max(0.02, Math.hypot(right.x - left.x, right.y - left.y));
  const height = Math.hypot(bottom.x - top.x, bottom.y - top.y);
  return height / width;
}

export interface CameraProctorHandle {
  stop: () => void;
}

export async function startCameraProctor(
  video: HTMLVideoElement,
  stream: MediaStream,
  callbacks: CameraProctorCallbacks
): Promise<CameraProctorHandle> {
  let stopped = false;
  let runningCheck = false;
  let timerId: number | null = null;
  let prevMar: number | null = null;
  let recentLipActivity = 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let faceLandmarker: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let objectDetector: any = null;

  const timers: Record<CameraViolationEvent, number | null> = {
    PHONE_DETECTED: null,
    MULTIPLE_FACES: null,
    FACE_MISSING: null,
    GAZE_AWAY: null,
    EYE_GAZE_AWAY: null,
    LIP_MOVEMENT: null,
    CAMERA_STOPPED: null,
  };
  const lastFired: Record<CameraViolationEvent, number> = {
    PHONE_DETECTED: 0,
    MULTIPLE_FACES: 0,
    FACE_MISSING: 0,
    GAZE_AWAY: 0,
    EYE_GAZE_AWAY: 0,
    LIP_MOVEMENT: 0,
    CAMERA_STOPPED: 0,
  };

  callbacks.onStatus?.('loading', 'Loading AI vision...');

  const videoTrack = stream.getVideoTracks()[0];
  const onTrackEnded = () => {
    if (stopped) return;
    callbacks.onStatus?.('alert', 'Camera disconnected');
    callbacks.onViolation({
      eventType: 'CAMERA_STOPPED',
      severity: 'critical',
      details: 'Camera stream was stopped or disconnected during the exam',
      snapshotData: '',
    });
  };
  videoTrack?.addEventListener('ended', onTrackEnded);

  try {
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN);

    await Promise.allSettled([
      (async () => {
        try {
          faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numFaces: 3,
            minFaceDetectionConfidence: 0.48,
            minFacePresenceConfidence: 0.48,
          });
        } catch {
          faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numFaces: 3,
          });
        }
      })(),
      (async () => {
        try {
          objectDetector = await vision.ObjectDetector.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: OBJECT_MODEL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            scoreThreshold: 0.42,
            categoryAllowlist: ['cell phone', 'book'],
          });
        } catch {
          objectDetector = null;
        }
      })(),
    ]);
  } catch {
    faceLandmarker = null;
    objectDetector = null;
  }

  if (stopped) {
    videoTrack?.removeEventListener('ended', onTrackEnded);
    faceLandmarker?.close?.();
    objectDetector?.close?.();
    return { stop: () => {} };
  }

  if (!faceLandmarker && !objectDetector) {
    callbacks.onStatus?.('error', 'AI models unavailable');
  } else {
    callbacks.onStatus?.('ok', 'Camera OK');
  }

  const evalEvent = (
    event: Exclude<CameraViolationEvent, 'CAMERA_STOPPED'>,
    condition: boolean,
    details: string,
    now: number
  ): { warned: ProctorWarning | null; struck: boolean } => {
    const cfg = THRESHOLDS[event];
    if (!condition) {
      timers[event] = null;
      return { warned: null, struck: false };
    }
    if (timers[event] === null) {
      timers[event] = now;
      return { warned: null, struck: false };
    }
    const elapsed = now - timers[event]!;
    if (elapsed >= cfg.strikeMs && now - lastFired[event] >= COOLDOWN_MS) {
      lastFired[event] = now;
      timers[event] = null;
      callbacks.onViolation({
        eventType: event,
        severity: cfg.severity,
        details,
        snapshotData: captureVideoSnapshot(video),
      });
      return { warned: null, struck: true };
    }
    if (elapsed >= cfg.warnMs) {
      const secs = Math.max(1, Math.ceil((cfg.strikeMs - elapsed) / 1000));
      return {
        warned: { eventType: event, message: cfg.warnText, secondsLeft: secs },
        struck: false,
      };
    }
    return { warned: null, struck: false };
  };

  const tick = () => {
    if (stopped || runningCheck || document.hidden || video.readyState < 2) return;
    runningCheck = true;
    const now = Date.now();
    const ts = performance.now();

    try {
      let activeWarning: ProctorWarning | null = null;
      let firedAlert = false;
      let statusLabel = '';

      // 1. Face / Multi-face / Head / Pupil / Lip detection
      if (faceLandmarker) {
        const result = faceLandmarker.detectForVideo(video, ts);
        const faces = result?.faceLandmarks || [];
        if (faces.length === 0) {
          callbacks.onLipState?.(false);
          prevMar = null;
          statusLabel = 'Face not visible';
          const r = evalEvent('FACE_MISSING', true, 'Student face missing from camera frame', now);
          if (r.struck) firedAlert = true;
          else if (r.warned) activeWarning = r.warned;

          timers.MULTIPLE_FACES = null;
          timers.GAZE_AWAY = null;
          timers.EYE_GAZE_AWAY = null;
          timers.LIP_MOVEMENT = null;
        } else if (faces.length >= 2) {
          callbacks.onLipState?.(false);
          prevMar = null;
          statusLabel = `${faces.length} people in frame`;
          const r = evalEvent(
            'MULTIPLE_FACES',
            true,
            `Multiple faces (${faces.length}) detected in camera frame`,
            now
          );
          if (r.struck) firedAlert = true;
          else if (r.warned) activeWarning = r.warned;

          timers.FACE_MISSING = null;
          timers.GAZE_AWAY = null;
          timers.EYE_GAZE_AWAY = null;
          timers.LIP_MOVEMENT = null;
        } else {
          timers.FACE_MISSING = null;
          timers.MULTIPLE_FACES = null;

          const lm = faces[0];
          const pose = isHeadTurnedAway(lm);
          const pupil = isPupilGazeAway(lm);

          // Lip movement tracking (MAR openness or frame-to-frame delta)
          const mar = getMouthAspectRatio(lm);
          let lipMoving = false;
          if (mar !== null) {
            const delta = prevMar !== null ? Math.abs(mar - prevMar) : 0;
            prevMar = mar;
            if (mar > 0.14 || delta > 0.045) {
              recentLipActivity = now;
              lipMoving = true;
            }
          }
          const sustainedLip = lipMoving || now - recentLipActivity < 1400;
          callbacks.onLipState?.(sustainedLip);

          if (pose.away) {
            statusLabel = 'Head turned';
            const r = evalEvent('GAZE_AWAY', true, pose.reason, now);
            if (r.struck) firedAlert = true;
            else if (r.warned) activeWarning = r.warned;
            timers.EYE_GAZE_AWAY = null;
          } else if (pupil.away) {
            statusLabel = 'Eyes off screen';
            timers.GAZE_AWAY = null;
            const r = evalEvent('EYE_GAZE_AWAY', true, pupil.reason, now);
            if (r.struck) firedAlert = true;
            else if (r.warned) activeWarning = r.warned;
          } else {
            timers.GAZE_AWAY = null;
            timers.EYE_GAZE_AWAY = null;
          }

          if (sustainedLip) {
            if (!statusLabel) statusLabel = 'Lip movement';
            const r = evalEvent(
              'LIP_MOVEMENT',
              true,
              'Sustained lip movement detected (possible whispering or speaking)',
              now
            );
            if (r.struck) firedAlert = true;
            else if (!activeWarning && r.warned) activeWarning = r.warned;
          } else {
            timers.LIP_MOVEMENT = null;
          }
        }
      }

      // 2. Phone / Book detection (runs every tick for fast detection)
      if (objectDetector) {
        const detResult = objectDetector.detectForVideo(video, ts);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const detections: any[] = detResult?.detections || [];
        const match = detections.find((d) =>
          (d.categories || []).some(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (c: any) =>
              (c.categoryName === 'cell phone' || c.categoryName === 'book') &&
              (c.score ?? 0) >= 0.42
          )
        );
        if (match) {
          const cat = match.categories[0];
          const label = cat.categoryName === 'book' ? 'Book / notes' : 'Mobile phone';
          statusLabel = `${label} detected`;
          const r = evalEvent(
            'PHONE_DETECTED',
            true,
            `${label} detected in frame (${Math.round((cat.score ?? 0) * 100)}% confidence)`,
            now
          );
          if (r.struck) firedAlert = true;
          else if (r.warned) activeWarning = r.warned; // highest priority warning
        } else {
          timers.PHONE_DETECTED = null;
        }
      }

      callbacks.onWarning?.(activeWarning);

      if (firedAlert) {
        callbacks.onStatus?.('alert', statusLabel || 'Strike logged');
      } else if (activeWarning || statusLabel) {
        callbacks.onStatus?.('warning', statusLabel || 'Warning');
      } else {
        callbacks.onStatus?.('ok', 'Camera OK');
      }
    } catch {
      // ignore transient frame errors
    } finally {
      runningCheck = false;
    }
  };

  timerId = window.setInterval(tick, CHECK_INTERVAL_MS);

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (timerId !== null) window.clearInterval(timerId);
      videoTrack?.removeEventListener('ended', onTrackEnded);
      callbacks.onWarning?.(null);
      callbacks.onLipState?.(false);
      try {
        faceLandmarker?.close?.();
        objectDetector?.close?.();
      } catch {
        // ignore
      }
      faceLandmarker = null;
      objectDetector = null;
    },
  };
}
