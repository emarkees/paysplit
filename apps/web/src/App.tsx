import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function ShellPlaceholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-xl">{title}</CardTitle>
            <Badge variant="secondary">PWA Ready</Badge>
          </div>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          React + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui + OpenAPI
          client scaffolded and ready for Figma screens.
        </CardContent>
      </Card>
    </main>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <ShellPlaceholder
                title="PaySplit Web & PWA"
                description="Customer onboarding, KYC, dedicated salary account, Wallets, Beneficiaries, split rules, and statements."
              />
            }
          />
          <Route
            path="/admin"
            element={
              <ShellPlaceholder
                title="PaySplit Admin Portal"
                description="Isolated administrator portal for user verification review, salary inspection, and test pay-ins."
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
