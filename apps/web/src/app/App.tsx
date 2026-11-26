import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { BrowserRouter } from 'react-router-dom';
import type { HealthStatusData } from '@internio/shared';
import { apiFetch } from '../lib/apiClient';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function FoundationStatusView() {
  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const response = await apiFetch<HealthStatusData>('/health');
      return response.data;
    },
  });

  return (
    <div className="min-h-screen bg-ivory text-charcoal">
      <header className="border-b border-sage bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-forest text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-semibold tracking-tight text-forest">Internio</span>
              <p className="text-xs text-muted">Unified Workforce &amp; Internship Management</p>
            </div>
          </div>
          <span className="rounded border border-sage bg-sage-light px-2.5 py-1 text-xs font-medium text-forest">
            Phase 1 Foundation
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="rounded-lg border border-sage bg-white p-8 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-forest">Platform Workspace Foundation</h1>
              <p className="mt-2 max-w-2xl text-sm text-muted">
                Milestone 1.1 baseline initialized: monorepo, TypeScript, Tailwind design tokens,
                Express REST API, and Prisma PostgreSQL configuration.
              </p>
            </div>
            <ShieldCheck className="h-7 w-7 shrink-0 text-terracotta" />
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-md border border-sage bg-ivory p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted">
                API Connection
              </p>
              <div className="mt-2 flex items-center gap-2 text-sm font-medium text-charcoal">
                <CheckCircle2 className="h-4 w-4 text-forest" />
                {healthQuery.isLoading && <span>Checking /api/v1/health...</span>}
                {healthQuery.isError && <span className="text-terracotta">API unreachable</span>}
                {healthQuery.data && (
                  <span>
                    {healthQuery.data.service} ({healthQuery.data.status})
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-md border border-sage bg-ivory p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted">
                Database Status
              </p>
              <p className="mt-2 text-sm font-medium text-charcoal">
                {healthQuery.data ? healthQuery.data.database : 'Awaiting API response'}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <FoundationStatusView />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
