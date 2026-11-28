import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('App routing and public homepage', () => {
  it('renders the public homepage at / and loads module plans', async () => {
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
            message: 'Public module plans retrieved',
            data: {
              pricingStatus: 'configurable_by_platform',
              modules: [
                {
                  moduleCode: 'INTERN_MANAGEMENT',
                  name: 'Intern Management',
                  tagline: 'End-to-end internship programmes.',
                  purchasableIndependently: true,
                  isOptionalCapability: false,
                  pricingConfigured: false,
                  priceSummary: 'Module subscription',
                  trialSummary: 'Configurable free trial',
                  highlights: ['Unique Intern ID'],
                },
              ],
            },
          }),
        };
      }),
    );

    render(<App />);

    expect(screen.getByText('Internio')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Manage interns, employees, and branches in one structured workspace/i,
      }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Unique Intern ID')).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });
});
