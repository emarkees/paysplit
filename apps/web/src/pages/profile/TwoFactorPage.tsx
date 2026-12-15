import { CheckCircle2, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProfileSubpageShell } from '@/components/profile/ProfileSubpageShell';
import { useAuth } from '@/context/useAuth';

/**
 * Security summary page for Two-Factor Authentication linked from Profile Security settings.
 */
export function TwoFactorPage() {
  const { user } = useAuth();

  return (
    <ProfileSubpageShell title="2 Factor Authentication" backTo="/profile">
      <div className="space-y-4">
        <div className="rounded-2xl border border-[#33A7F5]/20 bg-[linear-gradient(135deg,#E7F5FE_0%,#FFFFFF_100%)] p-5 shadow-2xs">
          <div className="flex items-start gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#33A7F5] text-white">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h2 className="text-[14px] font-bold text-slate-900">
                Account Verification Active
              </h2>
              <p className="mt-1 text-[14px] leading-relaxed text-slate-600">
                Sensitive recovery flows and session security alerts are tied to
                your verified PaySplit identity.
              </p>
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <Mail className="size-4" />
              </span>
              <div>
                <p className="text-[14px] font-medium text-slate-900">
                  Verified Email Protection
                </p>
                <p className="text-[11px] text-slate-500">
                  {user?.email ?? 'Primary email'}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="size-3.5" />
              {user?.emailVerified ? 'Verified' : 'Pending'}
            </span>
          </div>

          <Link
            to="/profile/devices"
            className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <Smartphone className="size-4" />
              </span>
              <div>
                <p className="text-[14px] font-medium text-slate-900">
                  Trusted Device Sessions
                </p>
                <p className="text-[11px] text-slate-500">
                  Review and revoke signed-in browsers or phones
                </p>
              </div>
            </div>
            <span className="text-[14px] font-semibold text-[#33A7F5]">Manage</span>
          </Link>
        </div>
      </div>
    </ProfileSubpageShell>
  );
}
