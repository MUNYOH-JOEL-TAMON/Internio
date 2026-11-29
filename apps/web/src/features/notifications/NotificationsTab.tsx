import type { NotificationCenterDto, NotificationPreferenceDto } from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '../../components/shared';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../../components/ui';
import { apiFetch } from '../../lib/apiClient';

export function NotificationsTab({ activeCompanyId }: { activeCompanyId: string | null }) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', activeCompanyId],
    queryFn: async () => (await apiFetch<NotificationCenterDto>('/notifications')).data,
    enabled: Boolean(activeCompanyId),
  });

  const prefsQuery = useQuery({
    queryKey: ['notifications', 'preferences', activeCompanyId],
    queryFn: async () =>
      (await apiFetch<NotificationPreferenceDto>('/notifications/preferences')).data,
    enabled: Boolean(activeCompanyId),
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) =>
      (await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' })).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications', activeCompanyId] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: async () =>
      (await apiFetch('/notifications/read-all', { method: 'POST' })).data,
    onSuccess: () => {
      setFeedback('All notifications marked as read.');
      void queryClient.invalidateQueries({ queryKey: ['notifications', activeCompanyId] });
    },
  });

  const updatePrefsMutation = useMutation({
    mutationFn: async (next: Partial<NotificationPreferenceDto>) =>
      (
        await apiFetch<NotificationPreferenceDto>('/notifications/preferences', {
          method: 'PATCH',
          body: JSON.stringify(next),
        })
      ).data,
    onSuccess: () => {
      setFeedback('Notification preferences saved.');
      void queryClient.invalidateQueries({
        queryKey: ['notifications', 'preferences', activeCompanyId],
      });
    },
  });

  const center = notificationsQuery.data;
  const prefs = prefsQuery.data;

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert variant="success" title="Updated">
          {feedback}
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#183D32]" />
              Notification Center
              {center && center.unreadCount > 0 && (
                <Badge variant="warning">{center.unreadCount} unread</Badge>
              )}
            </CardTitle>
            <CardDescription>
              Company reminders, workflow notifications, and subscription alerts.
            </CardDescription>
          </div>
          {center && center.unreadCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              loading={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              <CheckCheck className="mr-1.5 h-4 w-4" />
              Mark All Read
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {notificationsQuery.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : !center || center.items.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="No notifications"
              description="You are all caught up."
            />
          ) : (
            <div className="space-y-3">
              {center.items.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-2 rounded-lg border p-3 sm:flex-row sm:items-center ${
                    item.readAt ? 'border-[#D8E2D9] bg-white' : 'border-[#183D32]/30 bg-[#F7F5EF]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#292F2C]">{item.title}</span>
                      {!item.readAt && <Badge variant="success">New</Badge>}
                    </div>
                    <p className="mt-0.5 text-sm text-[#747B75]">{item.message}</p>
                    <p className="mt-1 text-xs text-[#747B75]">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {!item.readAt && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => markReadMutation.mutate(item.id)}
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {prefs && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-[#183D32]" />
              Delivery Preferences
            </CardTitle>
            <CardDescription>
              Control how you receive reminders and alerts in this workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-6">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[#292F2C]">
              <input
                type="checkbox"
                checked={prefs.inAppEnabled}
                onChange={(e) =>
                  updatePrefsMutation.mutate({ inAppEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#183D32]"
              />
              In-App Notifications Enabled
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[#292F2C]">
              <input
                type="checkbox"
                checked={prefs.emailEnabled}
                onChange={(e) =>
                  updatePrefsMutation.mutate({ emailEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#183D32]"
              />
              Email Notifications Enabled
            </label>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
