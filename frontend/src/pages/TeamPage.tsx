import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Loader2, MessageSquare } from 'lucide-react';
import { chatApi } from '../services/api';
import type { Employee } from '../types';

export const TeamPage: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    chatApi
      .listEmployees()
      .then((res) => setEmployees(res.employees))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load team'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#9aa2b1]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading NexusAI Labs team...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-[#eef0f4]">Engineering Colleagues</h2>
        <p className="text-xs text-[#9aa2b1]">
          Collaborate with six specialized AI colleagues. Each maintains persistent context and distinct engineering standards.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {employees.map((emp) => (
          <div key={emp.id} className="surface-card flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{
                      backgroundColor: `${emp.accent_color}25`,
                      border: `1px solid ${emp.accent_color}66`,
                    }}
                  >
                    {emp.name[0]}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#eef0f4]">{emp.name}</h3>
                    <p className="text-xs text-[#9aa2b1]">{emp.role}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {emp.availability}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {emp.expertise.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-white/[0.08] bg-[#0e1015] px-2 py-0.5 text-[11px] text-[#9aa2b1]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <Link
              to={`/chat/${emp.id}`}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-[#191d26] px-3 py-2 text-xs font-medium text-[#eef0f4] transition hover:bg-[#1f2430]"
            >
              <MessageSquare className="h-3.5 w-3.5" style={{ color: emp.accent_color }} />
              Message {emp.name}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
};
