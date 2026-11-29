import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PermissionGate } from './PermissionGate';

describe('PermissionGate', () => {
  it('renders children when required permissions are present and hides otherwise', () => {
    const { rerender } = render(
      <PermissionGate
        permissions={['company.profile.read', 'company.settings.update']}
        requireAll={['company.settings.update']}
      >
        <button type="button">Save Settings</button>
      </PermissionGate>,
    );

    expect(screen.getByRole('button', { name: 'Save Settings' })).toBeInTheDocument();

    rerender(
      <PermissionGate
        permissions={['company.profile.read']}
        requireAll={['company.settings.update']}
        fallback={<span>Read-only access</span>}
      >
        <button type="button">Save Settings</button>
      </PermissionGate>,
    );

    expect(screen.queryByRole('button', { name: 'Save Settings' })).not.toBeInTheDocument();
    expect(screen.getByText('Read-only access')).toBeInTheDocument();
  });
});
