import { Building2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface PublicLayoutProps {
  children: ReactNode;
  headerActions?: ReactNode;
}

export function PublicLayout({ children, headerActions }: PublicLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-ivory text-charcoal">
      <header className="border-b border-sage bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-forest text-white">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-lg font-semibold tracking-tight text-forest">Internio</span>
              <p className="hidden text-xs text-muted sm:block">
                Unified Workforce &amp; Internship Management
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-3">{headerActions}</div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-sage bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:px-6">
          <p>Internio — Multi-Tenant Workforce &amp; Internship Platform</p>
          <p>UTC-backed timestamps • Role &amp; tenant isolated</p>
        </div>
      </footer>
    </div>
  );
}
