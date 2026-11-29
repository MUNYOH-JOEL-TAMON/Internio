import { zodResolver } from '@hookform/resolvers/zod';
import {
  PERMISSION_CODES,
  registerInternSchema,
  type BranchSummaryDto,
  type DailyActivityDto,
  type InternEvaluationDto,
  type InternSummaryDto,
  type RegisterInternInput,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, ClipboardCheck, GraduationCap, Plus } from 'lucide-react';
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

export function InternsTab({
  activeCompanyId,
  permissions,
  currentMembershipId,
}: {
  activeCompanyId: string | null;
  permissions: string[];
  currentMembershipId?: string;
}) {
  const queryClient = useQueryClient();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [selectedIntern, setSelectedIntern] = useState<InternSummaryDto | null>(null);
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Activity form state
  const [activityDate, setActivityDate] = useState(new Date().toISOString().slice(0, 10));
  const [activitiesPerformed, setActivitiesPerformed] = useState('');
  const [skillsAcquired, setSkillsAcquired] = useState('');

  // Evaluation form state
  const [evalTitle, setEvalTitle] = useState('Mid-Term Evaluation');
  const [evalScore, setEvalScore] = useState(80);
  const [evalFeedback, setEvalFeedback] = useState('');

  const internsQuery = useQuery({
    queryKey: ['interns', activeCompanyId],
    enabled: Boolean(activeCompanyId),
    queryFn: async () => (await apiFetch<InternSummaryDto[]>('/interns')).data,
  });

  const branchesQuery = useQuery({
    queryKey: ['branches', activeCompanyId],
    enabled: Boolean(activeCompanyId && permissions.includes(PERMISSION_CODES.BRANCHES_READ)),
    queryFn: async () => (await apiFetch<BranchSummaryDto[]>('/branches')).data,
  });

  const activeInternshipId = selectedIntern?.activeInternship?.id ?? null;

  const activitiesQuery = useQuery({
    queryKey: ['interns', 'activities', activeCompanyId, activeInternshipId],
    enabled: Boolean(activeCompanyId && activeInternshipId),
    queryFn: async () =>
      (
        await apiFetch<DailyActivityDto[]>(
          `/interns/internships/${activeInternshipId}/activities`,
        )
      ).data,
  });

  const evaluationsQuery = useQuery({
    queryKey: ['interns', 'evaluations', activeCompanyId, activeInternshipId],
    enabled: Boolean(activeCompanyId && activeInternshipId),
    queryFn: async () =>
      (
        await apiFetch<InternEvaluationDto[]>(
          `/interns/internships/${activeInternshipId}/evaluations`,
        )
      ).data,
  });

  const regForm = useForm<RegisterInternInput>({
    resolver: zodResolver(registerInternSchema),
    defaultValues: {
      internshipType: 'ACADEMIC',
      startDate: new Date().toISOString().slice(0, 10),
      expectedEndDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (values: RegisterInternInput) =>
      (
        await apiFetch<InternSummaryDto>('/interns', {
          method: 'POST',
          body: JSON.stringify({
            ...values,
            branchId: values.branchId || undefined,
          }),
        })
      ).data,
    onSuccess: (created) => {
      setRegisterOpen(false);
      regForm.reset();
      setFeedback(`Intern ${created.internCode} registered and invitation queued.`);
      setSelectedIntern(created);
      void queryClient.invalidateQueries({ queryKey: ['interns', activeCompanyId] });
    },
  });

  const createActivityMutation = useMutation({
    mutationFn: async (submitImmediately: boolean) =>
      (
        await apiFetch<DailyActivityDto>(
          `/interns/internships/${activeInternshipId}/activities`,
          {
            method: 'POST',
            body: JSON.stringify({
              activityDate,
              activitiesPerformed,
              skillsAcquired: skillsAcquired || undefined,
              submitImmediately,
            }),
          },
        )
      ).data,
    onSuccess: () => {
      setActivityModalOpen(false);
      setActivitiesPerformed('');
      setSkillsAcquired('');
      setFeedback('Daily activity saved.');
      void queryClient.invalidateQueries({
        queryKey: ['interns', 'activities', activeCompanyId, activeInternshipId],
      });
    },
  });

  const reviewActivityMutation = useMutation({
    mutationFn: async ({
      activityId,
      decision,
    }: {
      activityId: string;
      decision: 'APPROVED' | 'REVISION_REQUESTED';
    }) =>
      (
        await apiFetch(`/interns/activities/${activityId}/review`, {
          method: 'POST',
          body: JSON.stringify({
            decision,
            feedback:
              decision === 'APPROVED'
                ? 'Approved by supervisor.'
                : 'Please revise and resubmit with more detail.',
          }),
        })
      ).data,
    onSuccess: () => {
      setFeedback('Activity review recorded.');
      void queryClient.invalidateQueries({
        queryKey: ['interns', 'activities', activeCompanyId, activeInternshipId],
      });
    },
  });

  const createEvalMutation = useMutation({
    mutationFn: async () =>
      (
        await apiFetch<InternEvaluationDto>(
          `/interns/internships/${activeInternshipId}/evaluations`,
          {
            method: 'POST',
            body: JSON.stringify({
              title: evalTitle,
              criteriaScores: [{ criterion: 'Overall Performance', maxScore: 100, score: evalScore }],
              summaryFeedback: evalFeedback,
              isFinal: false,
            }),
          },
        )
      ).data,
    onSuccess: () => {
      setEvalModalOpen(false);
      setEvalFeedback('');
      setFeedback('Intern evaluation recorded.');
      void queryClient.invalidateQueries({
        queryKey: ['interns', 'evaluations', activeCompanyId, activeInternshipId],
      });
    },
  });

  const interns = internsQuery.data ?? [];
  const branches = branchesQuery.data ?? [];
  const isSelfIntern =
    selectedIntern &&
    currentMembershipId &&
    selectedIntern.companyMembershipId === currentMembershipId;

  return (
    <div className="space-y-6">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {(registerMutation.isError ||
        createActivityMutation.isError ||
        reviewActivityMutation.isError ||
        createEvalMutation.isError) && (
        <Alert variant="error">
          {((registerMutation.error ||
            createActivityMutation.error ||
            reviewActivityMutation.error ||
            createEvalMutation.error) as ApiClientError)?.message ?? 'Operation failed.'}
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Intern Directory &amp; Programmes</CardTitle>
            <CardDescription>
              Onboard interns, track internship lifecycles, daily activities, and evaluations.
            </CardDescription>
          </div>
          <PermissionGate
            permissions={permissions}
            requireAll={[PERMISSION_CODES.INTERNS_CREATE]}
          >
            <Button variant="primary" size="sm" onClick={() => setRegisterOpen(true)}>
              <Plus className="mr-1 inline h-4 w-4" aria-hidden="true" />
              Register Intern
            </Button>
          </PermissionGate>
        </CardHeader>

        <CardContent>
          {internsQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : interns.length === 0 ? (
            <EmptyState
              icon={<GraduationCap className="h-5 w-5" />}
              title="No interns registered"
              description="Register an intern to generate a globally unique Intern ID and send an activation invitation."
            />
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Intern ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Programme / Title</TableHead>
                    <TableHead>Branch</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Workspace</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {interns.map((intern) => (
                    <TableRow key={intern.id}>
                      <TableCell className="font-mono text-xs font-semibold text-forest">
                        {intern.internCode}
                      </TableCell>
                      <TableCell className="font-medium">
                        {intern.firstName} {intern.lastName}
                      </TableCell>
                      <TableCell className="text-xs text-muted">
                        {intern.activeInternship?.title ?? '—'}
                      </TableCell>
                      <TableCell className="text-xs text-muted">
                        {intern.branchName ?? 'Company-wide'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            intern.activeInternship?.status === 'ACTIVE' ||
                            intern.activeInternship?.status === 'EXTENDED'
                              ? 'success'
                              : intern.activeInternship?.status === 'COMPLETED'
                                ? 'sage'
                                : 'warning'
                          }
                        >
                          {intern.activeInternship?.status ?? intern.membershipStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedIntern(intern)}
                        >
                          Open Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {selectedIntern && selectedIntern.activeInternship && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Daily Activities — {selectedIntern.internCode}</CardTitle>
                <CardDescription>
                  {selectedIntern.activeInternship.title} (
                  {selectedIntern.activeInternship.startDate} →{' '}
                  {selectedIntern.activeInternship.expectedEndDate})
                </CardDescription>
              </div>
              {isSelfIntern && (
                <Button variant="primary" size="sm" onClick={() => setActivityModalOpen(true)}>
                  <ClipboardCheck className="mr-1 inline h-4 w-4" aria-hidden="true" />
                  Log Activity
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {activitiesQuery.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : (activitiesQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted">No daily activities logged yet.</p>
              ) : (
                activitiesQuery.data?.map((act) => (
                  <div key={act.id} className="rounded-md border border-sage bg-ivory p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-forest">{act.activityDate}</span>
                      <Badge
                        variant={
                          act.status === 'APPROVED'
                            ? 'success'
                            : act.status === 'REJECTED'
                              ? 'danger'
                              : 'terracotta'
                        }
                      >
                        {act.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-charcoal">{act.activitiesPerformed}</p>
                    {(act.status === 'SUBMITTED' || act.status === 'RESUBMITTED') && (
                      <PermissionGate
                        permissions={permissions}
                        requireAll={[PERMISSION_CODES.INTERNS_UPDATE]}
                      >
                        <div className="mt-2 flex gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() =>
                              reviewActivityMutation.mutate({
                                activityId: act.id,
                                decision: 'APPROVED',
                              })
                            }
                          >
                            Approve
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              reviewActivityMutation.mutate({
                                activityId: act.id,
                                decision: 'REVISION_REQUESTED',
                              })
                            }
                          >
                            Request Revision
                          </Button>
                        </div>
                      </PermissionGate>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Evaluations &amp; Feedback</CardTitle>
                <CardDescription>Configurable criteria and supervisor assessments.</CardDescription>
              </div>
              <PermissionGate
                permissions={permissions}
                requireAll={[PERMISSION_CODES.INTERNS_EVALUATE]}
              >
                <Button variant="accent" size="sm" onClick={() => setEvalModalOpen(true)}>
                  <Award className="mr-1 inline h-4 w-4" aria-hidden="true" />
                  Evaluate
                </Button>
              </PermissionGate>
            </CardHeader>
            <CardContent className="space-y-3">
              {evaluationsQuery.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : (evaluationsQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted">No evaluations recorded yet.</p>
              ) : (
                evaluationsQuery.data?.map((ev) => (
                  <div key={ev.id} className="rounded-md border border-sage bg-ivory p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-forest">{ev.title}</span>
                      {ev.overallScore !== null && (
                        <Badge variant="forest">{ev.overallScore}%</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-charcoal">{ev.summaryFeedback}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register Intern"
        description="Generates a globally unique Intern ID and sends an activation invitation."
        size="lg"
      >
        <form
          onSubmit={regForm.handleSubmit((values) => registerMutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="First Name"
              required
              error={regForm.formState.errors.firstName?.message}
              {...regForm.register('firstName')}
            />
            <Input
              label="Last Name"
              required
              error={regForm.formState.errors.lastName?.message}
              {...regForm.register('lastName')}
            />
          </div>
          <Input
            label="Email Address"
            type="email"
            required
            error={regForm.formState.errors.email?.message}
            {...regForm.register('email')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Internship Title"
              placeholder="Software Engineering Intern"
              required
              error={regForm.formState.errors.title?.message}
              {...regForm.register('title')}
            />
            <Select
              label="Branch (Optional)"
              placeholder="Company-wide"
              options={branches.map((b) => ({ value: b.id, label: `${b.name} (${b.code})` }))}
              {...regForm.register('branchId')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Start Date"
              type="date"
              required
              error={regForm.formState.errors.startDate?.message}
              {...regForm.register('startDate')}
            />
            <Input
              label="Expected End Date"
              type="date"
              required
              error={regForm.formState.errors.expectedEndDate?.message}
              {...regForm.register('expectedEndDate')}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={registerMutation.isPending}>
              Register Intern
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={activityModalOpen}
        onClose={() => setActivityModalOpen(false)}
        title="Log Daily Activity"
      >
        <div className="space-y-4">
          <Input
            label="Activity Date"
            type="date"
            value={activityDate}
            onChange={(e) => setActivityDate(e.target.value)}
            required
          />
          <Textarea
            label="Activities Performed"
            value={activitiesPerformed}
            onChange={(e) => setActivitiesPerformed(e.target.value)}
            required
          />
          <Input
            label="Skills Acquired"
            value={skillsAcquired}
            onChange={(e) => setSkillsAcquired(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => createActivityMutation.mutate(false)}
              loading={createActivityMutation.isPending}
            >
              Save Draft
            </Button>
            <Button
              variant="primary"
              onClick={() => createActivityMutation.mutate(true)}
              loading={createActivityMutation.isPending}
            >
              Submit for Review
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={evalModalOpen}
        onClose={() => setEvalModalOpen(false)}
        title="Record Internship Evaluation"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createEvalMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Evaluation Title"
            value={evalTitle}
            onChange={(e) => setEvalTitle(e.target.value)}
            required
          />
          <Input
            label="Overall Score (%)"
            type="number"
            min={0}
            max={100}
            value={evalScore}
            onChange={(e) => setEvalScore(Number(e.target.value))}
            required
          />
          <Textarea
            label="Summary Feedback"
            value={evalFeedback}
            onChange={(e) => setEvalFeedback(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEvalModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={createEvalMutation.isPending}>
              Save Evaluation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
