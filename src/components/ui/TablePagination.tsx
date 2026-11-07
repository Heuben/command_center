import { useEffect, useId, useState, type FormEvent } from 'react';
import { Button, Input, Select } from './primitives';

type Props = {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  disabled?: boolean;
};

export function TablePagination({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  disabled = false
}: Props) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const firstItem = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalItems);
  const pageInputId = useId();
  const [pageInput, setPageInput] = useState(String(page));

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  const requestedPage = /^\d+$/.test(pageInput) ? Number(pageInput) : NaN;
  const validPage = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= totalPages;
  const goToPage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (validPage) onPageChange(requestedPage);
  };

  return (
    <div className="flex flex-col gap-3 border-t border-line px-4 py-3 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="tabular-nums">
          Showing {firstItem}–{lastItem} of {totalItems}
        </span>
        {onPageSizeChange && (
          <label className="flex items-center gap-2 whitespace-nowrap">
            Rows per page
            <Select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              disabled={disabled}
              className="h-8"
            >
              {[10, 25, 50].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </Select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || page <= 1}
          aria-label="Previous page"
        >
          Previous
        </Button>
        <span className="whitespace-nowrap tabular-nums">
          Page {page} of {totalPages}
        </span>
        <form onSubmit={goToPage} className="flex items-center gap-1.5">
          <label htmlFor={pageInputId} className="sr-only">Go to page</label>
          <Input
            id={pageInputId}
            type="number"
            min={1}
            max={totalPages}
            step={1}
            required
            value={pageInput}
            onChange={(event) => setPageInput(event.target.value)}
            aria-label="Go to page"
            disabled={disabled}
            invalid={pageInput !== '' && !validPage}
            className="h-8 w-[4.5rem] px-2 text-center tabular-nums"
          />
          <Button type="submit" size="sm" disabled={disabled || !validPage}>Go</Button>
        </form>
        <Button
          type="button"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || page >= totalPages}
          aria-label="Next page"
        >
          Next
        </Button>
      </div>
    </div>
  );
}
