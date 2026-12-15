import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { UploadCloud } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  fetchKycStatus,
  submitKycIdentity,
  verifyKycCode,
  type KycIdType,
} from '@/api/kyc-api';
import { KycShell } from '@/components/kyc/KycShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';
import {
  INTERNATIONAL_ID_OPTIONS,
  NIGERIAN_ID_OPTIONS,
} from './kyc-constants';

type VerificationMethod = 'nigeria' | 'international';

/**
 * KYC Step 2 ("Select Verification Region") matching Figma Screens 2 & 3.
 * Supports Nigerian Identity (BVN or NIN) and International Identity documents,
 * plus optional OTP challenge verification before biometric liveness.
 */
export function IdentityVerificationPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const savedRegion: VerificationMethod =
    user?.countryCode === 'NG' || !user?.countryCode
      ? 'nigeria'
      : 'international';

  const [method, setMethod] = useState<VerificationMethod>(savedRegion);
  const [idType, setIdType] = useState<KycIdType>(
    savedRegion === 'nigeria' ? 'bvn' : 'drivers_license',
  );
  const [idNumber, setIdNumber] = useState('');
  const [legalName, setLegalName] = useState(
    () => `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim(),
  );
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [pendingVerificationId, setPendingVerificationId] = useState<
    string | null
  >(null);
  const [resumableVerification, setResumableVerification] = useState<{
    id: string;
    idType: KycIdType;
  } | null>(null);
  const [challengeMessage, setChallengeMessage] = useState<string | null>(null);
  const [challengeCode, setChallengeCode] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function checkExistingKyc() {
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

        if (
          status.latestVerification &&
          status.latestVerification.status === 'in_progress' &&
          status.latestVerification.livenessStatus === 'pending'
        ) {
          setResumableVerification({
            id: status.latestVerification.id,
            idType: status.latestVerification.idType,
          });
        }
      } catch {
        // Non-blocking pre-check; user can still submit fresh identity details.
      }
    }

    void checkExistingKyc();
    return () => {
      active = false;
    };
  }, [navigate]);

  const isRegionMismatch =
    Boolean(user?.countryCode) &&
    ((user?.countryCode === 'NG' && method === 'international') ||
      (user?.countryCode !== 'NG' && method === 'nigeria'));

  function handleMethodChange(nextMethod: VerificationMethod) {
    setMethod(nextMethod);
    setErrorMessage(null);
    setIdNumber('');
    setPendingVerificationId(null);
    setChallengeMessage(null);
    setIdType(nextMethod === 'nigeria' ? 'bvn' : 'drivers_license');
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setUploadedFileName(file ? file.name : null);
  }

  async function handleIdentitySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!user?.countryCode || !user?.phoneNumber) {
      navigate('/onboarding/profile', { replace: true });
      return;
    }

    if (isRegionMismatch) {
      setErrorMessage(
        `Your saved residence country is ${user.countryCode}. Update Profile Basics first to switch verification region.`,
      );
      return;
    }

    const trimmedNumber = idNumber.trim();
    if (method === 'nigeria') {
      if (!/^\d{11}$/.test(trimmedNumber)) {
        setErrorMessage(
          `Please enter a valid 11-digit ${idType.toUpperCase()}.`,
        );
        return;
      }
    } else {
      if (trimmedNumber.length < 5) {
        setErrorMessage('Please enter your government document ID number.');
        return;
      }
      if (!legalName.trim() || !dateOfBirth || !residentialAddress.trim()) {
        setErrorMessage(
          'Legal name, date of birth, and residential address are required.',
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const response = await submitKycIdentity(
        method === 'nigeria'
          ? { idType, idNumber: trimmedNumber }
          : {
            idType,
            idNumber: trimmedNumber,
            legalName: legalName.trim(),
            dateOfBirth,
            residentialAddress: residentialAddress.trim(),
          },
      );

      if (response.verification.status === 'rejected') {
        setErrorMessage(
          response.verification.actionRequiredReason ??
          'Identity details could not be verified. Please double-check and try again.',
        );
        return;
      }

      if (response.challengeRequired) {
        setPendingVerificationId(response.verification.id);
        setChallengeMessage(
          response.challengeMessage ??
          'Enter the verification code sent by the provider.',
        );
        return;
      }

      navigate('/onboarding/kyc/liveness', {
        state: {
          verificationId: response.verification.id,
          idType,
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to submit your identity details.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleChallengeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingVerificationId) {
      return;
    }

    setErrorMessage(null);
    if (challengeCode.trim().length < 4) {
      setErrorMessage('Please enter the verification code.');
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyKycCode({
        verificationId: pendingVerificationId,
        code: challengeCode.trim(),
      });
      navigate('/onboarding/kyc/liveness', {
        state: {
          verificationId: pendingVerificationId,
          idType,
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Invalid verification code.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const activeIdOptions =
    method === 'nigeria' ? NIGERIAN_ID_OPTIONS : INTERNATIONAL_ID_OPTIONS;

  return (
    <KycShell currentStep={2} backTo="/onboarding/profile">
      <div className="flex flex-1 flex-col justify-between gap-6">
        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Select Verification Region
            </h2>
            <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
              Provide government identification credentials corresponding to your
              country.
            </p>
          </div>

          {resumableVerification && !pendingVerificationId ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-[14px] text-slate-700">
              <span>Identity submitted. Finish your face liveness check.</span>
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  navigate('/onboarding/kyc/liveness', {
                    state: {
                      verificationId: resumableVerification.id,
                      idType: resumableVerification.idType,
                    },
                  })
                }
                className="shrink-0 bg-[#33A7F5] text-white hover:bg-[#2396e3]"
              >
                Resume
              </Button>
            </div>
          ) : null}

          {pendingVerificationId ? (
            <form
              id="kyc-challenge-form"
              onSubmit={handleChallengeSubmit}
              className="space-y-4"
              noValidate
            >
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-[14px] text-slate-700">
                {challengeMessage}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="kyc-challenge-code"
                  className="text-[14px] text-slate-700"
                >
                  Verification Code
                </Label>
                <Input
                  id="kyc-challenge-code"
                  placeholder="Enter provider verification code"
                  value={challengeCode}
                  onChange={(event) => setChallengeCode(event.target.value)}
                  className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
                  required
                />
              </div>
            </form>
          ) : (
            <form
              id="kyc-identity-form"
              onSubmit={handleIdentitySubmit}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="kyc-method" className="text-[14px] text-slate-700">
                  Identity Verification Method
                </Label>
                <select
                  id="kyc-method"
                  value={method}
                  onChange={(event) =>
                    handleMethodChange(event.target.value as VerificationMethod)
                  }
                  className="flex h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
                >
                  <option value="nigeria">Nigerian Identity</option>
                  <option value="international">International Identity</option>
                </select>
              </div>

              {isRegionMismatch ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[14px] text-amber-800">
                  Your saved residence country ({user?.countryCode}) uses{' '}
                  <strong>
                    {user?.countryCode === 'NG'
                      ? 'Nigerian Identity'
                      : 'International Identity'}
                  </strong>
                  .{' '}
                  <Link
                    to="/onboarding/profile"
                    className="font-semibold text-[#33A7F5] underline"
                  >
                    Change country in Profile Basics
                  </Link>
                  .
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="kyc-id-type" className="text-[14px] text-slate-700">
                  {method === 'nigeria' ? 'Credential Type' : 'Document Type'}
                </Label>
                <select
                  id="kyc-id-type"
                  value={idType}
                  onChange={(event) =>
                    setIdType(event.target.value as KycIdType)
                  }
                  className="flex h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-[14px] text-slate-900 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
                >
                  {activeIdOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {method === 'nigeria' ? (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="kyc-ng-number"
                    className="text-[14px] text-slate-700"
                  >
                    {idType.toUpperCase()}
                  </Label>
                  <Input
                    id="kyc-ng-number"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="e.g., 22234918239"
                    value={idNumber}
                    onChange={(event) => setIdNumber(event.target.value)}
                    className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] text-slate-900 placeholder:text-slate-400 focus-visible:bg-white"
                    required
                  />
                  {idType === 'bvn' ? (
                    <p className="text-[14px] text-slate-500">
                      Don&apos;t know your BVN?{' '}
                      <span className="font-medium text-[#33A7F5]">
                        Dial *565*0#
                      </span>
                    </p>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="kyc-intl-number"
                      className="text-[14px] text-slate-700"
                    >
                      Document Number
                    </Label>
                    <Input
                      id="kyc-intl-number"
                      placeholder="Enter document ID number"
                      value={idNumber}
                      onChange={(event) => setIdNumber(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="kyc-legal-name"
                      className="text-[14px] text-slate-700"
                    >
                      Full Legal Name
                    </Label>
                    <Input
                      id="kyc-legal-name"
                      placeholder="Full name on document"
                      value={legalName}
                      onChange={(event) => setLegalName(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="kyc-dob" className="text-[14px] text-slate-700">
                      Date of Birth
                    </Label>
                    <Input
                      id="kyc-dob"
                      type="date"
                      value={dateOfBirth}
                      onChange={(event) => setDateOfBirth(event.target.value)}
                      className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="kyc-address"
                      className="text-[14px] text-slate-700"
                    >
                      Residential Address
                    </Label>
                    <Input
                      id="kyc-address"
                      placeholder="Street, city, postal code"
                      value={residentialAddress}
                      onChange={(event) =>
                        setResidentialAddress(event.target.value)
                      }
                      className="h-12 rounded-xl border-slate-200 bg-slate-50/70 text-[14px] focus-visible:bg-white"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="kyc-file-upload" className="text-[14px] text-slate-700">
                      File Upload
                    </Label>
                    <label
                      htmlFor="kyc-file-upload"
                      className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-sky-200 bg-sky-50/70 px-4 py-6 text-center transition-colors hover:bg-sky-50"
                    >
                      <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[14px] font-medium text-slate-700 shadow-xs">
                        <UploadCloud className="size-4 text-[#33A7F5]" />
                        {uploadedFileName ? 'Replace file' : 'Upload file'}
                      </span>
                      {uploadedFileName ? (
                        <span className="text-[14px] font-medium text-slate-700">
                          {uploadedFileName}
                        </span>
                      ) : null}
                      <input
                        id="kyc-file-upload"
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </>
              )}
            </form>
          )}

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}
        </div>

        <Button
          type="submit"
          form={pendingVerificationId ? 'kyc-challenge-form' : 'kyc-identity-form'}
          disabled={isSubmitting}
          className="h-12 w-full rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
        >
          {isSubmitting
            ? 'Verifying...'
            : pendingVerificationId
              ? 'Verify Code'
              : 'Continue'}
        </Button>
      </div>
    </KycShell>
  );
}
