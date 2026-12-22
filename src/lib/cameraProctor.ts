/**
 * On-device Camera Proctoring Engine for ProctorPulse.
 * Runs 100% locally in the browser using @mediapipe/tasks-vision:
 * - FaceLandmarker: face missing, multiple faces, looking away / down
 * - ObjectDetector (efficientdet_lite0): cell phone / book detection
 *
 * Lazy-loaded ONLY when an instructor enables `camera_proctoring` on a quiz.
 */

export type CameraStatus = 'idle' | 'loading' | 'ok' | 'warning' | 'alert' | 'error';

export type CameraViolationEvent =
  | 'PHONE_DETECTED'
  | 'MULTIPLE_FACES'
  | 'FACE_MISSING'
  | 'GAZE_AWAY'
  | 'EYE_GAZE_AWAY'
  | 'CAMERA_STOPPED';

export interface CameraViolationPayload {
  eventType: CameraViolationEvent;
  severity: 'medium' | 'high' | 'critical';
  details: string;
  snapshotData: string;
}

export interface CameraProctorCallbacks {
  onStatus?: (status: CameraStatus, message: string) => void;
  onViolation: (payload: CameraViolationPayload) => void;
}

const CHECK_INTERVAL_MS = 1200;
const COOLDOWN_MS = 12000;
const FACE_MISSING_MS = 4000;
const MULTI_FACE_MS = 2400;
const GAZE_AWAY_MS = 3500;
const EYE_GAZE_AWAY_MS = 3200;
const PHONE_DETECT_MS = 1000;
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const OBJECT_MODEL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';

export function captureVideoSnapshot(video: HTMLVideoElement | null): string {
  if (!video || video.readyState < 2 || !video.videoWidth) return '';
  try {
    const w = 240;
    const h = Math.round((video.videoHeight / video.videoWidth) * w) || 180;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.58);
    return dataUrl.length < 85000 ? dataUrl : '';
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
      width: { ideal: 320, max: 640 },
      height: { ideal: 240, max: 480 },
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

  if (yawOffset > 0.24) {
    return { away: true, reason: 'Head turned away from screen' };
  }
  if (pitchOffset > 0.24) {
    return { away: true, reason: 'Looking down (possible book or second device)' };
  }
  return { away: false, reason: '' };
}

/**
 * Coarse iris-based eye-gaze estimation using MediaPipe FaceLandmarker iris centers
 * (indices 468 = left iris center, 473 = right iris center) relative to eye corners/lids.
 * Works even when the student keeps their head still and moves only their eyes.
 */
function isEyeGazeAway(landmarks: Landmark[]): { away: boolean; reason: string } {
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

  if (avgHoriz < 0.28 || avgHoriz > 0.72) {
    return { away: true, reason: 'Eyes repeatedly looking off-screen horizontally' };
  }
  if (avgVert > 0.78) {
    return { away: true, reason: 'Eyes looking down away from screen' };
  }
  return { away: false, reason: '' };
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
    CAMERA_STOPPED: null,
  };
  const lastFired: Record<CameraViolationEvent, number> = {
    PHONE_DETECTED: 0,
    MULTIPLE_FACES: 0,
    FACE_MISSING: 0,
    GAZE_AWAY: 0,
    EYE_GAZE_AWAY: 0,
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
            minFaceDetectionConfidence: 0.5,
            minFacePresenceConfidence: 0.5,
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
            scoreThreshold: 0.5,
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

  const updateSustained = (
    event: CameraViolationEvent,
    condition: boolean,
    thresholdMs: number,
    severity: 'medium' | 'high' | 'critical',
    details: string,
    now: number
  ): boolean => {
    if (!condition) {
      timers[event] = null;
      return false;
    }
    if (timers[event] === null) {
      timers[event] = now;
      return false;
    }
    if (now - timers[event]! >= thresholdMs && now - lastFired[event] >= COOLDOWN_MS) {
      lastFired[event] = now;
      timers[event] = null;
      callbacks.onViolation({
        eventType: event,
        severity,
        details,
        snapshotData: captureVideoSnapshot(video),
      });
      return true;
    }
    return false;
  };

  let tickCount = 0;

  const tick = () => {
    if (stopped || runningCheck || document.hidden || video.readyState < 2) return;
    runningCheck = true;
    tickCount += 1;
    const now = Date.now();
    const ts = performance.now();

    try {
      let warningMsg = '';
      let firedAlert = false;

      // 1. Face / Multi-face / Head-pose check
      if (faceLandmarker) {
        const result = faceLandmarker.detectForVideo(video, ts);
        const faces = result?.faceLandmarks || [];
        if (faces.length === 0) {
          warningMsg = 'Face not visible';
          if (
            updateSustained(
              'FACE_MISSING',
              true,
              FACE_MISSING_MS,
              'medium',
              'Student face missing from camera frame',
              now
            )
          ) {
            firedAlert = true;
          }
          timers.MULTIPLE_FACES = null;
          timers.GAZE_AWAY = null;
        } else if (faces.length >= 2) {
          warningMsg = `${faces.length} people in frame`;
          if (
            updateSustained(
              'MULTIPLE_FACES',
              true,
              MULTI_FACE_MS,
              'high',
              `Multiple faces (${faces.length}) detected in camera frame`,
              now
            )
          ) {
            firedAlert = true;
          }
          timers.FACE_MISSING = null;
          timers.GAZE_AWAY = null;
        } else {
          timers.FACE_MISSING = null;
          timers.MULTIPLE_FACES = null;
          const pose = isHeadTurnedAway(faces[0]);
          const eye = isEyeGazeAway(faces[0]);
          if (pose.away) {
            warningMsg = 'Look at screen';
            timers.EYE_GAZE_AWAY = null;
            if (updateSustained('GAZE_AWAY', true, GAZE_AWAY_MS, 'medium', pose.reason, now)) {
              firedAlert = true;
            }
          } else if (eye.away) {
            warningMsg = 'Eyes off screen';
            timers.GAZE_AWAY = null;
            if (updateSustained('EYE_GAZE_AWAY', true, EYE_GAZE_AWAY_MS, 'medium', eye.reason, now)) {
              firedAlert = true;
            }
          } else {
            timers.GAZE_AWAY = null;
            timers.EYE_GAZE_AWAY = null;
          }
        }
      }

      // 2. Cell phone / book detection (every other tick to save battery/CPU)
      if (objectDetector && tickCount % 2 === 0) {
        const detResult = objectDetector.detectForVideo(video, ts);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const detections: any[] = detResult?.detections || [];
        const match = detections.find((d) =>
          (d.categories || []).some(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (c: any) =>
              (c.categoryName === 'cell phone' || c.categoryName === 'book') &&
              (c.score ?? 0) >= 0.52
          )
        );
        if (match) {
          const cat = match.categories[0];
          const label = cat.categoryName === 'book' ? 'Book / notes' : 'Mobile phone';
          warningMsg = `${label} detected`;
          if (
            updateSustained(
              'PHONE_DETECTED',
              true,
              PHONE_DETECT_MS,
              'critical',
              `${label} detected in frame (${Math.round((cat.score ?? 0) * 100)}% confidence)`,
              now
            )
          ) {
            firedAlert = true;
          }
        } else {
          timers.PHONE_DETECTED = null;
        }
      }

      if (firedAlert) {
        callbacks.onStatus?.('alert', warningMsg || 'Violation logged');
      } else if (warningMsg) {
        callbacks.onStatus?.('warning', warningMsg);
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
