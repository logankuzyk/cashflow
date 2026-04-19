import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Check } from 'lucide-react';
import { useState } from 'react';

import { categoriesApi, type CategoryTreeNode } from '@/api/categories';
import { cn } from '@/lib/cn';

type CategoryPickerProps = {
  value: string | null;
  onChange: (categoryId: string | null) => void;
  excludeId?: string;
};

function CategoryNode({
  depth,
  excludeId,
  node,
  onSelect,
  selectedId,
}: {
  node: CategoryTreeNode;
  depth: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  excludeId?: string;
}) {
  const [isExpanded, setIsExpanded] = useState(depth < 1);
  const isSelected = selectedId === node.id;
  const isExcluded = node.id === excludeId;

  if (isExcluded) return null;

  return (
    <div>
      <button
        type="button"
        className={cn(
          'w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors text-left',
          isSelected
            ? 'bg-accent-muted text-accent'
            : 'text-text-primary hover:bg-bg-elevated',
        )}
        style={{ paddingLeft: `${12 + depth * 20}px` }}
        onClick={() => onSelect(node.id)}
      >
        {node.children.length > 0 && (
          <ChevronRight
            size={14}
            className={cn(
              'transition-transform flex-shrink-0',
              isExpanded && 'rotate-90',
            )}
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded(!isExpanded);
            }}
          />
        )}
        {node.children.length === 0 && <span className="w-3.5" />}
        <span className="flex-1 truncate">{node.name}</span>
        {isSelected && <Check size={14} className="text-accent flex-shrink-0" />}
      </button>
      {isExpanded &&
        node.children.map((child) => (
          <CategoryNode
            key={child.id}
            node={child}
            depth={depth + 1}
            selectedId={selectedId}
            onSelect={onSelect}
            excludeId={excludeId}
          />
        ))}
    </div>
  );
}

export function CategoryPicker({ excludeId, onChange, value }: CategoryPickerProps) {
  const { data } = useQuery({
    queryFn: () => categoriesApi.list(),
    queryKey: ['categories'],
  });

  const categories = data?.data ?? [];

  return (
    <div className="max-h-64 overflow-y-auto rounded-lg border border-border bg-bg-card p-1">
      <button
        type="button"
        className={cn(
          'w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors text-left',
          value === null
            ? 'bg-accent-muted text-accent'
            : 'text-text-secondary hover:bg-bg-elevated',
        )}
        onClick={() => onChange(null)}
      >
        <span className="w-3.5" />
        <span className="flex-1 italic">None (Uncategorized)</span>
        {value === null && <Check size={14} className="text-accent" />}
      </button>
      {categories.map((node) => (
        <CategoryNode
          key={node.id}
          node={node}
          depth={0}
          selectedId={value}
          onSelect={onChange}
          excludeId={excludeId}
        />
      ))}
    </div>
  );
}
