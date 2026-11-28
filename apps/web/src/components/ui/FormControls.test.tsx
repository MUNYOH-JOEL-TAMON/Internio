import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Input } from './Input';
import { Select } from './Select';

describe('Form Controls', () => {
  it('renders Input label, hint, and error alert with aria-invalid', () => {
    const { rerender } = render(
      <Input label="Work Email" hint="Use your company email" required />,
    );

    const input = screen.getByLabelText(/Work Email/);
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(screen.getByText('Use your company email')).toBeInTheDocument();

    rerender(<Input label="Work Email" error="Email is invalid" required />);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Email is invalid');
  });

  it('renders Select options and error state', () => {
    render(
      <Select
        label="Timezone"
        placeholder="Select timezone"
        error="Timezone is required"
        options={[
          { value: 'Africa/Douala', label: 'Africa/Douala' },
          { value: 'Europe/London', label: 'Europe/London' },
        ]}
      />,
    );

    const select = screen.getByLabelText('Timezone');
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('option', { name: 'Africa/Douala' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Timezone is required');
  });
});
