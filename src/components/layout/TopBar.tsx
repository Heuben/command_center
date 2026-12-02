import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckIcon, ChevronDownIcon, LogOutIcon, MenuIcon, MoonIcon, SunIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSession } from '../../contexts/SessionContext';
import { useCommandCenters } from '../../contexts/CommandCenterContext';
import { fullName, roleLabel } from '../../utils/labels';
import { Button } from '../ui/primitives';
import { formatClock } from '../../utils/time';
import { Modal } from '../ui/Modal';

type BranchOption = { value: string; label: string };

function BranchSelector({
  value,
  options,
  onChange
}: {
  value: string;
  options: BranchOption[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedLabel = options.find((option) => option.value === value)?.label ?? options[0]?.label ?? '';

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const openAt = (index: number) => {
    setOpen(true);
    requestAnimationFrame(() => optionRefs.current[index]?.focus());
  };

  return (
    <div ref={containerRef} className="relative w-max min-w-[9rem] max-w-[min(55vw,24rem)]">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Filter by branch"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
            openAt(event.key === 'ArrowDown' ? selectedIndex : Math.max(0, selectedIndex - 1));
          }
        }}
        className="flex min-h-8 w-max min-w-full max-w-full items-center justify-between gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-left text-xs leading-snug text-ink shadow-sm transition-colors hover:border-ink-faint focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/10"
      >
        <span className="min-w-0 whitespace-normal break-words capitalize">{selectedLabel}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-ink-faint transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Filter by branch"
          className="absolute left-0 top-full z-50 mt-2 max-h-72 w-max min-w-full max-w-[min(20rem,85vw)] overflow-y-auto rounded-xl border border-line bg-elevated p-1.5 text-sm text-ink shadow-panel"
        >
          {options.map((option, index) => (
            <li key={option.value} role="none">
              <button
                ref={(element) => { optionRefs.current[index] = element; }}
                type="button"
                role="option"
                aria-selected={value === option.value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    const step = event.key === 'ArrowDown' ? 1 : -1;
                    const nextIndex = (index + step + options.length) % options.length;
                    optionRefs.current[nextIndex]?.focus();
                  } else if (event.key === 'Home') {
                    event.preventDefault();
                    optionRefs.current[0]?.focus();
                  } else if (event.key === 'End') {
                    event.preventDefault();
                    optionRefs.current[options.length - 1]?.focus();
                  } else if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onChange(option.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left capitalize transition-colors hover:bg-ink/[0.05] focus-visible:bg-ink/[0.05] focus-visible:outline-none aria-selected:bg-primary-soft aria-selected:font-medium aria-selected:text-primary"
              >
                <span className="min-w-0 whitespace-normal break-words">{option.label}</span>
                {value === option.value && <CheckIcon aria-hidden="true" className="h-4 w-4 shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TopBar({ onMenu }: {onMenu?: () => void;}) {
  const { user, isSuperadmin, branchFilter, setBranchFilter, theme, setTheme, signOut, now } =
  useSession();
  const { commandCenters, centerName } = useCommandCenters();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  const branchContext = isSuperadmin ?
  branchFilter === 'all' ?
  'All Branches' :
  centerName(branchFilter) :
  centerName(user.command_center_id);

  return (
    <header className="relative z-40 flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-[#991b1b] bg-[#b91c1c] px-3 py-2 text-white lg:h-14 lg:flex-nowrap lg:gap-4 lg:px-5 lg:py-0">
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap sm:gap-3">
        {onMenu &&
        <Button
          variant="ghost"
          size="sm"
          onClick={onMenu}
          aria-label="Open navigation"
          className="md:hidden">
          <MenuIcon className="h-4 w-4" />
        </Button>}
        <div className="min-w-0 max-w-[42vw] leading-tight sm:max-w-[11rem] lg:max-w-[15rem]">
          <p className="text-[10px] uppercase tracking-wide text-white/70 sm:text-[11px]">Branch Context</p>
          <p className="break-words text-[12px] font-semibold capitalize leading-snug text-white sm:text-[13px]">{branchContext}</p>
        </div>
        {isSuperadmin &&
        <>
            <span className="h-6 w-px bg-white/25" aria-hidden />
            <BranchSelector
              value={branchFilter}
              onChange={setBranchFilter}
              options={[
                { value: 'all', label: 'All Branches' },
                ...commandCenters.map((center) => ({ value: center.id, label: center.name }))
              ]}
            />
          </>
        }
      </div>

      <div className="ml-auto flex w-full shrink-0 items-center justify-end gap-1 sm:w-auto sm:gap-3">
        <p className="hidden text-[13px] tabular-nums text-white/80 md:block">
          {formatClock(new Date(now).toISOString())} PHT
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="text-white hover:bg-white/10 hover:text-white">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ opacity: 0, rotate: -90, scale: 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
              exit={{ opacity: 0, rotate: 90, scale: 0.8, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }}
              className="flex items-center justify-center">
              {theme === 'light' ? <MoonIcon className="h-4 w-4" /> : <SunIcon className="h-4 w-4" />}
            </motion.span>
          </AnimatePresence>
        </Button>
        <span className="h-6 w-px bg-white/25" aria-hidden />
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-white/90 text-[12px] font-semibold tabular-nums text-[#b91c1c]">
            {user.f_name[0]}
            {user.l_name[0]}
          </span>
          <div className="hidden leading-tight sm:block">
            <p className="text-[13px] font-medium text-white">{fullName(user)}</p>
            <p className="text-[11px] text-white/70">{roleLabel[user.role]}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Sign out"
          onClick={() => setSigningOut(true)}
          className="text-white hover:bg-white/10 hover:text-white">
          <LogOutIcon className="h-4 w-4" />
        </Button>
      </div>

      <Modal
        open={signingOut}
        onClose={() => setSigningOut(false)}
        title="Sign out of this workstation?"
        subtitle="You will need to enter your credentials to sign back in."
        footer={
        <>
            <Button onClick={() => setSigningOut(false)}>Cancel</Button>
            <Button
            variant="danger"
            onClick={() => {
              setSigningOut(false);
              signOut();
              navigate('/login');
            }}>
              <LogOutIcon className="h-4 w-4" />
              Sign Out
            </Button>
          </>
        }>
        <p className="text-[13px] text-ink-muted">
          Are you sure you want to sign out now? Any unsaved work in this session will be lost.
        </p>
      </Modal>
    </header>);

}