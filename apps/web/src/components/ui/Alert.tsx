import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  className?: string;
}

const ALERT_STYLES: Record<AlertVariant, { container: string; icon: typeof Info }> = {
  info: {
    container: 'border-sage bg-sage-light text-forest',
    icon: Info,
  },
  success: {
    container: 'border-success/30 bg-success-bg text-success',
    icon: CheckCircle2,
  },
  warning: {
    container: 'border-warning/30 bg-warning-bg text-warning',
    icon: AlertTriangle,
  },
  error: {
    container: 'border-danger/30 bg-danger-bg text-danger',
    icon: AlertCircle,
  },
};

export function Alert({ variant = 'info', title, children, className = '' }: AlertProps) {
  const { container, icon: Icon } = ALERT_STYLES[variant];

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex gap-3 rounded-md border p-4 text-sm ${container} ${className}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
