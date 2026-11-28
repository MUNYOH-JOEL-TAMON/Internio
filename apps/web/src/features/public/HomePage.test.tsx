import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../app/AuthProvider';
import { LoginPage } from '../auth/LoginPage';
import { RegisterCompanyPage } from '../auth/RegisterCompanyPage';
import { HomePage } from './HomePage';

function renderHomepageWithRoutes() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/register-company" element={<RegisterCompanyPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('HomePage', () => {
  it('displays Internio modules from /public/plans and navigates to onboarding routes', async () => {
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
            message: 'ok',
            data: {
              pricingStatus: 'configurable_by_platform',
              modules: [
                {
                  moduleCode: 'INTERN_MANAGEMENT',
                  name: 'Intern Management',
                  tagline: 'Internship lifecycle.',
                  purchasableIndependently: true,
                  isOptionalCapability: false,
                  pricingConfigured: false,
                  priceSummary: 'Module subscription',
                  trialSummary: 'Configurable free trial',
                  highlights: ['Daily activity reviews'],
                },
                {
                  moduleCode: 'EMPLOYEE_MANAGEMENT',
                  name: 'Employee Management',
                  tagline: 'Workforce lifecycle.',
                  purchasableIndependently: true,
                  isOptionalCapability: false,
                  pricingConfigured: false,
                  priceSummary: 'Module subscription',
                  trialSummary: 'Configurable free trial',
                  highlights: ['Leave ledgers'],
                },
              ],
            },
          }),
        };
      }),
    );

    renderHomepageWithRoutes();

    await waitFor(() => {
      expect(screen.getByText('Daily activity reviews')).toBeInTheDocument();
      expect(screen.getByText('Leave ledgers')).toBeInTheDocument();
    });

    expect(screen.getByText('support@internio.app')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Create Company Account/i })[0]!);
    expect(screen.getByLabelText(/Company Name/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByLabelText(/Email or Intern ID/i)).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
