import type { HTMLAttributes } from 'react';

export type BadgeVariant =
  'neutral' | 'forest' | 'terracotta' | 'sage' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-sage bg-ivory text-charcoal',
  forest: 'border-forest bg-forest text-white',
  terracotta: 'border-terracotta/30 bg-terracotta/10 text-terracotta-dark',
  sage: 'border-sage bg-sage-light text-forest',
  success: 'border-success/20 bg-success-bg text-success',
  warning: 'border-warning/20 bg-warning-bg text-warning',
  danger: 'border-danger/20 bg-danger-bg text-danger',
};

export function Badge({ variant = 'neutral', className = '', ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
