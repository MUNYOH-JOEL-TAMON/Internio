import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthEntryPlaceholderPage } from '../auth/AuthEntryPlaceholderPage';
import { HomePage } from './HomePage';

function renderHomepageWithRoutes() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/register-company"
            element={<AuthEntryPlaceholderPage mode="register-company" />}
          />
          <Route path="/login" element={<AuthEntryPlaceholderPage mode="login" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('HomePage', () => {
  it('displays Internio modules from /public/plans and navigates to onboarding routes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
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
      }),
    );

    renderHomepageWithRoutes();

    await waitFor(() => {
      expect(screen.getByText('Daily activity reviews')).toBeInTheDocument();
      expect(screen.getByText('Leave ledgers')).toBeInTheDocument();
    });

    expect(screen.getByText('support@internio.app')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Create Company Account/i })[0]!);
    expect(
      screen.getByText(/Company self-registration and single-use email verification/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go to Sign In' }));
    expect(
      screen.getByText(/Unified authentication \(Email or Intern ID\)/i),
    ).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
