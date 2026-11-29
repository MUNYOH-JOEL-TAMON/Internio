import {
  PERMISSION_CODES,
  type BranchSummaryDto,
  type CompanyOverviewReportDto,
  type ReportExportHistoryDto,
} from '@internio/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState, PermissionGate } from '../../components/shared';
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
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { apiDownloadBlob, ApiClientError, apiFetch } from '../../lib/apiClient';

export function ReportsTab({
  activeCompanyId,
  permissions,
}: {
  activeCompanyId: string | null;
  permissions: string[];
}) {
  const queryClient = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

  const [from, setFrom] = useState(thirtyDaysAgo);
  const [to, setTo] = useState(today);
  const [branchId, setBranchId] = useState('');
  const [reportType, setReportType] = useState<
    'OVERVIEW' | 'ATTENDANCE' | 'INTERNS' | 'EMPLOYEES' | 'LEAVE' | 'PERFORMANCE'
  >('OVERVIEW');
  const [exportError, setExportError] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<'pdf' | 'xlsx' | null>(null);

  const canReadBranches = permissions.includes(PERMISSION_CODES.BRANCHES_READ);
  const branchesQuery = useQuery({
    queryKey: ['branches', activeCompanyId],
    queryFn: async () => (await apiFetch<BranchSummaryDto[]>('/branches')).data,
    enabled: Boolean(activeCompanyId && canReadBranches),
  });

  const queryParams = new URLSearchParams({ from, to });
  if (branchId) queryParams.set('branchId', branchId);

  const overviewQuery = useQuery({
    queryKey: ['reports', 'overview', activeCompanyId, from, to, branchId],
    queryFn: async () =>
      (await apiFetch<CompanyOverviewReportDto>(`/reports/overview?${queryParams.toString()}`))
        .data,
    enabled: Boolean(activeCompanyId),
  });

  const historyQuery = useQuery({
    queryKey: ['reports', 'exports', activeCompanyId],
    queryFn: async () => (await apiFetch<ReportExportHistoryDto[]>('/reports/exports')).data,
    enabled: Boolean(activeCompanyId),
  });

  async function handleExport(format: 'pdf' | 'xlsx') {
    setExportError(null);
    setDownloadingFormat(format);
    try {
      const params = new URLSearchParams({
        from,
        to,
        reportType,
        format,
      });
      if (branchId) params.set('branchId', branchId);
      await apiDownloadBlob(
        `/reports/export?${params.toString()}`,
        `internio-${reportType.toLowerCase()}-${to}.${format}`,
      );
      void queryClient.invalidateQueries({ queryKey: ['reports', 'exports', activeCompanyId] });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to export report');
    } finally {
      setDownloadingFormat(null);
    }
  }

  const overview = overviewQuery.data;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#183D32]" />
            Operational Reports & Exports
          </CardTitle>
          <CardDescription>
            Timezone-aware analytics scoped strictly to your authorized company and branches.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <Input
              label="From Date"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            <Select
              label="Branch Scope"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              options={[
                { value: '', label: 'All Authorized Branches' },
                ...(branchesQuery.data ?? []).map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
            <Select
              label="Export Dataset"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as typeof reportType)}
              options={[
                { value: 'OVERVIEW', label: 'Company Overview' },
                { value: 'ATTENDANCE', label: 'Attendance Sessions' },
                { value: 'INTERNS', label: 'Intern Roster & Progress' },
                { value: 'EMPLOYEES', label: 'Employee Directory' },
                { value: 'LEAVE', label: 'Leave Utilization' },
                { value: 'PERFORMANCE', label: 'Performance Reviews' },
              ]}
            />
          </div>

          <PermissionGate permissions={permissions} requireAll={[PERMISSION_CODES.REPORTS_EXPORT]}>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                loading={downloadingFormat === 'pdf'}
                onClick={() => void handleExport('pdf')}
              >
                <FileText className="mr-1.5 h-4 w-4" />
                Export PDF
              </Button>
              <Button
                variant="secondary"
                loading={downloadingFormat === 'xlsx'}
                onClick={() => void handleExport('xlsx')}
              >
                <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                Export Excel (.xlsx)
              </Button>
            </div>
          </PermissionGate>

          {exportError && (
            <Alert variant="error" title="Export Failed">
              {exportError}
            </Alert>
          )}
        </CardContent>
      </Card>

      {overviewQuery.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : overviewQuery.error ? (
        <Alert variant="error" title="Unable to load report">
          {overviewQuery.error instanceof ApiClientError
            ? overviewQuery.error.message
            : 'Unexpected error generating report.'}
        </Alert>
      ) : overview ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs uppercase tracking-wide text-[#747B75]">Active Interns</p>
                <p className="mt-1 text-2xl font-semibold text-[#183D32]">
                  {overview.totals.activeInterns}
                </p>
                <p className="text-xs text-[#747B75]">
                  {overview.totals.completedInternships} completed
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs uppercase tracking-wide text-[#747B75]">Active Employees</p>
                <p className="mt-1 text-2xl font-semibold text-[#183D32]">
                  {overview.totals.activeEmployees}
                </p>
                <p className="text-xs text-[#747B75]">
                  {overview.totals.pendingLeaveRequests} pending leave requests
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs uppercase tracking-wide text-[#747B75]">
                  Attendance Sessions
                </p>
                <p className="mt-1 text-2xl font-semibold text-[#183D32]">
                  {overview.totals.attendanceSessions}
                </p>
                <p className="text-xs text-[#D97757]">
                  {overview.totals.lateAttendanceSessions} late arrivals
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs uppercase tracking-wide text-[#747B75]">
                  Avg Performance Score
                </p>
                <p className="mt-1 text-2xl font-semibold text-[#183D32]">
                  {overview.totals.averagePerformanceScore != null
                    ? `${overview.totals.averagePerformanceScore}%`
                    : '—'}
                </p>
                <p className="text-xs text-[#747B75]">Timezone: {overview.meta.timezone}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Branch Comparison</CardTitle>
              <CardDescription>
                Active workforce and attendance activity across authorized branches.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {overview.branchComparisons.length === 0 ? (
                <EmptyState
                  icon={<BarChart3 className="h-6 w-6" />}
                  title="No branch metrics yet"
                  description="Metrics will appear once branches have active interns, employees, or attendance."
                />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.branchComparisons}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D8E2D9" />
                      <XAxis dataKey="branchName" stroke="#747B75" fontSize={12} />
                      <YAxis stroke="#747B75" fontSize={12} />
                      <Tooltip />
                      <Bar
                        dataKey="attendanceSessions"
                        name="Attendance Sessions"
                        fill="#183D32"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="activeEmployees"
                        name="Active Employees"
                        fill="#D97757"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-5 w-5 text-[#183D32]" />
            Recent Export History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(historyQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[#747B75]">No report exports generated yet.</p>
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Report</TableHead>
                    <TableHead>Format</TableHead>
                    <TableHead>Rows</TableHead>
                    <TableHead>Exported At</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(historyQuery.data ?? []).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium text-[#292F2C]">
                        {item.reportType}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{item.format.toUpperCase()}</Badge>
                      </TableCell>
                      <TableCell>{item.rowCount}</TableCell>
                      <TableCell className="text-xs text-[#747B75]">
                        {new Date(item.createdAt).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
