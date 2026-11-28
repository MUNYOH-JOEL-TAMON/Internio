import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { Modal } from './Modal';
import { Tabs } from './Tabs';

describe('Modal, ConfirmDialog, and Tabs', () => {
  it('opens Modal and closes via Escape key', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Edit Policy">
        <p>Modal content</p>
      </Modal>,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles ConfirmDialog confirm and cancel callbacks', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={onConfirm}
        title="Deactivate Branch"
        description="Historical records will be preserved."
        confirmLabel="Deactivate"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches tab panels cleanly', () => {
    render(
      <Tabs
        items={[
          { id: 'overview', label: 'Overview', content: <div>Overview Panel</div> },
          { id: 'logs', label: 'Audit Logs', content: <div>Audit Logs Panel</div> },
        ]}
      />,
    );

    expect(screen.getByText('Overview Panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Audit Logs' }));
    expect(screen.getByText('Audit Logs Panel')).toBeInTheDocument();
  });
});
