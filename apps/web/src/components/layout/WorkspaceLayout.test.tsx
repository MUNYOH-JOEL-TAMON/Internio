import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { WorkspaceLayout } from './WorkspaceLayout';

describe('WorkspaceLayout', () => {
  it('renders navigation items, workspace content, and mobile drawer toggle', () => {
    render(
      <MemoryRouter>
        <WorkspaceLayout
          workspaceName="Acme Corp"
          roleLabel="Company Admin"
          navItems={[
            { to: '/dashboard', label: 'Dashboard' },
            { to: '/branches', label: 'Branches' },
          ]}
        >
          <div>Main Workspace Body</div>
        </WorkspaceLayout>
      </MemoryRouter>,
    );

    expect(screen.getByText('Main Workspace Body')).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('dialog', { name: 'Mobile navigation' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(screen.queryByRole('dialog', { name: 'Mobile navigation' })).not.toBeInTheDocument();
  });
});
