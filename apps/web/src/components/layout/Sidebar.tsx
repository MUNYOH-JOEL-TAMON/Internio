import { Building2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

export interface NavItem {
  to: string;
  label: string;
  icon?: ReactNode;
  badge?: string;
}

export interface SidebarProps {
  title?: string;
  subtitle?: string;
  items: NavItem[];
  footer?: ReactNode;
  onNavigate?: () => void;
}

export function Sidebar({
  title = 'Internio',
  subtitle = 'Workspace',
  items,
  footer,
  onNavigate,
}: SidebarProps) {
  return (
    <div className="flex h-full flex-col bg-forest text-white">
      <div className="flex items-center gap-3 border-b border-forest-light px-5 py-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-terracotta text-white">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold tracking-tight">{title}</p>
          <p className="truncate text-xs text-sage">{subtitle}</p>
        </div>
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta ${
                isActive
                  ? 'bg-forest-light text-white'
                  : 'text-sage hover:bg-forest-dark hover:text-white'
              }`
            }
          >
            <span className="flex items-center gap-3 truncate">
              {item.icon && <span className="shrink-0">{item.icon}</span>}
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge && (
              <span className="rounded bg-terracotta px-1.5 py-0.5 text-[11px] font-semibold text-white">
                {item.badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {footer && <div className="border-t border-forest-light p-4 text-xs text-sage">{footer}</div>}
    </div>
  );
}
