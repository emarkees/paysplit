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
import { OtpCodeInput } from '@/components/onboarding/OtpCodeInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';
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
    setIdType(nextMethod === 'nigeria' ? 'bvn' : 'passport');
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
        <div className="space-y-5 md:space-y-6">
          <div>
            <h2 className="text-[20px] font-semibold tracking-tight text-[#171918] md:text-[28px] md:font-medium md:leading-tight">
              Select Verification Region
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[#475467] md:text-[18px] md:leading-[25px]">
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

              <div className="space-y-2 text-center">
                <p className="text-[16px] font-semibold text-slate-900">
                  Verify {idType.toUpperCase()}
                </p>
                <OtpCodeInput
                  value={challengeCode}
                  onChange={setChallengeCode}
                  autoPasteFromClipboard
                />
              </div>
            </form>
          ) : (
            <form
              id="kyc-identity-form"
              onSubmit={handleIdentitySubmit}
              className="space-y-5"
              noValidate
            >
              {/* Mobile Select Controls matching Figma `Select Verification Region` (`6165-6834`) */}
              <div className="space-y-3.5 md:hidden">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="kyc-mobile-method"
                    className="text-[14px] text-[#344054]"
                  >
                    Identity Verification Method
                  </Label>
                  <select
                    id="kyc-mobile-method"
                    value={method}
                    onChange={(event) =>
                      handleMethodChange(event.target.value as VerificationMethod)
                    }
                    className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
                  >
                    <option value="nigeria">Nigerian Identity</option>
                    <option value="international">International Identity</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="kyc-mobile-id-type" className="sr-only">
                    Document Type
                  </Label>
                  <select
                    id="kyc-mobile-id-type"
                    value={idType}
                    onChange={(event) => {
                      setIdType(event.target.value as KycIdType);
                      setErrorMessage(null);
                    }}
                    className="flex h-[50px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-3.5 text-[14px] text-slate-900 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
                  >
                    {activeIdOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Desktop Region Radio Cards matching Figma `Select Verification Region` */}
              <div
                role="radiogroup"
                aria-label="Verification region"
                className="hidden grid-cols-1 gap-3 sm:grid-cols-2 md:grid"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={method === 'nigeria'}
                  onClick={() => handleMethodChange('nigeria')}
                  className={cn(
                    'flex cursor-pointer items-start justify-between rounded-[12px] border bg-white px-4 py-3.5 text-left transition-colors',
                    method === 'nigeria'
                      ? 'border-[#171918] ring-1 ring-[#171918]'
                      : 'border-[#D0D5DD] hover:border-slate-400',
                  )}
                >
                  <div>
                    <p className="text-[14px] font-medium text-[#171918]">
                      Nigeria Identity
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#667085]">
                      BVN + NIN
                    </p>
                  </div>
                  <span
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
                      method === 'nigeria'
                        ? 'border-[#171918]'
                        : 'border-slate-300',
                    )}
                  >
                    {method === 'nigeria' ? (
                      <span className="size-2 rounded-full bg-[#171918]" />
                    ) : null}
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={method === 'international'}
                  onClick={() => handleMethodChange('international')}
                  className={cn(
                    'flex cursor-pointer items-start justify-between rounded-[12px] border bg-white px-4 py-3.5 text-left transition-colors',
                    method === 'international'
                      ? 'border-[#171918] ring-1 ring-[#171918]'
                      : 'border-[#D0D5DD] hover:border-slate-400',
                  )}
                >
                  <div>
                    <p className="text-[14px] font-medium text-[#171918]">
                      International ID
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#667085]">
                      Passport / Driver&apos;s License
                    </p>
                  </div>
                  <span
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
                      method === 'international'
                        ? 'border-[#171918]'
                        : 'border-slate-300',
                    )}
                  >
                    {method === 'international' ? (
                      <span className="size-2 rounded-full bg-[#171918]" />
                    ) : null}
                  </span>
                </button>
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

              {/* Desktop Segmented Pill Toggle (`Select Identity Verification Method *`) */}
              <div className="hidden space-y-2 md:block">
                <span className="block text-[14px] font-medium text-[#344054]">
                  Select Identity Verification Method *
                </span>
                <div className="inline-flex flex-wrap gap-1 rounded-[10px] border border-slate-200/80 bg-[#F4F5F7] p-1">
                  {activeIdOptions.map((option) => {
                    const isSelected = idType === option.value;
                    const displayLabel =
                      option.value === 'bvn'
                        ? 'Bank Verification Number (BVN)'
                        : option.value === 'nin'
                          ? 'National ID (NIN)'
                          : option.label;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          setIdType(option.value);
                          setErrorMessage(null);
                        }}
                        className={cn(
                          'cursor-pointer rounded-[8px] px-3 py-1.5 text-[13px] font-medium transition-colors',
                          isSelected
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800',
                        )}
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {method === 'nigeria' ? (
                <div className="space-y-2">
                  <Label
                    htmlFor="kyc-ng-number"
                    className="block text-[14px] font-medium text-[#344054] md:sr-only"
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
                    className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px] text-slate-900 placeholder:text-slate-400 md:h-[58px]"
                    required
                  />
                  <p className="text-[12px] leading-relaxed text-[#667085]">
                    {idType === 'bvn' ? (
                      <>
                        <span className="font-medium text-[#344054] md:hidden">
                          Don&apos;t know your BVN?{' '}
                        </span>
                        <span className="hidden md:inline">Dial </span>
                        <span className="font-medium text-[#33A7F5]">
                          <span className="md:hidden">Dial *565*0#</span>
                          <span className="hidden md:inline">*565*0#</span>
                        </span>
                        <span className="hidden md:inline">
                          {' '}
                          on your registered mobile number to check BVN.{' '}
                        </span>
                      </>
                    ) : null}
                    <span className="hidden md:inline">
                      Your identifier is strictly encrypted and transmitted via
                      secure TLS to the approved verification provider. It is
                      never logged in plaintext.
                    </span>
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="kyc-intl-number"
                        className="text-[14px] text-[#344054]"
                      >
                        Document Number
                      </Label>
                      <Input
                        id="kyc-intl-number"
                        placeholder="Enter document ID number"
                        value={idNumber}
                        onChange={(event) => setIdNumber(event.target.value)}
                        className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="kyc-legal-name"
                        className="text-[14px] text-[#344054]"
                      >
                        Full Legal Name
                      </Label>
                      <Input
                        id="kyc-legal-name"
                        placeholder="Full name on document"
                        value={legalName}
                        onChange={(event) => setLegalName(event.target.value)}
                        className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="kyc-dob" className="text-[14px] text-[#344054]">
                        Date of Birth
                      </Label>
                      <Input
                        id="kyc-dob"
                        type="date"
                        value={dateOfBirth}
                        onChange={(event) => setDateOfBirth(event.target.value)}
                        className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="kyc-address"
                        className="text-[14px] text-[#344054]"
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
                        className="h-[50px] rounded-[12px] border-[#D0D5DD] bg-white text-[14px]"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="kyc-file-upload" className="sr-only">
                      Document upload
                    </Label>
                    <label
                      htmlFor="kyc-file-upload"
                      className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#D0D5DD] bg-white px-6 py-6 text-center transition-colors hover:border-[#33A7F5] hover:bg-sky-50/40"
                    >
                      <span className="flex size-10 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <UploadCloud className="size-5" aria-hidden="true" />
                      </span>
                      <span className="text-[14px] text-[#475467]">
                        <span className="font-semibold text-[#171918]">
                          Click to upload
                        </span>{' '}
                        or drag and drop
                      </span>
                      <span className="text-[12px] text-[#667085]">
                        {uploadedFileName ?? 'PNG, JPG (up to 2MB)'}
                      </span>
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
          className="h-12 w-full rounded-[12px] bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3] md:h-[60px]"
        >
          {isSubmitting ? (
            'Verifying...'
          ) : pendingVerificationId ? (
            <>
              <span className="md:hidden">Continue</span>
              <span className="hidden md:inline">Verify Code</span>
            </>
          ) : method === 'nigeria' ? (
            <>
              <span className="md:hidden">Continue</span>
              <span className="hidden md:inline">
                Verify {idType.toUpperCase()}
              </span>
            </>
          ) : (
            <>
              <span className="md:hidden">Continue</span>
              <span className="hidden md:inline">Submit for verification</span>
            </>
          )}
        </Button>
      </div>
    </KycShell>
  );
}
