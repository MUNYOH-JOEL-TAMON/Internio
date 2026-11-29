import { zodResolver } from '@hookform/resolvers/zod';
import {
  createLeaveRequestSchema,
  PERMISSION_CODES,
  registerEmployeeSchema,
  type BranchSummaryDto,
  type CreateLeaveRequestInput,
  type EmployeeSummaryDto,
  type LeaveRequestDto,
  type RegisterEmployeeInput,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, CalendarCheck, Check, Plus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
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
  Modal,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

interface LeaveTypeDto {
  id: string;
  code: string;
  name: string;
  defaultDaysPerYear: number;
  isPaid: boolean;
}

function leaveStatusVariant(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'APPROVED':
      return 'success';
    case 'PENDING':
      return 'warning';
    case 'REJECTED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function EmployeesTab({
  activeCompanyId,
  permissions,
}: {
  activeCompanyId: string | null;
  permissions: string[];
}) {
  const queryClient = useQueryClient();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canReadEmployees = permissions.includes(PERMISSION_CODES.EMPLOYEES_READ);
  const canReadLeave = permissions.includes(PERMISSION_CODES.LEAVE_READ);
  const canReadBranches = permissions.includes(PERMISSION_CODES.BRANCHES_READ);

  const employeesQuery = useQuery({
    queryKey: ['employees', activeCompanyId],
    queryFn: async () => (await apiFetch<EmployeeSummaryDto[]>('/employees')).data,
    enabled: Boolean(activeCompanyId && canReadEmployees),
  });

  const branchesQuery = useQuery({
    queryKey: ['branches', activeCompanyId],
    queryFn: async () => (await apiFetch<BranchSummaryDto[]>('/branches')).data,
    enabled: Boolean(activeCompanyId && canReadBranches),
  });

  const leaveTypesQuery = useQuery({
    queryKey: ['leave-types', activeCompanyId],
    queryFn: async () => (await apiFetch<LeaveTypeDto[]>('/employees/leave-types')).data,
    enabled: Boolean(activeCompanyId && canReadLeave),
  });

  const leaveRequestsQuery = useQuery({
    queryKey: ['leave-requests', activeCompanyId],
    queryFn: async () => (await apiFetch<LeaveRequestDto[]>('/employees/leave-requests')).data,
    enabled: Boolean(activeCompanyId && canReadLeave),
  });

  const registerForm = useForm<RegisterEmployeeInput>({
    resolver: zodResolver(registerEmployeeSchema),
    defaultValues: {
      email: '',
      firstName: '',
      lastName: '',
      jobTitle: '',
      employmentType: 'PERMANENT',
      startDate: new Date().toISOString().slice(0, 10),
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (values: RegisterEmployeeInput) =>
      (
        await apiFetch<EmployeeSummaryDto>('/employees', {
          method: 'POST',
          body: JSON.stringify({
            ...values,
            branchId: values.branchId || null,
          }),
        })
      ).data,
    onSuccess: (created) => {
      setRegisterOpen(false);
      registerForm.reset();
      setFeedback(
        `Employee ${created.employeeCode} (${created.firstName} ${created.lastName}) onboarded.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['employees', activeCompanyId] });
    },
  });

  const leaveForm = useForm<CreateLeaveRequestInput>({
    resolver: zodResolver(createLeaveRequestSchema),
    defaultValues: {
      leaveTypeId: '',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
      totalDays: 1,
      reason: '',
    },
  });

  const submitLeaveMutation = useMutation({
    mutationFn: async (values: CreateLeaveRequestInput) =>
      (
        await apiFetch<LeaveRequestDto>('/employees/leave-requests', {
          method: 'POST',
          body: JSON.stringify(values),
        })
      ).data,
    onSuccess: () => {
      setLeaveModalOpen(false);
      leaveForm.reset();
      setFeedback('Leave request submitted for approval.');
      void queryClient.invalidateQueries({ queryKey: ['leave-requests', activeCompanyId] });
    },
  });

  const approveLeaveMutation = useMutation({
    mutationFn: async (requestId: string) =>
      (
        await apiFetch<LeaveRequestDto>(`/employees/leave-requests/${requestId}/approve`, {
          method: 'POST',
          body: JSON.stringify({ comment: 'Approved via HR Console' }),
        })
      ).data,
    onSuccess: () => {
      setFeedback('Leave request approved and leave ledger updated.');
      void queryClient.invalidateQueries({ queryKey: ['leave-requests', activeCompanyId] });
    },
  });

  const employees = employeesQuery.data ?? [];
  const employeeNameById = new Map(
    employees.map((emp) => [emp.id, `${emp.firstName} ${emp.lastName}`]),
  );
  const leaveRequests = leaveRequestsQuery.data ?? [];
  const leaveTypes = leaveTypesQuery.data ?? [];

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert variant="success" title="Workforce Update">
          {feedback}
        </Alert>
      )}

      {canReadEmployees && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-[#183D32]" />
                Employee Directory
              </CardTitle>
              <CardDescription>
                Active permanent, contract, temporary, and part-time employees across your branches.
              </CardDescription>
            </div>
            <PermissionGate
              permissions={permissions}
              requireAll={[PERMISSION_CODES.EMPLOYEES_CREATE]}
            >
              <Button onClick={() => setRegisterOpen(true)}>
                <UserPlus className="mr-1.5 h-4 w-4" />
                Onboard Employee
              </Button>
            </PermissionGate>
          </CardHeader>
          <CardContent>
            {employeesQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : employeesQuery.error ? (
              <Alert variant="error" title="Could not load employees">
                {employeesQuery.error instanceof ApiClientError
                  ? employeesQuery.error.message
                  : 'Unexpected error loading employees.'}
              </Alert>
            ) : employees.length === 0 ? (
              <EmptyState
                icon={<Briefcase className="h-6 w-6" />}
                title="No employees onboarded yet"
                description="Register your first employee to manage branches, leave balances, and performance reviews."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Job Title</TableHead>
                      <TableHead>Branch</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {employees.map((emp) => (
                      <TableRow key={emp.id}>
                        <TableCell className="font-mono text-xs text-[#747B75]">
                          {emp.employeeCode}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-[#292F2C]">
                            {emp.firstName} {emp.lastName}
                          </div>
                          <div className="text-xs text-[#747B75]">{emp.email}</div>
                        </TableCell>
                        <TableCell>{emp.jobTitle}</TableCell>
                        <TableCell>{emp.branchName ?? 'Company-Wide'}</TableCell>
                        <TableCell>
                          <Badge variant="neutral">{emp.employmentType}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={emp.employmentStatus === 'ACTIVE' ? 'success' : 'warning'}
                          >
                            {emp.employmentStatus}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {canReadLeave && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarCheck className="h-5 w-5 text-[#183D32]" />
                Leave Requests & Approvals
              </CardTitle>
              <CardDescription>
                Configurable leave types with idempotent balance ledger deductions on approval.
              </CardDescription>
            </div>
            <PermissionGate permissions={permissions} requireAll={[PERMISSION_CODES.LEAVE_REQUEST]}>
              <Button
                variant="secondary"
                disabled={leaveTypes.length === 0}
                onClick={() => setLeaveModalOpen(true)}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Request Leave
              </Button>
            </PermissionGate>
          </CardHeader>
          <CardContent>
            {leaveRequestsQuery.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : leaveRequests.length === 0 ? (
              <EmptyState
                icon={<CalendarCheck className="h-6 w-6" />}
                title="No leave requests"
                description="Submitted employee leave requests will appear here for review."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Leave Type</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Days</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {leaveRequests.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell className="font-medium text-[#292F2C]">
                          {employeeNameById.get(req.employeeId) ?? req.employeeId}
                        </TableCell>
                        <TableCell>{req.leaveTypeName}</TableCell>
                        <TableCell className="text-xs text-[#747B75]">
                          {req.startDate} to {req.endDate}
                        </TableCell>
                        <TableCell>{req.totalDays}</TableCell>
                        <TableCell>
                          <Badge variant={leaveStatusVariant(req.status)}>{req.status}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {req.status === 'PENDING' && (
                            <PermissionGate
                              permissions={permissions}
                              requireAll={[PERMISSION_CODES.LEAVE_APPROVE]}
                            >
                              <Button
                                size="sm"
                                loading={approveLeaveMutation.isPending}
                                onClick={() => approveLeaveMutation.mutate(req.id)}
                              >
                                <Check className="mr-1 h-3.5 w-3.5" />
                                Approve
                              </Button>
                            </PermissionGate>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Onboard Employee"
        description="Creates an employee profile, employment history record, and invitation."
      >
        <form
          className="space-y-4"
          onSubmit={registerForm.handleSubmit((data) => registerMutation.mutate(data))}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="First Name"
              error={registerForm.formState.errors.firstName?.message}
              {...registerForm.register('firstName')}
            />
            <Input
              label="Last Name"
              error={registerForm.formState.errors.lastName?.message}
              {...registerForm.register('lastName')}
            />
          </div>
          <Input
            label="Work Email"
            type="email"
            error={registerForm.formState.errors.email?.message}
            {...registerForm.register('email')}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Job Title"
              error={registerForm.formState.errors.jobTitle?.message}
              {...registerForm.register('jobTitle')}
            />
            <Select
              label="Employment Type"
              options={[
                { value: 'PERMANENT', label: 'Permanent' },
                { value: 'CONTRACT', label: 'Contract' },
                { value: 'TEMPORARY', label: 'Temporary' },
                { value: 'PART_TIME', label: 'Part-Time' },
              ]}
              {...registerForm.register('employmentType')}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Branch"
              options={[
                { value: '', label: 'Company-Wide / Unassigned' },
                ...(branchesQuery.data ?? []).map((b) => ({ value: b.id, label: b.name })),
              ]}
              {...registerForm.register('branchId')}
            />
            <Input
              label="Start Date"
              type="date"
              error={registerForm.formState.errors.startDate?.message}
              {...registerForm.register('startDate')}
            />
          </div>
          {registerMutation.error && (
            <Alert variant="error" title="Onboarding failed">
              {registerMutation.error instanceof ApiClientError
                ? registerMutation.error.message
                : 'Unable to register employee.'}
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={registerMutation.isPending}>
              Onboard Employee
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title="Submit Leave Request"
      >
        <form
          className="space-y-4"
          onSubmit={leaveForm.handleSubmit((data) => submitLeaveMutation.mutate(data))}
        >
          <Select
            label="Leave Type"
            options={[
              { value: '', label: 'Select a leave type...' },
              ...leaveTypes.map((lt) => ({
                value: lt.id,
                label: `${lt.name} (${lt.defaultDaysPerYear} days/yr)`,
              })),
            ]}
            error={leaveForm.formState.errors.leaveTypeId?.message}
            {...leaveForm.register('leaveTypeId')}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Start Date"
              type="date"
              error={leaveForm.formState.errors.startDate?.message}
              {...leaveForm.register('startDate')}
            />
            <Input
              label="End Date"
              type="date"
              error={leaveForm.formState.errors.endDate?.message}
              {...leaveForm.register('endDate')}
            />
            <Input
              label="Total Days"
              type="number"
              step="0.5"
              error={leaveForm.formState.errors.totalDays?.message}
              {...leaveForm.register('totalDays')}
            />
          </div>
          <Textarea
            label="Reason"
            rows={3}
            error={leaveForm.formState.errors.reason?.message}
            {...leaveForm.register('reason')}
          />
          {submitLeaveMutation.error && (
            <Alert variant="error" title="Submission failed">
              {submitLeaveMutation.error instanceof ApiClientError
                ? submitLeaveMutation.error.message
                : 'Unable to submit leave request.'}
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setLeaveModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitLeaveMutation.isPending}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
