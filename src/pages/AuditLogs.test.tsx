/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuditLogs } from './AuditLogs';

const { mockAuditLogs, mockAuditLog, mockUseSession, mockUseCommandCenters } = vi.hoisted(() => ({
  mockAuditLogs: vi.fn(),
  mockAuditLog: vi.fn(),
  mockUseSession: vi.fn(),
  mockUseCommandCenters: vi.fn(),
}));

vi.mock('../contexts/SessionContext', () => ({
  useSession: () => mockUseSession(),
}));

vi.mock('../contexts/CommandCenterContext', () => ({
  useCommandCenters: () => mockUseCommandCenters(),
}));

vi.mock('../lib/api', () => ({
  api: {
    auditLogs: mockAuditLogs,
    auditLog: mockAuditLog,
    getBranchActors: vi.fn(),
  },
}));

describe('<AuditLogs />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuditLogs.mockResolvedValue({ data: [], cursor: null, hasNextPage: false });
    mockAuditLog.mockRejectedValue(Object.assign(new Error('not found'), { status: 404 }));
    mockUseCommandCenters.mockReturnValue({
      centerName: (id: string) => id,
      ready: true,
    });
  });

  it('does not request superadmin audit logs until a branch is selected', () => {
    mockUseSession.mockReturnValue({
      isSuperadmin: true,
      scopeCenterId: null,
    });

    render(<AuditLogs />);

    expect(screen.getByText(/select a command center from branch context/i)).toBeInTheDocument();
    expect(mockAuditLogs).not.toHaveBeenCalled();
  });

  it('requests audit logs with the selected superadmin command center', async () => {
    mockUseSession.mockReturnValue({
      isSuperadmin: true,
      scopeCenterId: 'branch-1',
    });

    render(<AuditLogs />);

    await waitFor(() => {
      expect(mockAuditLogs).toHaveBeenCalledWith(expect.objectContaining({
        commandCenterId: 'branch-1',
      }));
    });
  });

  it('shows readable labels and a helpful message for unknown activities', async () => {
    mockUseSession.mockReturnValue({
      isSuperadmin: true,
      scopeCenterId: 'branch-1',
    });
    mockAuditLogs.mockResolvedValue({
      data: [{
        id: 'log-1',
        actor_id: null,
        actor_name: null,
        command_center_id: 'branch-1',
        action: 'AUTO_ESCALATED',
        target_entity: 'escalation',
        target_id: 'event-1',
        reference: 'event-1',
        created_at: '2026-10-29T16:13:51.000Z',
        old_value: null,
        new_value: { reason: 'SLA_TIMEOUT' },
      }],
      cursor: null,
      hasNextPage: false,
    });

    render(<AuditLogs />);

    const activity = await screen.findByText('Auto Escalated');
    fireEvent.click(activity);

    expect(await screen.findByRole('heading', { name: 'Auto Escalated' })).toBeInTheDocument();
    expect(screen.getByText(/other activity · escalation/i)).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent(/additional details are unavailable/i);
    expect(screen.getByText('SLA Timeout')).toBeInTheDocument();
  });

  it('shows report review changes in a readable comparison', async () => {
    mockUseSession.mockReturnValue({
      isSuperadmin: true,
      scopeCenterId: 'branch-1',
    });
    mockAuditLogs.mockResolvedValue({
      data: [{
        id: 'log-report-review',
        actor_id: 'staff-1',
        actor_name: 'Super Admin',
        command_center_id: 'branch-1',
        action: 'REVIEW_INCIDENT_REPORT',
        target_entity: 'incident_report',
        target_id: 'report-1',
        reference: 'report-1',
        created_at: '2026-10-29T16:13:51.000Z',
        old_value: { status: 'submitted' },
        new_value: { status: 'approved', reviewer_notes: null },
      }],
      cursor: null,
      hasNextPage: false,
    });

    render(
      <MemoryRouter>
        <AuditLogs />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByText('Review Incident Report'));

    expect(await screen.findByRole('heading', { name: 'Review Incident Report' })).toBeInTheDocument();
    expect(screen.getAllByText('Incidents')).not.toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'What changed' })).toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getAllByText('Not set')).not.toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Open Incident History & Reports' })).toHaveAttribute('href', '/incidents');
  });

  it('shows object-valued changes as readable field details instead of JSON', async () => {
    mockUseSession.mockReturnValue({
      isSuperadmin: true,
      scopeCenterId: 'branch-1',
    });
    mockAuditLogs.mockResolvedValue({
      data: [{
        id: 'log-profile-update',
        actor_id: 'staff-1',
        actor_name: 'Super Admin',
        command_center_id: 'branch-1',
        action: 'UPDATE_USER',
        target_entity: 'user_account',
        target_id: 'user-1',
        reference: 'user-1',
        created_at: '2026-10-29T16:13:51.000Z',
        old_value: null,
        new_value: {
          responder_profile: { rank: 'PGEN', unit: null, call_sign: 'pnp-1' },
        },
      }],
      cursor: null,
      hasNextPage: false,
    });

    render(<AuditLogs />);

    fireEvent.click(await screen.findByText('Updated User'));

    expect(await screen.findByText('Rank:')).toBeInTheDocument();
    expect(screen.getByText('PGEN')).toBeInTheDocument();
    expect(screen.getByText('Unit:')).toBeInTheDocument();
    expect(screen.getAllByText('Not set')).toHaveLength(2);
    expect(screen.getByText('Call Sign:')).toBeInTheDocument();
    expect(screen.getByText('pnp-1')).toBeInTheDocument();
    expect(screen.queryByText(/"rank"/)).not.toBeInTheDocument();
  });
});
