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
import { HomepagePage } from '@/pages/dashboard/HomepagePage';
import { NotificationsPage } from '@/pages/dashboard/NotificationsPage';
import { TabPlaceholderPage } from '@/pages/dashboard/TabPlaceholderPage';
import { BeneficiaryDetailPage } from '@/pages/destinations/BeneficiaryDetailPage';
import { DestinationsPage } from '@/pages/destinations/DestinationsPage';
import { WalletActivitiesPage } from '@/pages/destinations/WalletActivitiesPage';
import { WalletDetailPage } from '@/pages/destinations/WalletDetailPage';
import { HistoryPage } from '@/pages/history/HistoryPage';
import { TransactionDetailPage } from '@/pages/history/TransactionDetailPage';
import { BiometricsLivenessPage } from '@/pages/kyc/BiometricsLivenessPage';
import { IdentityVerificationPage } from '@/pages/kyc/IdentityVerificationPage';
import { KycSuccessPage } from '@/pages/kyc/KycSuccessPage';
import { ProfileBasicsPage } from '@/pages/kyc/ProfileBasicsPage';
import { AccountCreatedPage } from '@/pages/onboarding/AccountCreatedPage';
import { CheckEmailPage } from '@/pages/onboarding/CheckEmailPage';
import { ForgotPasswordPage } from '@/pages/onboarding/ForgotPasswordPage';
import { LoginPage } from '@/pages/onboarding/LoginPage';
import { RegisterPage } from '@/pages/onboarding/RegisterPage';
import { ResetPasswordPage } from '@/pages/onboarding/ResetPasswordPage';
import { SplashPage } from '@/pages/onboarding/SplashPage';
import { VerifyEmailPage } from '@/pages/onboarding/VerifyEmailPage';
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
        <CardContent className="text-sm text-muted-foreground">
          Ready for the separate Admin Portal Figma screens.
        </CardContent>
      </Card>
    </main>
  );
}

/**
 * Root PaySplit web router connecting customer onboarding, Profile & KYC
 * verification, Setup Checklist, Homepage dashboard, Notifications, and Admin Portal.
 */
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Initial Splash & Auth Onboarding Routes */}
            <Route path="/" element={<SplashPage />} />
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
                  <TabPlaceholderPage
                    title="Split Rules & Run Now"
                    description="View priority rules, pause/resume allocations, and trigger manual Run Now splits once you share the Split Rules Figma screens."
                    actionLabel="Add Split Rule"
                    actionTo="/onboarding/setup/split-rule"
                  />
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
