import { useEffect, useRef, useState } from 'react';
import { Camera, UserRound } from 'lucide-react';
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
  const [verificationId, setVerificationId] = useState<string | null>(
    state.verificationId ?? null,
  );
  const [idType, setIdType] = useState<KycIdType | undefined>(state.idType);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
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

  async function handleTakeShot() {
    setErrorMessage(null);

    if (!verificationId) {
      setErrorMessage(
        'No active identity submission found. Please submit your ID details first.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const captureToken = `${cameraReady ? 'camera' : 'sandbox'}_liveness_${Date.now()}`;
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
    <KycShell title="" backTo="/onboarding/kyc">
      <div className="flex flex-1 flex-col items-center justify-between gap-6">
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="relative flex h-72 w-56 items-center justify-center overflow-hidden rounded-[999px] border-2 border-dashed border-[#33A7F5] bg-slate-100 p-1.5">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={
                cameraReady
                  ? 'size-full rounded-[999px] object-cover'
                  : 'hidden'
              }
            />

            {!cameraReady ? (
              <div className="flex size-full flex-col items-center justify-center gap-2 rounded-[999px] bg-gradient-to-b from-slate-100 to-slate-200/80 px-4 text-slate-500">
                <UserRound className="size-16 text-slate-400" />
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Camera className="size-3.5 text-[#33A7F5]" />
                  {cameraUnavailable
                    ? 'Camera preview unavailable — sandbox capture ready'
                    : 'Initializing camera...'}
                </span>
              </div>
            ) : null}
          </div>

          <h2 className="mt-7 text-xl font-bold tracking-tight text-slate-900">
            Checking your Face
          </h2>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">
            Keep your face within the frame and follow the instructions.
          </p>
        </div>

        <div className="w-full space-y-3">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          <Button
            type="button"
            disabled={isSubmitting}
            onClick={handleTakeShot}
            className="h-12 w-full rounded-xl bg-[#33A7F5] text-sm font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            {isSubmitting ? 'Verifying Face...' : 'Take Shot'}
          </Button>
        </div>
      </div>
    </KycShell>
  );
}
