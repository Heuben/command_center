import { useEffect, useRef, useState } from 'react';
import type { Column } from '../ui/DataTable';
import {
  api,
  type ProfileChangeDiff,
  type ProfileChangeRequest,
  type ProfileChangeRequestStatus
} from '../../lib/api';
import { DataTable } from '../ui/DataTable';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { Button, Card, EmptyState, Label, Select, Textarea } from '../ui/primitives';
import { useToast } from '../../hooks/useToast';
import { formatDateTime } from '../../utils/time';

type Props = {
  active: boolean;
  isSuperadmin: boolean;
  scopeCenterId: string | null;
};

type StatusFilter = ProfileChangeRequestStatus | 'all';

const fieldLabels: Record<keyof ProfileChangeDiff, string> = {
  f_name: 'First name',
  l_name: 'Last name',
  m_name: 'Middle name',
  email: 'Email',
  m_number: 'Mobile number',
  avatar_url: 'Avatar',
  call_sign: 'Call sign',
  rank: 'Rank',
  unit: 'Unit'
};

function responderName(request: ProfileChangeRequest): string {
  const responder = request.responder ?? request.user;
  const name = [responder?.f_name, responder?.m_name, responder?.l_name]
    .filter(Boolean)
    .join(' ');
  return name || responder?.email || request.responder_id || request.responderId ||
    request.user_id || request.userId || 'Responder';
}

function formatFieldValue(value: string | null | undefined): string {
  return value?.trim() || 'Not set';
}

function ChangeFields({ changes }: { changes: ProfileChangeDiff }) {
  const entries = Object.entries(changes) as [keyof ProfileChangeDiff, string | null | undefined][];
  if (entries.length === 0) {
    return <p className="text-[13px] text-ink-muted">No field changes provided.</p>;
  }
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {entries.map(([key, value]) => (
        <div key={key} className="rounded-md border border-line bg-canvas px-3 py-2">
          <dt className="text-[12px] font-medium text-ink-muted">{fieldLabels[key] ?? key}</dt>
          <dd className="mt-1 break-words text-sm text-ink">{formatFieldValue(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProfileChangeRequestsTab({ active, isSuperadmin, scopeCenterId }: Props) {
  const [status, setStatus] = useState<StatusFilter>('pending');
  const [requests, setRequests] = useState<ProfileChangeRequest[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ProfileChangeRequest | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const pageRequestId = useRef(0);
  const detailRequestId = useRef(0);
  const toast = useToast();

  useEffect(() => {
    const requestId = ++pageRequestId.current;
    if (!active) return;
    if (isSuperadmin && !scopeCenterId) {
      setRequests([]);
      setCursor(null);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setRequests([]);
    setCursor(null);
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    api.profileChangeRequests({
      status: status === 'all' ? undefined : status,
      limit: 20,
      commandCenterId: isSuperadmin ? scopeCenterId ?? undefined : undefined
    })
      .then((page) => {
        if (cancelled || requestId !== pageRequestId.current) return;
        setRequests(page.data);
        setCursor(page.nextCursor);
      })
      .catch((err) => {
        if (!cancelled && requestId === pageRequestId.current) {
          setError(err instanceof Error ? err.message : 'Failed to load profile change requests.');
        }
      })
      .finally(() => {
        if (!cancelled && requestId === pageRequestId.current) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [active, isSuperadmin, scopeCenterId, status, refreshVersion]);

  useEffect(() => {
    detailRequestId.current += 1;
    setSelected(null);
    setDetailLoading(false);
    setDetailError(null);
  }, [scopeCenterId]);

  const openRequest = async (request: ProfileChangeRequest) => {
    const requestId = ++detailRequestId.current;
    setSelected(request);
    setNotes('');
    setDecisionError(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const detail = await api.profileChangeRequest(request.id);
      if (requestId === detailRequestId.current) setSelected(detail);
    } catch (err) {
      if (requestId === detailRequestId.current) {
        setDetailError(err instanceof Error ? err.message : 'Failed to load request details.');
      }
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false);
    }
  };

  const closeRequest = () => {
    detailRequestId.current += 1;
    setSelected(null);
    setDetailError(null);
    setDecisionError(null);
  };

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    const requestId = pageRequestId.current;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await api.profileChangeRequests({
        status: status === 'all' ? undefined : status,
        limit: 20,
        cursor,
        commandCenterId: isSuperadmin ? scopeCenterId ?? undefined : undefined
      });
      if (requestId !== pageRequestId.current) return;
      setRequests((current) => [...current, ...page.data]);
      setCursor(page.nextCursor);
    } catch (err) {
      if (requestId === pageRequestId.current) {
        setError(err instanceof Error ? err.message : 'Failed to load more requests.');
      }
    } finally {
      if (requestId === pageRequestId.current) setLoadingMore(false);
    }
  };

  const decide = async (decision: 'approve' | 'reject') => {
    if (!selected) return;
    if (decision === 'reject' && !notes.trim()) {
      setDecisionError('A reason is required to reject this request.');
      return;
    }
    setDeciding(true);
    setDecisionError(null);
    try {
      if (decision === 'approve') {
        await api.approveProfileChangeRequest(selected.id, notes.trim() ? notes : undefined);
      } else {
        await api.rejectProfileChangeRequest(selected.id, notes);
      }
      toast.success(decision === 'approve' ? 'Profile change request approved.' : 'Profile change request rejected.');
      closeRequest();
      setRefreshVersion((version) => version + 1);
    } catch (err) {
      const message = err instanceof Error ? err.message : `Failed to ${decision} request.`;
      setDecisionError(message);
      toast.error(message);
    } finally {
      setDeciding(false);
    }
  };

  const columns: Column<ProfileChangeRequest>[] = [
    {
      key: 'responder',
      header: 'Responder',
      sortable: true,
      sortValue: responderName,
      render: (request) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{responderName(request)}</p>
          <p className="truncate text-[12px] text-ink-muted">
            {request.responder?.call_sign ?? request.responder?.callSign ??
              request.user?.call_sign ?? request.user?.callSign ??
              request.responder_id ?? request.responderId ??
              request.user_id ?? request.userId ?? '—'}
          </p>
        </div>
      )
    },
    {
      key: 'changes',
      header: 'Requested changes',
      render: (request) => (
        <span className="text-[13px] text-ink-muted">
          {Object.keys(request.changes ?? {}).map((key) => fieldLabels[key as keyof ProfileChangeDiff] ?? key).join(', ') || '—'}
        </span>
      )
    },
    {
      key: 'reason',
      header: 'Reason',
      render: (request) => (
        <span className="block max-w-xs truncate text-[13px] text-ink-muted" title={request.reason ?? undefined}>
          {request.reason || '—'}
        </span>
      )
    },
    {
      key: 'submitted',
      header: 'Submitted',
      sortable: true,
      sortValue: (request) => request.submitted_at ?? request.submittedAt ??
        request.created_at ?? request.createdAt ?? '',
      render: (request) => {
        const submittedAt = request.submitted_at ?? request.submittedAt ??
          request.created_at ?? request.createdAt;
        return <span className="whitespace-nowrap text-[12px] text-ink-muted">{submittedAt ? formatDateTime(submittedAt) : '—'}</span>;
      }
    },
    {
      key: 'status',
      header: 'Status',
      render: (request) => (
        <Badge tone={request.status === 'pending' ? 'urgent' : request.status === 'approved' ? 'success' : request.status === 'rejected' ? 'danger' : 'neutral'}>
          {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
        </Badge>
      )
    },
    {
      key: 'review',
      header: <span className="sr-only">Review</span>,
      align: 'right',
      width: '88px',
      render: (request) => (
        <Button size="sm" onClick={() => void openRequest(request)}>
          Review
        </Button>
      )
    }
  ];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-ink-muted">Review responder-submitted profile updates.</p>
        <Select aria-label="Filter profile change requests" value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
          <option value="all">All statuses</option>
        </Select>
      </div>
      {isSuperadmin && !scopeCenterId ? (
        <Card>
          <EmptyState title="Select a command center" description="Choose a command center from Branch Context to review profile change requests." />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {error && <p role="alert" className="border-b border-danger/25 bg-danger-soft/50 px-4 py-3 text-[13px] text-danger">{error}</p>}
          <DataTable
            columns={columns}
            rows={requests}
            rowKey={(request) => request.id}
            loading={loading}
            caption={loading ? 'Loading profile change requests' : undefined}
            empty={<EmptyState title="No profile change requests" description={status === 'pending' ? 'There are no pending requests to review.' : 'No requests match this status.'} />}
          />
          {cursor && !loading && (
            <div className="flex justify-center border-t border-line py-4">
              <Button onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </Card>
      )}
      <Modal
        open={!!selected}
        onClose={closeRequest}
        title="Review profile change request"
        subtitle={selected ? responderName(selected) : undefined}
        size="lg"
        footer={selected?.status === 'pending' ? (
          <>
            <Button onClick={closeRequest} disabled={deciding}>Cancel</Button>
            <Button variant="danger" onClick={() => void decide('reject')} disabled={deciding || detailLoading || !!detailError}>
              {deciding ? 'Saving…' : 'Reject'}
            </Button>
            <Button variant="primary" onClick={() => void decide('approve')} disabled={deciding || detailLoading || !!detailError}>
              {deciding ? 'Saving…' : 'Approve'}
            </Button>
          </>
        ) : undefined}>
        {detailLoading && <p role="status" className="text-sm text-ink-muted">Loading request details…</p>}
        {detailError && <p role="alert" className="mb-3 text-[13px] text-danger">{detailError}</p>}
        {selected && (
          <div className="space-y-5">
            <section>
              <h3 className="mb-2 text-[13px] font-semibold text-ink">Requested changes</h3>
              <ChangeFields changes={selected.changes ?? {}} />
            </section>
            <section>
              <h3 className="mb-1 text-[13px] font-semibold text-ink">Responder’s reason</h3>
              <p className="whitespace-pre-wrap text-[13px] text-ink-muted">{selected.reason || 'No reason provided.'}</p>
            </section>
            {selected.status === 'pending' && (
              <div>
                <Label htmlFor="profile-change-review-notes">Review notes (required for rejection)</Label>
                <Textarea
                  id="profile-change-review-notes"
                  rows={3}
                  maxLength={1000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Add a note for the responder…" />
              </div>
            )}
            {selected.status !== 'pending' && (
              <p className="text-[13px] text-ink-muted">
                This request has already been {selected.status}.
                {selected.notes ? ` Reviewer notes: ${selected.notes}` : ''}
              </p>
            )}
            {decisionError && <p role="alert" className="text-[13px] text-danger">{decisionError}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
