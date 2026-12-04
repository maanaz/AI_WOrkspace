import React from 'react';

const VARIANT_STYLES: Record<string, string> = {
  todo: 'border-white/[0.12] bg-white/[0.05] text-[#9aa2b1]',
  assigned: 'border-[#5e6ad2]/30 bg-[#5e6ad2]/15 text-[#9aa6ff]',
  in_progress: 'border-sky-500/30 bg-sky-500/15 text-sky-300',
  in_review: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  done: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  completed: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  approved: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  changes_requested: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  needs_discussion: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  low: 'border-white/[0.1] bg-white/[0.04] text-[#9aa2b1]',
  medium: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  high: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  critical: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
  beginner: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  intermediate: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  advanced: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
};

export const StatusBadge: React.FC<{ value: string }> = ({ value }) => {
  const style = VARIANT_STYLES[value] || 'border-white/[0.12] bg-white/[0.05] text-[#9aa2b1]';
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium capitalize ${style}`}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
};
