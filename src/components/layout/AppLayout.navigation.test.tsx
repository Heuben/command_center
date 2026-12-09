/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Link, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from './AppLayout';

vi.mock('../../contexts/SessionContext', () => ({
  useSession: () => ({
    user: { id: 'admin-1', role: 'admin' },
    ready: true,
    isSuperadmin: false
  })
}));

vi.mock('./Sidebar', () => ({ Sidebar: () => null }));
vi.mock('./TopBar', () => ({ TopBar: () => null }));
vi.mock('../ui/Toast', () => ({ ToastViewport: () => null }));

function BrokenPage(): never {
  throw new Error('Personnel failed to render');
}

describe('<AppLayout /> navigation recovery', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resets a page error boundary when navigating to another route', async () => {
    render(
      <MemoryRouter initialEntries={['/personnel']}>
        <Link to="/dashboard">Navigate to dashboard</Link>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/personnel" element={<BrokenPage />} />
            <Route path="/dashboard" element={<p>Dashboard loaded</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Something went wrong.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Navigate to dashboard' }));
    expect(await screen.findByText('Dashboard loaded')).toBeInTheDocument();
  });
});
