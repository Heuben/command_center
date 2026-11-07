/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable } from './DataTable';
import type { Column } from './DataTable';

type TestRow = { id: number; name: string };

const rows: TestRow[] = Array.from({ length: 23 }, (_, index) => ({
  id: index + 1,
  name: `Responder ${index + 1}`
}));

const columns: Column<TestRow>[] = [
  { key: 'name', header: 'Name', render: (row) => row.name }
];

describe('<DataTable /> pagination', () => {
  it('paginates rows and allows entering a page number', async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => String(row.id)}
      />
    );

    expect(screen.getByText('Responder 1')).toBeInTheDocument();
    expect(screen.queryByText('Responder 11')).not.toBeInTheDocument();

    await user.clear(screen.getByRole('spinbutton', { name: /go to page/i }));
    await user.type(screen.getByRole('spinbutton', { name: /go to page/i }), '3');
    await user.click(screen.getByRole('button', { name: 'Go' }));

    expect(screen.getByText('Responder 21')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Responder 1', { exact: true })).not.toBeInTheDocument();
    });
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
  });

  it('lets the user choose how many rows to show', async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => String(row.id)}
      />
    );

    await user.selectOptions(screen.getByRole('combobox', { name: /rows per page/i }), '25');

    expect(screen.getByText('Responder 23')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });
});
