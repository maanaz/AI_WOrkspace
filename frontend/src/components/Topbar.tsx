import React from 'react';
import { Menu } from 'lucide-react';

interface TopbarProps {
  title: string;
  subtitle?: string;
  onMenuClick: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ title, subtitle, onMenuClick }) => {
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#0e1015]/80 px-4 backdrop-blur-sm lg:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-md p-1.5 text-[#9aa2b1] hover:bg-white/[0.06] lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-sm font-semibold text-[#eef0f4]">{title}</h1>
          {subtitle && <p className="text-[11px] text-[#646c7d]">{subtitle}</p>}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Engineering Dept Online
        </span>
      </div>
    </header>
  );
};
