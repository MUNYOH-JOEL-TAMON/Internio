import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsTab } from '../notifications/NotificationsTab';

describe('NotificationsTab', () => {
  it('renders notifications and unread badge from API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/notifications/preferences')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'ok',
            data: { inAppEnabled: true, emailEnabled: true, mutedCategories: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          message: 'ok',
          data: {
            unreadCount: 1,
            items: [
              {
                id: 'notif-1',
                type: 'INTERNSHIP_EXPIRY_REMINDER',
                title: 'Internship ending soon',
                message: 'INT-2026-001 ends next week.',
                readAt: null,
                createdAt: new Date().toISOString(),
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <NotificationsTab activeCompanyId="comp-1" />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Internship ending soon')).toBeInTheDocument();
      expect(screen.getByText('1 unread')).toBeInTheDocument();
      expect(screen.getByText('In-App Notifications Enabled')).toBeInTheDocument();
    });

    fetchSpy.mockRestore();
  });
});
