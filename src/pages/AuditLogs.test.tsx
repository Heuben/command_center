/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    expect(screen.getByText(/other activity · escalation · reference event-1/i)).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent(/additional details are unavailable/i);
    expect(screen.getByText('SLA Timeout')).toBeInTheDocument();
  });
});
