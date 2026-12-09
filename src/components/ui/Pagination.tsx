import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button';

export interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number | 'all';
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number | 'all') => void;
  pageSizeOptions?: Array<number | 'all'>;
  className?: string;
}

export default function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 30, 'all'],
  className = '',
}: PaginationProps) {
  const isAll = pageSize === 'all';
  const limit = isAll ? totalItems : (pageSize as number);
  const totalPages = isAll || totalItems === 0 ? 1 : Math.ceil(totalItems / limit);

  const startItem = totalItems === 0 ? 0 : isAll ? 1 : (currentPage - 1) * limit + 1;
  const endItem = isAll ? totalItems : Math.min(currentPage * limit, totalItems);

  // Generate page numbers to show (up to 5 page numbers)
  const getPageNumbers = () => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 3) {
      return [1, 2, 3, 4, 5];
    }
    if (currentPage >= totalPages - 2) {
      return [totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [currentPage - 2, currentPage - 1, currentPage, currentPage + 1, currentPage + 2];
  };

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-4 py-3 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 backdrop-blur-xs text-xs text-slate-600 dark:text-slate-400 shadow-xs ${className}`}
    >
      {/* Items per page selector */}
      <div className="flex items-center gap-2">
        <span>Show</span>
        <select
          aria-label="Tasks per page"
          value={pageSize}
          onChange={(e) => {
            const val = e.target.value === 'all' ? 'all' : parseInt(e.target.value, 10);
            onPageSizeChange(val);
            onPageChange(1);
          }}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
        >
          {pageSizeOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt === 'all' ? 'All' : opt}
            </option>
          ))}
        </select>
        <span>per page</span>

        <span className="text-slate-400 dark:text-slate-600 mx-1">•</span>

        <span>
          Showing <strong className="font-semibold text-slate-800 dark:text-slate-200">{startItem}</strong> -{' '}
          <strong className="font-semibold text-slate-800 dark:text-slate-200">{endItem}</strong> of{' '}
          <strong className="font-semibold text-slate-800 dark:text-slate-200">{totalItems}</strong>
        </span>
      </div>

      {/* Page Navigation */}
      {!isAll && totalPages > 1 && (
        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            aria-label="Previous Page"
            className="p-1.5 h-8 w-8 justify-center"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          {getPageNumbers().map((pageNum) => (
            <button
              key={pageNum}
              type="button"
              onClick={() => onPageChange(pageNum)}
              className={`h-8 min-w-8 px-2 rounded-lg text-xs font-semibold transition-all ${
                currentPage === pageNum
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {pageNum}
            </button>
          ))}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            aria-label="Next Page"
            className="p-1.5 h-8 w-8 justify-center"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
