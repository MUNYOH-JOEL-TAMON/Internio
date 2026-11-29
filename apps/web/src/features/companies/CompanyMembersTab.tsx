import { zodResolver } from '@hookform/resolvers/zod';
import {
  inviteCompanyUserSchema,
  PERMISSION_CODES,
  type CompanyMemberSummaryDto,
  type InviteCompanyUserInput,
  type RoleSummaryDto,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ConfirmDialog, PermissionGate } from '../../components/shared';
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
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

export function CompanyMembersTab({
  activeCompanyId,
  permissions,
}: {
  activeCompanyId: string | null;
  permissions: string[];
}) {
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{
    member: CompanyMemberSummaryDto;
    nextStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ['memberships', activeCompanyId],
    enabled: Boolean(activeCompanyId),
    queryFn: async () => (await apiFetch<CompanyMemberSummaryDto[]>('/memberships')).data,
  });

  const rolesQuery = useQuery({
    queryKey: ['roles', 'catalog', activeCompanyId],
    enabled: Boolean(activeCompanyId && permissions.includes(PERMISSION_CODES.ROLES_READ)),
    queryFn: async () => (await apiFetch<{ roles: RoleSummaryDto[] }>('/roles')).data.roles,
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<InviteCompanyUserInput>({
    resolver: zodResolver(inviteCompanyUserSchema),
    defaultValues: { roleIds: [] },
  });

  const inviteMutation = useMutation({
    mutationFn: async (values: InviteCompanyUserInput) =>
      (
        await apiFetch<CompanyMemberSummaryDto>('/memberships/invite', {
          method: 'POST',
          body: JSON.stringify(values),
        })
      ).data,
    onSuccess: (created) => {
      setInviteOpen(false);
      reset();
      setFeedback(`Invitation processed for ${created.email}.`);
      void queryClient.invalidateQueries({ queryKey: ['memberships', activeCompanyId] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      membershipId,
      status,
    }: {
      membershipId: string;
      status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
    }) =>
      (
        await apiFetch<CompanyMemberSummaryDto>(`/memberships/${membershipId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        })
      ).data,
    onSuccess: (updated) => {
      setStatusTarget(null);
      setFeedback(`${updated.email} membership updated to ${updated.membershipStatus}.`);
      void queryClient.invalidateQueries({ queryKey: ['memberships', activeCompanyId] });
    },
  });

  const roles = rolesQuery.data ?? [];

  return (
    <div className="space-y-4">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {(inviteMutation.isError || statusMutation.isError) && (
        <Alert variant="error">
          {(inviteMutation.error || statusMutation.error) instanceof ApiClientError
            ? ((inviteMutation.error || statusMutation.error) as ApiClientError).message
            : 'Operation failed.'}
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Team &amp; Workspace Members</CardTitle>
            <CardDescription>
              Invite administrators and staff, and manage membership access states.
            </CardDescription>
          </div>
          <PermissionGate
            permissions={permissions}
            requireAll={[PERMISSION_CODES.USERS_INVITE]}
          >
            <Button variant="primary" size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus className="mr-1 inline h-4 w-4" aria-hidden="true" />
              Invite User
            </Button>
          </PermissionGate>
        </CardHeader>
        <CardContent>
          {membersQuery.isLoading ? (
            <Skeleton className="h-36 w-full" />
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {membersQuery.data?.map((member) => (
                    <TableRow key={member.membershipId}>
                      <TableCell className="font-medium">
                        {member.firstName} {member.lastName}
                      </TableCell>
                      <TableCell className="text-xs text-muted">{member.email}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {member.roles.map((r) => (
                            <Badge key={r.id} variant="sage">
                              {r.name}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            member.membershipStatus === 'ACTIVE'
                              ? 'success'
                              : member.membershipStatus === 'INVITED'
                                ? 'terracotta'
                                : 'danger'
                          }
                        >
                          {member.membershipStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <PermissionGate
                          permissions={permissions}
                          requireAll={[PERMISSION_CODES.USERS_MANAGE]}
                        >
                          {!member.isOwner && (
                            <div className="flex gap-2">
                              {member.membershipStatus !== 'ACTIVE' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    setStatusTarget({ member, nextStatus: 'ACTIVE' })
                                  }
                                >
                                  Activate
                                </Button>
                              )}
                              {member.membershipStatus === 'ACTIVE' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    setStatusTarget({ member, nextStatus: 'SUSPENDED' })
                                  }
                                >
                                  Suspend
                                </Button>
                              )}
                            </div>
                          )}
                        </PermissionGate>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite User to Company"
        description="Sends a single-use activation link or adds an existing Internio user."
      >
        <form
          onSubmit={handleSubmit((values) => inviteMutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="First Name"
              required
              error={errors.firstName?.message}
              {...register('firstName')}
            />
            <Input
              label="Last Name"
              required
              error={errors.lastName?.message}
              {...register('lastName')}
            />
          </div>
          <Input
            label="Email Address"
            type="email"
            required
            error={errors.email?.message}
            {...register('email')}
          />
          <Select
            label="Initial Role"
            required
            placeholder="Select a role"
            options={roles.map((r) => ({ value: r.id, label: `${r.name} (${r.scopeType})` }))}
            error={errors.roleIds?.message}
            onChange={(e) => {
              const val = e.target.value;
              setValue('roleIds', val ? [val] : [], { shouldValidate: true });
            }}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={inviteMutation.isPending}>
              Send Invitation
            </Button>
          </div>
        </form>
      </Modal>

      {statusTarget && (
        <ConfirmDialog
          open={Boolean(statusTarget)}
          onClose={() => setStatusTarget(null)}
          onConfirm={() =>
            statusMutation.mutate({
              membershipId: statusTarget.member.membershipId,
              status: statusTarget.nextStatus,
            })
          }
          title={`${statusTarget.nextStatus === 'ACTIVE' ? 'Activate' : 'Suspend'} ${statusTarget.member.email}`}
          description="Membership access changes take effect immediately while preserving historical records."
          confirmLabel={statusTarget.nextStatus === 'ACTIVE' ? 'Activate' : 'Suspend'}
          variant={statusTarget.nextStatus === 'ACTIVE' ? 'primary' : 'danger'}
          loading={statusMutation.isPending}
        />
      )}
    </div>
  );
}
