import {
  PERMISSION_CODES,
  type AttendanceSessionDto,
  type BranchDashboardDto,
  type BranchSummaryDto,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, LogIn, LogOut, MapPin, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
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
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

function statusBadgeVariant(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'CHECKED_OUT':
      return 'success';
    case 'CHECKED_IN':
      return 'warning';
    case 'LATE':
    case 'ABSENT':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function AttendanceTab({
  activeCompanyId,
  permissions,
}: {
  activeCompanyId: string | null;
  permissions: string[];
}) {
  const queryClient = useQueryClient();
  const [personType, setPersonType] = useState<'EMPLOYEE' | 'INTERN'>('EMPLOYEE');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [correctSession, setCorrectSession] = useState<AttendanceSessionDto | null>(null);
  const [correctStatus, setCorrectStatus] = useState('EXCUSED');
  const [correctReason, setCorrectReason] = useState('');

  const sessionsQuery = useQuery({
    queryKey: ['attendance', activeCompanyId],
    queryFn: async () => (await apiFetch<AttendanceSessionDto[]>('/attendance')).data,
    enabled: Boolean(activeCompanyId),
  });

  const canReadBranches = permissions.includes(PERMISSION_CODES.BRANCHES_READ);
  const branchesQuery = useQuery({
    queryKey: ['branches', 'with-locations', activeCompanyId],
    queryFn: async () => {
      const branches = (await apiFetch<BranchSummaryDto[]>('/branches')).data;
      return Promise.all(
        branches.map(async (b) => (await apiFetch<BranchDashboardDto>(`/branches/${b.id}`)).data),
      );
    },
    enabled: Boolean(activeCompanyId && canReadBranches),
  });

  const locationOptions = [
    { value: '', label: 'Auto / No fixed location' },
    ...(branchesQuery.data ?? []).flatMap((dash) =>
      dash.locations
        .filter((loc) => loc.isActive)
        .map((loc) => ({
          value: loc.id,
          label: `${dash.branch.name} — ${loc.name} (${loc.geofenceRadiusMeters}m)`,
        })),
    ),
  ];

  const checkInMutation = useMutation({
    mutationFn: async () => {
      setGeoError(null);
      let coords: {
        latitude?: number;
        longitude?: number;
        accuracyMeters?: number;
        capturedAt?: string;
      } = {};

      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 8000,
              maximumAge: 15000,
            }),
          );
          coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: Math.round(pos.coords.accuracy),
            capturedAt: new Date(pos.timestamp).toISOString(),
          };
        } catch {
          if (selectedLocationId) {
            throw new Error('Location permission is required to check in at a geofenced site.');
          }
        }
      }

      return (
        await apiFetch<AttendanceSessionDto>('/attendance/check-in', {
          method: 'POST',
          body: JSON.stringify({
            personType,
            ...(selectedLocationId ? { locationId: selectedLocationId } : {}),
            ...coords,
          }),
        })
      ).data;
    },
    onSuccess: (session) => {
      setFeedback(
        `Checked in (${session.personType}) for ${session.localDate}${
          session.checkInDistanceMeters != null
            ? ` — ${Math.round(session.checkInDistanceMeters)}m from site`
            : ''
        }.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['attendance', activeCompanyId] });
    },
    onError: (err) => {
      setGeoError(err instanceof Error ? err.message : 'Unable to check in');
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: async () => {
      setGeoError(null);
      return (
        await apiFetch<AttendanceSessionDto>('/attendance/check-out', {
          method: 'POST',
          body: JSON.stringify(selectedLocationId ? { locationId: selectedLocationId } : {}),
        })
      ).data;
    },
    onSuccess: (session) => {
      setFeedback(`Checked out for ${session.localDate}.`);
      void queryClient.invalidateQueries({ queryKey: ['attendance', activeCompanyId] });
    },
    onError: (err) => {
      setGeoError(err instanceof Error ? err.message : 'Unable to check out');
    },
  });

  const correctMutation = useMutation({
    mutationFn: async () =>
      (
        await apiFetch<AttendanceSessionDto>(`/attendance/${correctSession?.id}/correction`, {
          method: 'POST',
          body: JSON.stringify({
            newStatus: correctStatus,
            reason: correctReason,
          }),
        })
      ).data,
    onSuccess: () => {
      setCorrectSession(null);
      setCorrectReason('');
      setFeedback('Attendance correction recorded in audit log.');
      void queryClient.invalidateQueries({ queryKey: ['attendance', activeCompanyId] });
    },
  });

  const sessions = sessionsQuery.data ?? [];

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert variant="success" title="Attendance Updated">
          {feedback}
        </Alert>
      )}
      {geoError && (
        <Alert variant="error" title="Attendance Notice">
          {geoError}
        </Alert>
      )}

      <PermissionGate permissions={permissions} requireAll={[PERMISSION_CODES.ATTENDANCE_CHECKIN]}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#183D32]" />
              Geofenced Daily Check-In & Check-Out
            </CardTitle>
            <CardDescription>
              Check in from your browser GPS coordinates. Branch-local dates and geofence radii are
              validated server-side.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3 md:items-end">
            <Select
              label="Attendance Role"
              value={personType}
              onChange={(e) => setPersonType(e.target.value as 'EMPLOYEE' | 'INTERN')}
              options={[
                { value: 'EMPLOYEE', label: 'Employee' },
                { value: 'INTERN', label: 'Intern' },
              ]}
            />
            <Select
              label="Branch Location"
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              options={locationOptions}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => checkInMutation.mutate()}
                loading={checkInMutation.isPending}
                className="flex-1"
              >
                <LogIn className="mr-1.5 h-4 w-4" />
                Check In
              </Button>
              <Button
                variant="secondary"
                onClick={() => checkOutMutation.mutate()}
                loading={checkOutMutation.isPending}
                className="flex-1"
              >
                <LogOut className="mr-1.5 h-4 w-4" />
                Check Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </PermissionGate>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#183D32]" />
            Attendance Sessions
          </CardTitle>
          <CardDescription>
            Branch-local attendance history with GPS verification distance and audited adjustments.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sessionsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : sessionsQuery.error ? (
            <Alert variant="error" title="Could not load attendance sessions">
              {sessionsQuery.error instanceof ApiClientError
                ? sessionsQuery.error.message
                : 'Unexpected error loading attendance.'}
            </Alert>
          ) : sessions.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="No attendance sessions yet"
              description="Use the check-in panel above to record your first geofenced session."
            />
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Check-In</TableHead>
                    <TableHead>Check-Out</TableHead>
                    <TableHead>Distance</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium text-[#292F2C]">{s.localDate}</TableCell>
                      <TableCell>
                        <Badge variant="neutral">{s.personType}</Badge>
                      </TableCell>
                      <TableCell>{new Date(s.checkInAt).toLocaleTimeString()}</TableCell>
                      <TableCell>
                        {s.checkOutAt ? new Date(s.checkOutAt).toLocaleTimeString() : '—'}
                      </TableCell>
                      <TableCell>
                        {s.checkInDistanceMeters != null
                          ? `${Math.round(s.checkInDistanceMeters)} m`
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(s.status)}>
                          {s.status}
                          {s.isLate ? ' (Late)' : ''}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <PermissionGate
                          permissions={permissions}
                          requireAll={[PERMISSION_CODES.ATTENDANCE_CORRECT]}
                        >
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCorrectSession(s);
                              setCorrectStatus(s.status);
                            }}
                          >
                            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                            Correct
                          </Button>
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
        open={Boolean(correctSession)}
        onClose={() => setCorrectSession(null)}
        title="Audited Attendance Correction"
        description="Every manual adjustment is preserved with previous values and reason in the audit trail."
      >
        <div className="space-y-4">
          <Select
            label="Corrected Status"
            value={correctStatus}
            onChange={(e) => setCorrectStatus(e.target.value)}
            options={[
              { value: 'CHECKED_OUT', label: 'Checked Out' },
              { value: 'CHECKED_IN', label: 'Checked In' },
              { value: 'LATE', label: 'Late' },
              { value: 'EXCUSED', label: 'Excused' },
              { value: 'ABSENT', label: 'Absent' },
              { value: 'INCOMPLETE', label: 'Incomplete' },
            ]}
          />
          <Input
            label="Reason for Correction"
            placeholder="e.g. Approved client-site visit"
            value={correctReason}
            onChange={(e) => setCorrectReason(e.target.value)}
          />
          {correctMutation.error && (
            <Alert variant="error" title="Correction failed">
              {correctMutation.error instanceof Error
                ? correctMutation.error.message
                : 'Unable to apply correction'}
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCorrectSession(null)}>
              Cancel
            </Button>
            <Button
              disabled={correctReason.trim().length < 3}
              loading={correctMutation.isPending}
              onClick={() => correctMutation.mutate()}
            >
              Save Correction
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
