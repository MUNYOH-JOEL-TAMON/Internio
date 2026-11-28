import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../app/AuthProvider';
import { LoginPage } from './LoginPage';
import { RegisterCompanyPage } from './RegisterCompanyPage';

describe('Authentication Pages', () => {
  it('validates and submits company registration form', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: string) => {
      if (input.includes('/auth/refresh')) {
        return {
          ok: false,
          status: 401,
          json: async () => ({
            success: false,
            message: 'No session',
            code: 'AUTH_REQUIRED',
            errors: [],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          success: true,
          message: 'Company registered',
          data: {
            companyId: 'comp-1',
            companySlug: 'acme-cm',
            email: 'admin@acme.cm',
            verificationRequired: true,
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/register-company']}>
          <Routes>
            <Route path="/register-company" element={<RegisterCompanyPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Company Name/i), {
      target: { value: 'Acme CM' },
    });
    fireEvent.change(screen.getByLabelText(/First Name/i), {
      target: { value: 'Joel' },
    });
    fireEvent.change(screen.getByLabelText(/Last Name/i), {
      target: { value: 'Ndong' },
    });
    fireEvent.change(screen.getByLabelText(/Admin Email/i), {
      target: { value: 'admin@acme.cm' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'Password123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Company Account/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Verify your email to activate your workspace/i),
      ).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });

  it('submits unified login and routes multi-company users to workspace selection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: string) => {
        if (input.includes('/auth/refresh')) {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              message: 'No session',
              code: 'AUTH_REQUIRED',
              errors: [],
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            success: true,
            message: 'Signed in',
            data: {
              accessToken: 'jwt-token',
              user: {
                id: 'u-1',
                email: 'user@acme.cm',
                internLoginId: null,
                firstName: 'Joel',
                lastName: 'Ndong',
                isPlatformAdmin: false,
                emailVerifiedAt: new Date().toISOString(),
              },
              memberships: [
                {
                  membershipId: 'm-1',
                  companyId: 'c-1',
                  companyName: 'Company One',
                  companySlug: 'company-one',
                  companyStatus: 'ACTIVE',
                  defaultTimezone: 'Africa/Douala',
                  membershipStatus: 'ACTIVE',
                  isOwner: true,
                },
                {
                  membershipId: 'm-2',
                  companyId: 'c-2',
                  companyName: 'Company Two',
                  companySlug: 'company-two',
                  companyStatus: 'ACTIVE',
                  defaultTimezone: 'Europe/London',
                  membershipStatus: 'ACTIVE',
                  isOwner: false,
                },
              ],
              activeCompanyId: null,
            },
          }),
        };
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/workspaces" element={<div>Workspace Selector View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Email or Intern ID/i), {
      target: { value: 'user@acme.cm' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByText('Workspace Selector View')).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });
});
