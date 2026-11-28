import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Home, Layers, LayoutDashboard, Palette, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import type { HealthStatusData } from '@internio/shared';
import { PublicLayout, WorkspaceLayout, type NavItem } from '../components/layout';
import { ConfirmDialog, EmptyState } from '../components/shared';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
  Tabs,
} from '../components/ui';
import { ActivateAccountPage } from '../features/auth/ActivateAccountPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterCompanyPage } from '../features/auth/RegisterCompanyPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage';
import { WorkspaceHomePage, WorkspaceSelectPage } from '../features/auth/WorkspacePages';
import { HomePage } from '../features/public/HomePage';
import { apiFetch } from '../lib/apiClient';
import { AuthProvider } from './AuthProvider';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

const FOUNDATION_NAV: NavItem[] = [
  { to: '/', label: 'Public Homepage', icon: <Home className="h-4 w-4" /> },
  { to: '/status', label: 'Platform Status', icon: <LayoutDashboard className="h-4 w-4" /> },
  {
    to: '/design-system',
    label: 'Design System',
    icon: <Palette className="h-4 w-4" />,
    badge: '1.2',
  },
];

function FoundationStatusPage() {
  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const response = await apiFetch<HealthStatusData>('/health');
      return response.data;
    },
  });

  return (
    <PublicLayout
      headerActions={
        <>
          <Link to="/">
            <Button variant="outline" size="sm">
              Homepage
            </Button>
          </Link>
          <Link to="/design-system">
            <Button variant="outline" size="sm">
              Design System
            </Button>
          </Link>
          <Badge variant="sage">Phase 1 Foundation</Badge>
        </>
      }
    >
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle className="text-xl">Platform Workspace Foundation</CardTitle>
              <CardDescription>
                Live API &amp; PostgreSQL connectivity status for Internio Phase 1.
              </CardDescription>
            </div>
            <ShieldCheck className="h-7 w-7 shrink-0 text-terracotta" aria-hidden="true" />
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-md border border-sage bg-ivory p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-muted">
                  API Connection
                </p>
                <div className="mt-2 flex items-center gap-2 text-sm font-medium text-charcoal">
                  <CheckCircle2 className="h-4 w-4 text-forest" aria-hidden="true" />
                  {healthQuery.isLoading && <span>Checking /api/v1/health...</span>}
                  {healthQuery.isError && <span className="text-danger">API unreachable</span>}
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
                <div className="mt-2 flex items-center gap-2">
                  <Badge
                    variant={
                      healthQuery.data?.database === 'connected'
                        ? 'success'
                        : healthQuery.data?.database === 'unreachable'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {healthQuery.data ? healthQuery.data.database : 'Awaiting API response'}
                  </Badge>
                </div>
              </div>
            </div>

            <Alert variant="info" title="Milestone 1.4 Active">
              Unified authentication, company self-onboarding, email verification, and session
              rotation are wired to PostgreSQL.
            </Alert>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}

function DesignSystemPreviewPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState('');

  return (
    <WorkspaceLayout
      workspaceName="Internio"
      roleLabel="Design System Kit"
      navItems={FOUNDATION_NAV}
      headerSlot={<Badge variant="terracotta">Milestone 1.2</Badge>}
      sidebarFooter="Forest Green • Warm Ivory • Terracotta"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-forest">Internio UI System</h1>
            <p className="mt-1 text-sm text-muted">
              Enterprise design primitives with Forest Green, Warm Ivory, and Terracotta tokens.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setModalOpen(true)}>
              Open Modal
            </Button>
            <Button variant="accent" onClick={() => setConfirmOpen(true)}>
              Confirm Action
            </Button>
          </div>
        </div>

        {confirmMessage && (
          <Alert variant="success" title="Action Confirmed">
            {confirmMessage}
          </Alert>
        )}

        <Tabs
          items={[
            {
              id: 'controls',
              label: 'Controls & Forms',
              content: (
                <div className="grid gap-6 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Buttons &amp; Badges</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex flex-wrap gap-2">
                        <Button variant="primary">Primary</Button>
                        <Button variant="secondary">Secondary</Button>
                        <Button variant="accent">Accent</Button>
                        <Button variant="outline">Outline</Button>
                        <Button variant="danger">Danger</Button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="forest">Active</Badge>
                        <Badge variant="terracotta">Trialing</Badge>
                        <Badge variant="sage">Intern Module</Badge>
                        <Badge variant="success">Verified</Badge>
                        <Badge variant="warning">Pending</Badge>
                        <Badge variant="danger">Expired</Badge>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Form Inputs</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Input
                        label="Company Name"
                        placeholder="Acme Cameroon Ltd"
                        required
                        hint="Displayed across your company workspace."
                      />
                      <Select
                        label="Default Timezone"
                        defaultValue="Africa/Douala"
                        options={[
                          { value: 'Africa/Douala', label: 'Africa/Douala (WAT)' },
                          { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
                        ]}
                      />
                    </CardContent>
                  </Card>
                </div>
              ),
            },
            {
              id: 'tables',
              label: 'Tables & States',
              content: (
                <div className="space-y-6">
                  <TableContainer>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Module</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Scope</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <TableRow>
                          <TableCell className="font-medium">Intern Management</TableCell>
                          <TableCell>
                            <Badge variant="success">Active</Badge>
                          </TableCell>
                          <TableCell>Company + Branches</TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell className="font-medium">Employee Management</TableCell>
                          <TableCell>
                            <Badge variant="terracotta">Trialing</Badge>
                          </TableCell>
                          <TableCell>Company + Branches</TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>

                  <TableSkeleton rows={2} columns={3} />

                  <EmptyState
                    icon={<Layers className="h-5 w-5" />}
                    title="No branches configured"
                    description="Single-office organizations can use Internio immediately without creating branches."
                  />
                </div>
              ),
            },
          ]}
        />

        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Sample Configuration Modal"
          description="Accessible dialog with Escape key support."
          footer={
            <Button variant="primary" onClick={() => setModalOpen(false)}>
              Done
            </Button>
          }
        >
          <p className="text-sm text-charcoal">
            Modals support keyboard escape, backdrop dismissal, and ARIA dialog semantics.
          </p>
        </Modal>

        <ConfirmDialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            setConfirmMessage('Confirmation callback executed.');
          }}
          title="Confirm Sample Action"
          description="High-impact actions require explicit user confirmation."
          confirmLabel="Proceed"
        />
      </div>
    </WorkspaceLayout>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/register-company" element={<RegisterCompanyPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/activate" element={<ActivateAccountPage />} />
            <Route path="/workspaces" element={<WorkspaceSelectPage />} />
            <Route path="/workspace" element={<WorkspaceHomePage />} />
            <Route path="/platform" element={<WorkspaceHomePage platformMode />} />
            <Route path="/status" element={<FoundationStatusPage />} />
            <Route path="/design-system" element={<DesignSystemPreviewPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
