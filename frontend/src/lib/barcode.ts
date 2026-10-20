// Lecture de codes-barres alimentaires (EAN-13, EAN-8, UPC) avec la caméra arrière.
// Point unique à remplacer par le plugin natif (@capacitor-mlkit/barcode-scanning) dans l'appli mobile.
// - BarcodeDetector quand le navigateur l'a (Chrome Android) ;
// - sinon @zxing/browser (Safari iOS, Firefox…), chargé seulement à la demande.

export type ScanErrorCode = 'insecure' | 'unsupported' | 'denied' | 'no-camera' | 'unknown';

export class ScanError extends Error {
  constructor(public code: ScanErrorCode) {
    super(code);
  }
}

// API BarcodeDetector (pas encore dans les types DOM de TypeScript)
type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = { detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = {
  new (options: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats: () => Promise<string[]>;
};

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const VIDEO: MediaTrackConstraints = { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };

function toScanError(err: unknown): ScanError {
  const name = (err as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return new ScanError('denied');
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new ScanError('no-camera');
  return new ScanError('unknown');
}

// Démarre la caméra dans `video` et appelle `onCode` au premier code lu. Renvoie la fonction d'arrêt
// (à appeler au démontage : elle coupe la caméra). Lève une ScanError si la caméra est inaccessible.
export async function startBarcodeScan(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  if (!window.isSecureContext) throw new ScanError('insecure');
  if (!navigator.mediaDevices?.getUserMedia) throw new ScanError('unsupported');

  const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  const nativeFormats = Detector ? await Detector.getSupportedFormats().catch(() => []) : [];
  if (Detector && FORMATS.some((f) => nativeFormats.includes(f))) return startNative(video, new Detector({ formats: FORMATS.filter((f) => nativeFormats.includes(f)) }), onCode);
  return startZxing(video, onCode);
}

async function startNative(video: HTMLVideoElement, detector: BarcodeDetectorLike, onCode: (code: string) => void) {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO, audio: false });
  } catch (err) {
    throw toScanError(err);
  }
  video.srcObject = stream;
  await video.play().catch(() => undefined);

  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      const found = await detector.detect(video).catch(() => []);
      if (!stopped && found[0]?.rawValue) {
        onCode(found[0].rawValue);
        return;
      }
    }
    timer = setTimeout(tick, 150);
  };
  tick();

  return () => {
    stopped = true;
    clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
}

async function startZxing(video: HTMLVideoElement, onCode: (code: string) => void) {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]]]);
  const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });

  let done = false;
  try {
    const controls = await reader.decodeFromConstraints({ video: VIDEO, audio: false }, video, (result) => {
      if (done || !result) return;
      done = true;
      onCode(result.getText());
    });
    return () => controls.stop();
  } catch (err) {
    throw toScanError(err);
  }
}

// Code EAN/UPC plausible (8 à 14 chiffres), pour la saisie manuelle
export const isBarcode = (value: string) => /^\d{8,14}$/.test(value.replace(/\s/g, ''));
