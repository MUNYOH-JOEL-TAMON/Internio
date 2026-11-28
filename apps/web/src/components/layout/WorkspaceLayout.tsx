import { Menu } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar, type NavItem } from './Sidebar';

export interface WorkspaceLayoutProps {
  workspaceName?: string;
  roleLabel?: string;
  navItems: NavItem[];
  headerSlot?: ReactNode;
  sidebarFooter?: ReactNode;
  children: ReactNode;
}

export function WorkspaceLayout({
  workspaceName = 'Internio',
  roleLabel = 'Workspace',
  navItems,
  headerSlot,
  sidebarFooter,
  children,
}: WorkspaceLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-ivory text-charcoal">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <Sidebar
            title={workspaceName}
            subtitle={roleLabel}
            items={navItems}
            footer={sidebarFooter}
          />
        </div>
      </aside>

      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Sidebar
          title={workspaceName}
          subtitle={roleLabel}
          items={navItems}
          footer={sidebarFooter}
          onNavigate={() => setDrawerOpen(false)}
        />
      </MobileDrawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-sage bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md border border-sage p-2 text-charcoal hover:bg-ivory lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-forest lg:hidden">{workspaceName}</span>
          </div>
          <div className="flex flex-1 items-center justify-end gap-3">{headerSlot}</div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
