import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Code2,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'My Projects', icon: FolderKanban },
  { to: '/team', label: 'My Team', icon: Users },
  { to: '/chat', label: 'Team Chat', icon: MessageSquare },
  { to: '/workspace', label: 'Engineering Workspace', icon: Code2 },
  { to: '/learning', label: 'Learning Hub', icon: BookOpen },
  { to: '/performance', label: 'My Performance', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onClose }) => {
  const { profile, workspace } = useAuth();
  const used = profile?.daily_message_count ?? 0;
  const limit = profile?.daily_message_limit ?? 40;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-white/[0.07] bg-[#0e1015] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Company Header */}
        <div className="flex h-[52px] items-center justify-between border-b border-white/[0.07] px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#5e6ad2]/20 text-[#8a94f2] ring-1 ring-[#5e6ad2]/40">
              <Terminal className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#eef0f4]">
                AI Workspace
              </div>
              <div className="text-[11px] text-[#646c7d]">
                {workspace?.company_name || 'NexusAI Labs'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#9aa2b1] hover:bg-white/[0.06] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#5e6ad2]/15 text-[#eef0f4] ring-1 ring-[#5e6ad2]/30'
                    : 'text-[#9aa2b1] hover:bg-white/[0.04] hover:text-[#eef0f4]'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Footer: Quota + User Badge */}
        <div className="border-t border-white/[0.07] p-3">
          <div className="mb-2.5 rounded-md border border-white/[0.06] bg-[#13161d] px-2.5 py-2">
            <div className="flex items-center justify-between text-[11px] text-[#9aa2b1]">
              <span>Daily AI Quota</span>
              <span className="font-mono text-[#eef0f4]">
                {used}/{limit}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-[#5e6ad2] transition-all"
                style={{ width: `${Math.min(100, Math.round((used / limit) * 100))}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-1">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5e6ad2]/25 text-xs font-semibold text-[#eef0f4]">
              {(profile?.full_name || 'J')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-[#eef0f4]">
                {profile?.full_name || 'Junior AI Engineer'}
              </div>
              <div className="truncate text-[11px] text-[#646c7d]">
                {profile?.designation || 'Junior AI Engineer'}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
