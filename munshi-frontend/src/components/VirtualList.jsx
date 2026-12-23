import React, { useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

const VirtualList = ({
  items = [],
  renderItem,
  itemHeight = 60,
  height     = 500,
  className  = '',
  emptyText  = 'Koi data nahi mila',
}) => {
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count:           items.length,
    getScrollElement: () => parentRef.current,
    estimateSize:    () => itemHeight,
    overscan:        5, // extra 5 items buffer — smooth scroll ke liye
  });

  if (!items.length) {
    return (
      <div className={`flex items-center justify-center text-slate-400 text-sm ${className}`}
           style={{ height }}>
        {emptyText}
      </div>
    );
  }

  return (
    <div
      ref={parentRef}
      className={`overflow-auto ${className}`}
      style={{ height }}
    >
      {/* Total height container — scrollbar sahi size ka hoga */}
      <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
        {rowVirtualizer.getVirtualItems().map(virtualRow => (
          <div
            key={virtualRow.index}
            style={{
              position:  'absolute',
              top:       0,
              left:      0,
              width:     '100%',
              height:    `${virtualRow.size}px`,
              transform: `translateY(${virtualRow.start}px)`,
            }}
          >
            {renderItem(items[virtualRow.index], virtualRow.index)}
          </div>
        ))}
      </div>
    </div>
  );
};

export default VirtualList;


export const VirtualTable = ({
  items      = [],
  columns    = [], // [{ key, label, width?, render? }]
  rowHeight  = 52,
  height     = 500,
  emptyText  = 'Koi data nahi mila',
  onRowClick,
}) => {
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count:            items.length,
    getScrollElement: () => parentRef.current,
    estimateSize:     () => rowHeight,
    overscan:         8,
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Table header — sticky, bahar scroll nahi hoga */}
      <div className="flex bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
        {columns.map(col => (
          <div
            key={col.key}
            className="px-4 py-3 text-xs font-black text-slate-500 uppercase tracking-wider"
            style={{ width: col.width || 'auto', flex: col.width ? 'none' : 1 }}
          >
            {col.label}
          </div>
        ))}
      </div>

      {/* Virtual rows */}
      {items.length === 0 ? (
        <div className="flex items-center justify-center text-slate-400 text-sm py-12">
          {emptyText}
        </div>
      ) : (
        <div ref={parentRef} style={{ height, overflow: 'auto' }}>
          <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
            {rowVirtualizer.getVirtualItems().map(virtualRow => {
              const item = items[virtualRow.index];
              return (
                <div
                  key={virtualRow.index}
                  onClick={() => onRowClick?.(item)}
                  style={{
                    position:  'absolute',
                    top:       0,
                    left:      0,
                    width:     '100%',
                    height:    `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className={`flex items-center border-b border-slate-50
                    ${virtualRow.index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                    ${onRowClick ? 'hover:bg-blue-50 cursor-pointer' : ''}
                    transition-colors`}
                >
                  {columns.map(col => (
                    <div
                      key={col.key}
                      className="px-4 text-sm text-slate-700 truncate"
                      style={{ width: col.width || 'auto', flex: col.width ? 'none' : 1 }}
                    >
                      {col.render
                        ? col.render(item[col.key], item)
                        : item[col.key] ?? '—'
                      }
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const VirtualGrid = ({
  items       = [],
  renderItem,
  columns     = 3,      // kitne columns
  itemHeight  = 120,    // ek card ki height
  height      = 500,
  emptyText   = 'Koi data nahi mila',
}) => {
  const parentRef = useRef(null);

  // Grid rows me convert karo
  const rows = [];
  for (let i = 0; i < items.length; i += columns) {
    rows.push(items.slice(i, i + columns));
  }

  const rowVirtualizer = useVirtualizer({
    count:            rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize:     () => itemHeight + 12, // +12 for gap
    overscan:         3,
  });

  if (!items.length) {
    return (
      <div className="flex items-center justify-center text-slate-400 text-sm"
           style={{ height }}>
        {emptyText}
      </div>
    );
  }

  return (
    <div ref={parentRef} style={{ height, overflow: 'auto' }}>
      <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
        {rowVirtualizer.getVirtualItems().map(virtualRow => (
          <div
            key={virtualRow.index}
            style={{
              position:  'absolute',
              top:       0,
              left:      0,
              width:     '100%',
              height:    `${virtualRow.size}px`,
              transform: `translateY(${virtualRow.start}px)`,
              display:   'grid',
              gridTemplateColumns: `repeat(${columns}, 1fr)`,
              gap:       '12px',
              padding:   '0 0 12px 0',
            }}
          >
            {rows[virtualRow.index].map((item, i) => (
              <div key={i}>
                {renderItem(item, virtualRow.index * columns + i)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};