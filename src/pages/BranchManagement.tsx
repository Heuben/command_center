import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { DUR, EASE } from '../lib/motion';
import { useSession } from '../contexts/SessionContext';
import { useCommandCenters } from '../contexts/CommandCenterContext';
import { api } from '../lib/api';
import type { CommandCenter, UserAccount } from '../types';
import { centerTypeLabel } from '../utils/labels';
import { formatDate } from '../utils/time';
import { DataTable } from '../components/ui/DataTable';
import type { Column } from '../components/ui/DataTable';
import { Badge } from '../components/ui/Badge';
import { Button, Card, Input, Label, PageHeader, Select } from '../components/ui/primitives';
import { Modal } from '../components/ui/Modal';
import { MultiSelect } from '../components/ui/MultiSelect';
import { LocationPicker } from '../components/ui/LocationPicker';

type CenterType = CommandCenter['type'];

const TYPE_OPTIONS: CenterType[] = ['barangay', 'police_station', 'mdrrmo'];

const emptyDraft = (): {
  name: string;
  type: CenterType;
  branch: string;
  lat: string;
  lng: string;
  adminIds: string[];
} => ({
  name: '',
  type: 'barangay',
  branch: '',
  lat: '',
  lng: '',
  adminIds: []
});

export function BranchManagement() {
  const { scopeCenterId, isSuperadmin, user } = useSession();
  const { commandCenters, ready: commandCentersReady, refresh: refreshCommandCenters } = useCommandCenters();

  if (!isSuperadmin) {
    return <Navigate to="/" replace />;
  }

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [locationLabels, setLocationLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<CommandCenter | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<CommandCenter | null>(null);

  // Fetch users and rely on the command-center context for the live branch catalog.
  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const usersData = await api.getUsers();
        if (!cancelled) {
          setUsers(usersData);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load branch data');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    fetchData();
    return () => {
      cancelled = true;
    };
  }, [scopeCenterId, isSuperadmin]);

  useEffect(() => {
    let cancelled = false;
    const loadLocationLabels = async () => {
      const nextLabels: Record<string, string> = {};
      for (const center of commandCenters) {
        if (!Number.isFinite(center.location.lat) || !Number.isFinite(center.location.lng)) {
          nextLabels[center.id] = center.branch || `${center.location.lat}, ${center.location.lng}`;
          continue;
        }

        try {
          const label = await api.reverseGeocode(center.location.lat, center.location.lng);
          if (!cancelled) {
            nextLabels[center.id] = label;
          }
        } catch {
          if (!cancelled) {
            nextLabels[center.id] = `${center.location.lat.toFixed(5)}, ${center.location.lng.toFixed(5)}`;
          }
        }
      }

      if (!cancelled) {
        setLocationLabels(nextLabels);
      }
    };

    void loadLocationLabels();
    return () => {
      cancelled = true;
    };
  }, [commandCenters]);

  // Compute admin users (role: admin)
  const adminUsers = users.filter((u) => u.role === 'admin');

  // Create a map for user ID to name for quick lookup
  const userNameMap = new Map<string, string>();
  users.forEach((u) => {
    userNameMap.set(u.id, `${u.f_name} ${u.l_name}`);
  });

  const userName = (id: string) => userNameMap.get(id) ?? '';

  /** Admins with no branch yet, plus the ones already on the branch being edited. */
  const assignableAdmins = adminUsers.filter((u) => !u.command_center_id || (editing?.admin_ids ?? []).includes(u.id));

  const save = async (
    next: Omit<CommandCenter, 'id' | 'created_at'> & {id?: string; created_at?: string;}
  ) => {
    if (next.id) {
      await api.updateCenter(next.id, next);
      setNotice(`${next.name} was updated.`);
    } else {
      const created = await api.createCenter(next);
      setNotice(`${created.center.name} was registered.`);
    }
    setCreating(false);
    setEditing(null);
    // Optionally, refetch the updated list
    // We'll refetch command centers to get the latest data
    setLoading(true);
    try {
      await refreshCommandCenters();
    } catch (err) {
      console.error('Failed to refetch command centers:', err);
    } finally {
      setLoading(false);
    }
  };

  const remove = async (center: CommandCenter) => {
    // Count personnel assigned to this center
    const personnelCount = users.filter((u) => u.command_center_id === center.id).length;
    if (personnelCount > 0) {
      setError(
        `Cannot delete ${center.name}: ${personnelCount} personnel are still assigned. Reassign them first.`
      );
      setDeleting(null);
      return;
    }
    try {
      await api.deleteCenter(center.id);
      setNotice(`${center.name} was removed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete branch.');
    }
    setDeleting(null);
    // Refetch command centers after deletion
    setLoading(true);
    try {
      await refreshCommandCenters();
    } catch (err) {
      console.error('Failed to refetch command centers after delete:', err);
    } finally {
      setLoading(false);
    }
  };

  const columns: Column<CommandCenter>[] = [
  {
    key: 'name',
    header: 'Command Center',
    sortable: true,
    width: '220px',
    sortValue: (c) => c.name,
    render: (c) =>
    <div className="min-w-0 space-y-1">
          <p className="break-words font-medium capitalize leading-snug text-ink">{c.name}</p>
          <p className="break-words text-[12px] leading-snug text-ink-muted">{c.branch}</p>
        </div>

  },
  {
    key: 'type',
    header: 'Type',
    sortable: true,
    width: '130px',
    sortValue: (c) => c.type,
    render: (c) => <Badge tone="primary">{centerTypeLabel[c.type]}</Badge>
  },
  {
    key: 'admins',
    header: 'Assigned Admins',
    width: '190px',
    render: (c) =>
    c.admin_ids.length > 0 ? <div className="flex flex-wrap gap-1.5">
          {c.admin_ids.map((id) =>
      <Badge key={id} variant="dot" className="max-w-full whitespace-normal break-words leading-snug">
              {userName(id) || 'Admin name unavailable'}
            </Badge>
          )}
        </div> : <span className="text-[13px] text-ink-faint">No admins assigned</span>

  },
  {
    key: 'personnel',
    header: 'Personnel',
    align: 'right',
    width: '90px',
    sortable: true,
    sortValue: (c) => users.filter((u) => u.command_center_id === c.id).length,
    render: (c) => users.filter((u) => u.command_center_id === c.id).length
  },
  {
    key: 'location',
    header: 'Location',
    width: '230px',
    render: (c) => {
      const label =
        locationLabels[c.id] ||
        (Number.isFinite(c.location.lat) && Number.isFinite(c.location.lng)
          ? `${c.location.lat.toFixed(5)}, ${c.location.lng.toFixed(5)}`
          : c.branch || 'Location unavailable');

      return <span className="break-words text-[12px] leading-snug text-ink-muted">{label}</span>;
    }
  },
  {
    key: 'created',
    header: 'Created',
    sortable: true,
    width: '130px',
    sortValue: (c) => c.created_at,
    render: (c) =>
    <span className="text-[13px] tabular-nums text-ink-muted">{formatDate(c.created_at)}</span>

  },
  {
    key: 'actions',
    header: <span className="sr-only">Actions</span>,
    width: '180px',
    align: 'right',
    render: (c) =>
    <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`} title={`Edit ${c.name}`}>
            <PencilIcon className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
        size="sm"
        variant="danger"
        onClick={() => setDeleting(c)}
        aria-label={`Delete ${c.name}`}
        title={`Delete ${c.name}`}>
            <Trash2Icon className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>

  }
  ];


  return (
    <>
      <PageHeader
        title="Branch Management"
        subtitle={
          isSuperadmin ?
          scopeCenterId ?
            `Command centers at ${scopeCenterId ? commandCenters.find(c => c.id === scopeCenterId)?.name : 'unknown'}` :
            'Command centers across all branches' :
          `Command centers at ${user?.command_center_id ? commandCenters.find(c => c.id === user.command_center_id)?.name : 'unknown'}`
        }
        actions={
        <Button variant="primary" onClick={() => setCreating(true)}>
            <PlusIcon className="h-4 w-4" />
            New Branch
          </Button>
        } />


      <AnimatePresence>
        {notice && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0, transition: { duration: DUR.base, ease: EASE.out } }}
            exit={{ opacity: 0, y: -4, transition: { duration: DUR.fast, ease: EASE.in } }}
            className="mb-4 rounded-lg border border-success/30 bg-success-soft px-4 py-3 text-[13px] text-success">
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {error && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0, transition: { duration: DUR.base, ease: EASE.out } }}
            exit={{ opacity: 0, y: -4, transition: { duration: DUR.fast, ease: EASE.in } }}
            className="mb-4 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="overflow-hidden">
        <DataTable
          columns={columns}
          rows={commandCenters}
          rowKey={(c) => c.id}
          tableClassName="min-w-[1180px]"
          defaultSort={{ key: 'name', dir: 'asc' }}
          loading={loading || !commandCentersReady} />

      </Card>

      <BranchForm
        open={creating || !!editing}
        center={editing}
        adminUsers={assignableAdmins}
        userName={userName}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
          setError(null);
        }}
        onError={setError}
        onSubmit={save} />



      <ConfirmDeleteModal
        center={deleting}
        personnelCount={
          deleting ? users.filter((u) => u.command_center_id === deleting.id).length : 0
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)} />

    </>
  );
}

function BranchForm({
  open,
  center,
  adminUsers,
  userName,
  onCancel,
  onError,
  onSubmit
}: {
  open: boolean;
  center: CommandCenter | null;
  adminUsers: {id: string;email: string;role: string;}[];
  userName: (id: string) => string;
  onCancel: () => void;
  onError: (msg: string) => void;
  onSubmit: (next: Omit<CommandCenter, 'id' | 'created_at'> & {id?: string;}) => Promise<void> | void;
}) {
  const [draft, setDraft] = useState(() => emptyDraft());
  const [submitting, setSubmitting] = useState(false);

  // Reset the form whenever the modal opens for a new center.
  useEffect(() => {
    if (!open) return;
    if (center) {
      setDraft({
        name: center.name,
        type: center.type,
        branch: center.branch,
        lat: String(center.location.lat),
        lng: String(center.location.lng),
        adminIds: center.admin_ids
      });
    } else {
      setDraft(emptyDraft());
    }
    setSubmitting(false);
  }, [open, center]);

  const lat = Number(draft.lat);
  const lng = Number(draft.lng);
  const validLat = Number.isFinite(lat) && lat >= -90 && lat <= 90;
  const validLng = Number.isFinite(lng) && lng >= -180 && lng <= 180;
  const canSubmit =
  !!draft.name.trim() &&
  !!draft.branch.trim() &&
  validLat &&
  validLng &&
  !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (!draft.name.trim()) return onError('Name is required.');
    if (!draft.branch.trim()) return onError('Coverage area is required.');
    if (!validLat) return onError('Latitude must be a number between -90 and 90.');
    if (!validLng) return onError('Longitude must be a number between -180 and 180.');

    setSubmitting(true);
    try {
      await onSubmit({
        id: center?.id,
        name: draft.name.trim(),
        type: draft.type,
        branch: draft.branch.trim(),
        location: { lat, lng },
        admin_ids: draft.adminIds
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save branch.');
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={center ? `Edit ${center.name}` : 'Create Command Center'}
      subtitle={
        center ?
        'Update branch details, coverage location, and assigned admin.' :
        'Register a new branch node and assign its first admin.'
      }
      footer={
      <>
          <Button onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="branch-form" disabled={!canSubmit}>
            {submitting ? 'Saving…' : center ? 'Save Changes' : 'Create Branch'}
          </Button>
        </>
      }>
      <form id="branch-form" onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <Label htmlFor="cc-name">Name</Label>
          <Input
            id="cc-name"
            value={draft.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            placeholder="Barangay 172"
            required />

        </div>
        <div>
          <Label htmlFor="cc-type">Type</Label>
          <Select
            id="cc-type"
            className="w-full"
            value={draft.type}
            onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value as CenterType }))}>
            {TYPE_OPTIONS.map((t) =>
            <option key={t} value={t}>
                {centerTypeLabel[t]}
              </option>
            )}
          </Select>
        </div>
        <div>
          <Label htmlFor="cc-branch">Coverage Area</Label>
          <Input
            id="cc-branch"
            value={draft.branch}
            onChange={(e) => setDraft((d) => ({ ...d, branch: e.target.value }))}
            placeholder="Caloocan City, District 2"
            required />

        </div>
        <div className="col-span-2">
          <Label>Branch Location</Label>
          <LocationPicker
            lat={draft.lat}
            lng={draft.lng}
            onChange={(next) => setDraft((d) => ({ ...d, lat: next.lat, lng: next.lng }))}
            latInvalid={!!draft.lat && !validLat}
            lngInvalid={!!draft.lng && !validLng} />

        </div>
        <div className="col-span-2">
          <Label>Assigned Admins</Label>
          <MultiSelect
            ariaLabel="Assign admins to this branch"
            placeholder={
              adminUsers.length === 0 ? 'No unassigned admins available' : 'Select admins...'
            }
            options={adminUsers.map((a) => ({
              value: a.id,
              label: userName(a.id),
              hint: a.email
            }))}
            selected={draft.adminIds}
            onChange={(ids) => setDraft((d) => ({ ...d, adminIds: ids }))}
            searchable
            className="w-full" />

          <p className="mt-1.5 text-[12px] text-ink-muted">
            Only admin accounts without a command center are listed. You can register a branch
            first and assign admins later.
          </p>
        </div>
      </form>
    </Modal>);
}

function ConfirmDeleteModal({
  center,
  personnelCount,
  onCancel,
  onConfirm
}: {center: CommandCenter | null;personnelCount: number;onCancel: () => void;onConfirm: () => void;}) {
  const [confirmText, setConfirmText] = useState('');
  useEffect(() => {
    if (center) setConfirmText('');
  }, [center]);
  if (!center) return null;
  const canConfirm = confirmText.trim() === center.name && personnelCount === 0;
  return (
    <Modal
      open={!!center}
      onClose={onCancel}
      title={`Delete ${center.name}?`}
      subtitle="This permanently removes the command center from the network."
      footer={
      <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="danger" disabled={!canConfirm} onClick={onConfirm}>
            Delete branch
          </Button>
        </>
      }>
      <div className="space-y-3 text-[13px] text-ink">
        <p>
          {personnelCount > 0 ?
          `${personnelCount} personnel are still assigned to this branch. Reassign them before deleting.` :
          'No personnel are currently assigned. This action is safe to proceed.'}
        </p>
        {personnelCount === 0 &&
        <p>
            Type the branch name <span className="font-mono font-semibold">{center.name}</span> to
            confirm.
          </p>
        }
        <Input
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder="Type branch name to confirm"
          disabled={personnelCount > 0} />

      </div>
    </Modal>
  );
}
