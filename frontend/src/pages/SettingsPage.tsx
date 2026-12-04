import React from 'react';
import { LogOut, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const SettingsPage: React.FC = () => {
  const { profile, workspace, logout } = useAuth();

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-base font-semibold text-[#eef0f4]">Profile & Settings</h2>
        <p className="text-xs text-[#9aa2b1]">
          Manage your NexusAI Labs engineer profile, workspace isolation, and session.
        </p>
      </div>

      <div className="surface-card space-y-4 p-5">
        <div className="flex items-center gap-3">
          <User className="h-4 w-4 text-[#8a94f2]" />
          <h3 className="text-sm font-semibold text-[#eef0f4]">Engineer Profile</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-lg border border-white/[0.06] bg-[#0e1015] p-3">
            <div className="text-[#646c7d]">Full Name</div>
            <div className="mt-0.5 font-medium text-[#eef0f4]">{profile?.full_name}</div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#0e1015] p-3">
            <div className="text-[#646c7d]">Email</div>
            <div className="mt-0.5 font-mono text-[#eef0f4]">{profile?.email}</div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#0e1015] p-3">
            <div className="text-[#646c7d]">Designation</div>
            <div className="mt-0.5 font-medium text-[#eef0f4]">{profile?.designation}</div>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-[#0e1015] p-3">
            <div className="text-[#646c7d]">Workspace</div>
            <div className="mt-0.5 font-medium text-[#eef0f4]">
              {workspace?.name || 'Personal Engineering Workspace'}
            </div>
          </div>
        </div>
      </div>

      <div className="surface-card flex items-center justify-between p-5">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <div>
            <div className="text-xs font-medium text-[#eef0f4]">Row Level Security Active</div>
            <div className="text-[11px] text-[#646c7d]">
              All conversations, projects, and tasks are isolated to your authenticated workspace.
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );
};
