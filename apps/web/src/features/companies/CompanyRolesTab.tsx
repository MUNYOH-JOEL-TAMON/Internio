import {
  PERMISSION_CODES,
  type PermissionCatalogItemDto,
  type RoleSummaryDto,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { PermissionGate } from '../../components/shared';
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

export function CompanyRolesTab({
  activeCompanyId,
  permissions,
}: {
  activeCompanyId: string | null;
  permissions: string[];
}) {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [scopeType, setScopeType] = useState<'COMPANY' | 'ASSIGNED_BRANCHES' | 'OWN'>(
    'ASSIGNED_BRANCHES',
  );
  const [selectedPerms, setSelectedPerms] = useState<string[]>([
    PERMISSION_CODES.COMPANY_PROFILE_READ,
  ]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const rolesCatalogQuery = useQuery({
    queryKey: ['roles', 'catalog', activeCompanyId],
    enabled: Boolean(activeCompanyId),
    queryFn: async () => {
      const response = await apiFetch<{
        roles: RoleSummaryDto[];
        permissions: PermissionCatalogItemDto[];
      }>('/roles');
      return response.data;
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: async () =>
      (
        await apiFetch<RoleSummaryDto>('/roles', {
          method: 'POST',
          body: JSON.stringify({
            name: roleName,
            scopeType,
            permissionCodes: selectedPerms,
          }),
        })
      ).data,
    onSuccess: (created) => {
      setCreateOpen(false);
      setRoleName('');
      setFeedback(`Custom role "${created.name}" created.`);
      void queryClient.invalidateQueries({ queryKey: ['roles', 'catalog', activeCompanyId] });
    },
  });

  const togglePermission = (code: string) => {
    setSelectedPerms((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  };

  return (
    <div className="space-y-4">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {createRoleMutation.isError && (
        <Alert variant="error">
          {createRoleMutation.error instanceof ApiClientError
            ? createRoleMutation.error.message
            : 'Unable to create custom role.'}
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Company Roles &amp; Templates</CardTitle>
            <CardDescription>
              System role templates and company-defined custom roles.
            </CardDescription>
          </div>
          <PermissionGate
            permissions={permissions}
            requireAll={[PERMISSION_CODES.ROLES_MANAGE]}
          >
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1 inline h-4 w-4" aria-hidden="true" />
              Create Custom Role
            </Button>
          </PermissionGate>
        </CardHeader>
        <CardContent>
          {rolesCatalogQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role</TableHead>
                    <TableHead>Scope</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Permissions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rolesCatalogQuery.data?.roles.map((role) => (
                    <TableRow key={role.id}>
                      <TableCell className="font-medium">{role.name}</TableCell>
                      <TableCell>
                        <Badge variant="neutral">{role.scopeType}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={role.isSystem ? 'sage' : 'terracotta'}>
                          {role.isSystem ? 'System' : 'Custom'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted">
                        {role.permissionCodes.length} granted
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
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Custom Company Role"
        description="Compose a custom role from validated company permissions."
        size="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRoleMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Role Name"
              placeholder="Regional HR Coordinator"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              required
            />
            <Select
              label="Access Scope"
              value={scopeType}
              onChange={(e) =>
                setScopeType(e.target.value as 'COMPANY' | 'ASSIGNED_BRANCHES' | 'OWN')
              }
              options={[
                { value: 'COMPANY', label: 'Company-Wide' },
                { value: 'ASSIGNED_BRANCHES', label: 'Assigned Branches' },
                { value: 'OWN', label: 'Own Records Only' },
              ]}
            />
          </div>

          <div className="max-h-60 space-y-2 overflow-y-auto rounded-md border border-sage bg-ivory p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Company Permissions
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {rolesCatalogQuery.data?.permissions.map((perm) => (
                <label
                  key={perm.code}
                  className="flex cursor-pointer items-start gap-2 rounded bg-white p-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={selectedPerms.includes(perm.code)}
                    onChange={() => togglePermission(perm.code)}
                    className="mt-0.5 accent-forest"
                  />
                  <span>
                    <strong className="block text-charcoal">{perm.code}</strong>
                    <span className="text-muted">{perm.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={roleName.trim().length < 2 || selectedPerms.length === 0}
              loading={createRoleMutation.isPending}
            >
              Create Role
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
