import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

describe('App foundation shell', () => {
  it('renders Internio brand and foundation header', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          message: 'ok',
          data: {
            status: 'ok',
            service: 'internio-api',
            environment: 'test',
            timestamp: new Date().toISOString(),
            database: 'unconfigured',
          },
        }),
      }),
    );

    render(<App />);
    expect(screen.getByText('Internio')).toBeInTheDocument();
    expect(screen.getByText('Platform Workspace Foundation')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Design System' })).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
