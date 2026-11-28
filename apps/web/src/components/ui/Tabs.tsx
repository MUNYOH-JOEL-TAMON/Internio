import { useId, useState, type ReactNode } from 'react';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  defaultTabId?: string;
  activeTabId?: string;
  onTabChange?: (tabId: string) => void;
  className?: string;
}

export function Tabs({ items, defaultTabId, activeTabId, onTabChange, className = '' }: TabsProps) {
  const baseId = useId();
  const [internalActive, setInternalActive] = useState<string>(defaultTabId ?? items[0]?.id ?? '');

  const currentId = activeTabId ?? internalActive;
  const activeItem = items.find((item) => item.id === currentId) ?? items[0];

  const handleSelect = (tabId: string) => {
    if (activeTabId === undefined) {
      setInternalActive(tabId);
    }
    onTabChange?.(tabId);
  };

  if (items.length === 0) return null;

  return (
    <div className={className}>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-sage">
        {items.map((item) => {
          const isSelected = item.id === activeItem?.id;
          return (
            <button
              key={item.id}
              id={`${baseId}-tab-${item.id}`}
              role="tab"
              type="button"
              disabled={item.disabled}
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.id}`}
              onClick={() => handleSelect(item.id)}
              className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:cursor-not-allowed disabled:opacity-50 ${
                isSelected
                  ? 'border-forest text-forest'
                  : 'border-transparent text-muted hover:border-sage hover:text-charcoal'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          className="pt-4"
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
