import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/onboarding/ProtectedRoute';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { AuthProvider } from '@/context/AuthContext';
import { AnalyticsPage } from '@/pages/dashboard/AnalyticsPage';
import { HomepagePage } from '@/pages/dashboard/HomepagePage';
import { NotificationsPage } from '@/pages/dashboard/NotificationsPage';
import { BeneficiaryDetailPage } from '@/pages/destinations/BeneficiaryDetailPage';
import { DestinationsPage } from '@/pages/destinations/DestinationsPage';
import { WalletActivitiesPage } from '@/pages/destinations/WalletActivitiesPage';
import { WalletDetailPage } from '@/pages/destinations/WalletDetailPage';
import { HistoryPage } from '@/pages/history/HistoryPage';
import { TransactionDetailPage } from '@/pages/history/TransactionDetailPage';
import { SplitRuleDetailPage } from '@/pages/splits/SplitRuleDetailPage';
import { SplitRulesPage } from '@/pages/splits/SplitRulesPage';
import { BiometricsLivenessPage } from '@/pages/kyc/BiometricsLivenessPage';
import { IdentityVerificationPage } from '@/pages/kyc/IdentityVerificationPage';
import { KycSuccessPage } from '@/pages/kyc/KycSuccessPage';
import { ProfileBasicsPage } from '@/pages/kyc/ProfileBasicsPage';
import { AccountCreatedPage } from '@/pages/onboarding/AccountCreatedPage';
import { LandingPage } from '@/pages/landing/LandingPage';
import { CheckEmailPage } from '@/pages/onboarding/CheckEmailPage';
import { ForgotPasswordPage } from '@/pages/onboarding/ForgotPasswordPage';
import { LoginPage } from '@/pages/onboarding/LoginPage';
import { RegisterPage } from '@/pages/onboarding/RegisterPage';
import { ResetPasswordPage } from '@/pages/onboarding/ResetPasswordPage';
import { SplashPage } from '@/pages/onboarding/SplashPage';
import { VerifyEmailPage } from '@/pages/onboarding/VerifyEmailPage';
import { AccountDetailsPage } from '@/pages/profile/AccountDetailsPage';
import { ChangePasswordPage } from '@/pages/profile/ChangePasswordPage';
import { DeviceManagementPage } from '@/pages/profile/DeviceManagementPage';
import { NotificationPreferencesPage } from '@/pages/profile/NotificationPreferencesPage';
import { ProfileDetailsPage } from '@/pages/profile/ProfileDetailsPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { TwoFactorPage } from '@/pages/profile/TwoFactorPage';
import { CreateBeneficiaryStepPage } from '@/pages/setup/CreateBeneficiaryStepPage';
import { CreateSplitRuleStepPage } from '@/pages/setup/CreateSplitRuleStepPage';
import { CreateWalletStepPage } from '@/pages/setup/CreateWalletStepPage';
import { IncomeInfoPage } from '@/pages/setup/IncomeInfoPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function AdminPortalPlaceholder() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-xl">PaySplit Admin Portal</CardTitle>
            <Badge variant="secondary">Isolated Auth</Badge>
          </div>
          <CardDescription>
            Isolated administrator portal for user verification review, salary
            inspection, and test pay-ins.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-[14px] text-muted-foreground">
          Ready for the separate Admin Portal Figma screens.
        </CardContent>
      </Card>
    </main>
  );
}

function HomeEntryRoute() {
  const isStandalonePwa =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  return isStandalonePwa ? <SplashPage /> : <LandingPage />;
}

/**
 * Root PaySplit web router connecting Landing Page, customer onboarding, Profile & KYC
 * verification, Setup Checklist, Homepage dashboard, Notifications, and Admin Portal.
 */
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Landing Page & Initial Splash / Auth Onboarding Routes */}
            <Route path="/" element={<HomeEntryRoute />} />
            <Route path="/landing" element={<LandingPage />} />
            <Route path="/splash" element={<SplashPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/check-email" element={<CheckEmailPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/onboarding/welcome" element={<AccountCreatedPage />} />

            {/* Protected Profile & KYC Verification Flow */}
            <Route
              path="/onboarding/profile"
              element={
                <ProtectedRoute>
                  <ProfileBasicsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/onboarding/kyc"
              element={
                <ProtectedRoute>
                  <IdentityVerificationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/onboarding/kyc/liveness"
              element={
                <ProtectedRoute>
                  <BiometricsLivenessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/onboarding/kyc/success"
              element={
                <ProtectedRoute>
                  <KycSuccessPage />
                </ProtectedRoute>
              }
            />

            {/* Protected 4-Step Setup Checklist Flow */}
            <Route
              path="/onboarding/setup"
              element={
                <ProtectedRoute>
                  <IncomeInfoPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/onboarding/setup/wallet"
              element={
                <ProtectedRoute>
                  <CreateWalletStepPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/onboarding/setup/beneficiary"
              element={
                <ProtectedRoute>
                  <CreateBeneficiaryStepPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/onboarding/setup/split-rule"
              element={
                <ProtectedRoute>
                  <CreateSplitRuleStepPage />
                </ProtectedRoute>
              }
            />

            {/* Protected Homepage, Notifications & Primary Tabs */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <HomepagePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute>
                  <AnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/history"
              element={
                <ProtectedRoute>
                  <HistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/history/:id"
              element={
                <ProtectedRoute>
                  <TransactionDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/destinations"
              element={
                <ProtectedRoute>
                  <DestinationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/destinations/activities"
              element={
                <ProtectedRoute>
                  <WalletActivitiesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/destinations/wallets/:id"
              element={
                <ProtectedRoute>
                  <WalletDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/destinations/beneficiaries/:id"
              element={
                <ProtectedRoute>
                  <BeneficiaryDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/split-rules"
              element={
                <ProtectedRoute>
                  <SplitRulesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/split-rules/:id"
              element={
                <ProtectedRoute>
                  <SplitRuleDetailPage />
                </ProtectedRoute>
              }
            />

            {/* Customer Profile & Settings Routes */}
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/details"
              element={
                <ProtectedRoute>
                  <ProfileDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/account-details"
              element={
                <ProtectedRoute>
                  <AccountDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/notifications"
              element={
                <ProtectedRoute>
                  <NotificationPreferencesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/change-password"
              element={
                <ProtectedRoute>
                  <ChangePasswordPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/devices"
              element={
                <ProtectedRoute>
                  <DeviceManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/two-factor"
              element={
                <ProtectedRoute>
                  <TwoFactorPage />
                </ProtectedRoute>
              }
            />

            {/* Separate Admin Portal */}
            <Route path="/admin" element={<AdminPortalPlaceholder />} />

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
