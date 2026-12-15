import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Upload, UserRound } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  fetchKycStatus,
  submitKycLiveness,
  type KycIdType,
} from '@/api/kyc-api';
import { KycShell } from '@/components/kyc/KycShell';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/useAuth';

interface LivenessLocationState {
  verificationId?: string;
  idType?: KycIdType;
}

/**
 * KYC Step 3 ("Checking your Face") matching Figma Screen 4.
 * Opens the front camera when permitted (with a graceful sandbox fallback)
 * and submits liveness confirmation via `POST /api/v1/kyc/liveness`.
 */
export function BiometricsLivenessPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const state = (location.state as LivenessLocationState | null) ?? {};

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [verificationId, setVerificationId] = useState<string | null>(
    state.verificationId ?? null,
  );
  const [idType, setIdType] = useState<KycIdType | undefined>(state.idType);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
  const [uploadedSelfie, setUploadedSelfie] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Restore active verificationId from `/api/v1/kyc/status` if the user refreshed.
  useEffect(() => {
    if (verificationId) {
      return;
    }

    let active = true;
    async function loadPendingVerification() {
      try {
        const status = await fetchKycStatus();
        if (!active) {
          return;
        }
        if (status.kycStatus === 'approved') {
          navigate('/onboarding/kyc/success', {
            replace: true,
            state: { idType: status.latestVerification?.idType },
          });
          return;
        }
        if (status.latestVerification) {
          setVerificationId(status.latestVerification.id);
          setIdType(status.latestVerification.idType);
        }
      } catch {
        // Leave null; submit handler will prompt returning to Step 2.
      }
    }

    void loadPendingVerification();
    return () => {
      active = false;
    };
  }, [navigate, verificationId]);

  // Request optional front-camera preview and stop tracks cleanly on unmount.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let mounted = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (mounted) {
          setCameraUnavailable(true);
        }
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
        if (!mounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setCameraReady(true);
        }
      } catch {
        if (mounted) {
          setCameraUnavailable(true);
        }
      }
    }

    void startCamera();
    return () => {
      mounted = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function captureVideoFrame(): string | null {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const maxWidth = 480;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      return null;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  function resizeImageFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read selected photo.'));
      reader.onload = () => {
        const resultUrl =
          typeof reader.result === 'string' ? reader.result : '';
        if (!resultUrl) {
          reject(new Error('Selected photo is empty.'));
          return;
        }

        const img = new Image();
        img.onerror = () => reject(new Error('Invalid selfie image format.'));
        img.onload = () => {
          const maxWidth = 480;
          const scale = Math.min(1, maxWidth / (img.width || maxWidth));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const context = canvas.getContext('2d');
          if (!context) {
            resolve(resultUrl);
            return;
          }
          context.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = resultUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setErrorMessage(null);
    try {
      const resized = await resizeImageFile(file);
      setUploadedSelfie(resized);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load the selected selfie image.',
      );
    }
  }

  async function handleTakeShot() {
    setErrorMessage(null);

    if (!verificationId) {
      setErrorMessage(
        'No active identity submission found. Please submit your ID details first.',
      );
      return;
    }

    const captureToken =
      uploadedSelfie ?? (cameraReady ? captureVideoFrame() : null);
    if (!captureToken) {
      setErrorMessage(
        'Please enable camera access or upload a clear selfie photo before continuing.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitKycLiveness({
        verificationId,
        captureToken,
      });

      await refreshUser();

      if (result.kycStatus === 'approved') {
        navigate('/onboarding/kyc/success', {
          replace: true,
          state: { idType },
        });
        return;
      }

      setErrorMessage(
        result.actionRequiredReason ??
        `Current KYC status: ${result.kycStatus.replace('_', ' ')}.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to complete biometric liveness check.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <KycShell currentStep={3} title="" backTo="/onboarding/kyc">
      <div className="flex flex-1 flex-col justify-between gap-6">
        <div className="hidden text-left md:block">
          <h2 className="text-[28px] font-medium leading-tight tracking-tight text-[#171918]">
            Biometric Liveness Verification
          </h2>
          <p className="mt-1.5 text-[18px] leading-[25px] text-[#475467]">
            Ensure you are in good lighting. Look directly into the camera frame.
          </p>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="w-full md:flex md:min-h-[340px] md:items-center md:justify-center md:rounded-2xl md:border md:border-slate-200 md:bg-[#F4F5F7] md:p-6">
            <div
              className={`relative mx-auto flex h-72 w-56 items-center justify-center overflow-hidden rounded-[999px] bg-slate-100 p-1.5 md:size-64 ${
                cameraReady || uploadedSelfie
                  ? 'border-[3px] border-[#16A34A]'
                  : 'border-2 border-dashed border-[#33A7F5]'
              }`}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={
                  cameraReady && !uploadedSelfie
                    ? 'size-full rounded-[999px] object-cover'
                    : 'hidden'
                }
              />

              {uploadedSelfie ? (
                <img
                  src={uploadedSelfie}
                  alt="Selfie preview"
                  className="size-full rounded-[999px] object-cover"
                />
              ) : !cameraReady ? (
                <div className="flex size-full flex-col items-center justify-center gap-2 rounded-[999px] bg-gradient-to-b from-slate-100 to-slate-200/80 px-4 text-slate-500">
                  <UserRound className="size-16 text-slate-400" />
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Camera className="size-3.5 text-[#33A7F5]" />
                    {cameraUnavailable
                      ? 'Camera unavailable — upload selfie below'
                      : 'Initializing camera...'}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="user"
            aria-label="Upload or capture selfie photo"
            onChange={handleFileChange}
            className="sr-only"
          />

          <p className="mt-4 hidden text-[14px] font-medium text-[#171918] md:block">
            Position your face inside the oval
          </p>

          <h2 className="mt-7 text-xl font-bold tracking-tight text-slate-900 md:hidden">
            Checking your Face
          </h2>
          <p className="mt-1.5 max-w-xs text-[14px] leading-relaxed text-slate-500 md:hidden">
            Keep your face within the frame and follow the instructions.
          </p>
        </div>

        <div className="w-full space-y-3">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          <Button
            type="button"
            disabled={isSubmitting}
            onClick={handleTakeShot}
            className="h-12 w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3] md:h-[60px]"
          >
            {isSubmitting
              ? 'Verifying Face...'
              : uploadedSelfie
                ? 'Verify Uploaded Selfie'
                : 'Take Shot'}
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => fileInputRef.current?.click()}
            className="h-11 w-full rounded-[12px] border-slate-200 bg-white text-[16px] font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="mr-2 size-4" />
            {uploadedSelfie ? 'Choose Different Selfie' : 'Upload Selfie Photo'}
          </Button>
        </div>
      </div>
    </KycShell>
  );
}
