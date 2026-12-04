import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  Loader2,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { chatApi, dashboardApi, projectsApi } from '../services/api';
import type { DashboardSummary, Employee } from '../types';

export const DashboardPage: React.FC = () => {
  const { profile, workspace } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, empRes] = await Promise.all([
        dashboardApi.getSummary(),
        chatApi.listEmployees(),
      ]);
      setSummary(sumRes);
      setEmployees(empRes.employees);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleAssignInitialProject = async () => {
    setSeeding(true);
    setError(null);
    try {
      await projectsApi.seedInitial();
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign AI-001');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#9aa2b1]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading engineering workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Welcome Banner */}
      <div className="surface-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[#8a94f2]">
            {workspace?.company_name || 'NexusAI Labs'} • Engineering Department
          </div>
          <h2 className="mt-1 text-lg font-semibold text-[#eef0f4]">
            Welcome back, {profile?.full_name || 'Engineer'}
          </h2>
          <p className="mt-0.5 text-xs text-[#9aa2b1]">
            Designation: <span className="text-[#eef0f4]">{profile?.designation || 'Junior AI Engineer'}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/chat/sarah"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#191d26] px-3 py-2 text-xs font-medium text-[#eef0f4] hover:bg-[#1f2430]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#8b5cf6]" />
            Daily Stand-up with Sarah
          </Link>
          <Link
            to="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5e6ad2] px-3 py-2 text-xs font-medium text-white hover:bg-[#6f7bf0]"
          >
            Open Engineering Workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Current Project & Progress */}
        <div className="surface-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-[#8a94f2]" />
              <h3 className="text-sm font-semibold text-[#eef0f4]">Active Engineering Project</h3>
            </div>
            {summary?.current_project && <StatusBadge value={summary.current_project.status} />}
          </div>

          {summary?.current_project ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#5e6ad2]/15 px-2 py-0.5 font-mono text-xs text-[#9aa6ff]">
                    {summary.current_project.project_code}
                  </span>
                  <h4 className="text-base font-semibold text-[#eef0f4]">
                    {summary.current_project.title}
                  </h4>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#9aa2b1]">
                  {summary.current_project.client_requirement}
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[#9aa2b1]">Sprint Progress</span>
                  <span className="font-mono text-[#eef0f4]">
                    {summary.project_progress_percent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-[#5e6ad2] transition-all"
                    style={{ width: `${summary.project_progress_percent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-[#9aa2b1]">
                  Pending Tasks ({summary.pending_tasks.length})
                </div>
                {summary.pending_tasks.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" /> All tasks completed! Ready for final review.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {summary.pending_tasks.slice(0, 4).map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0e1015] px-3 py-2"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="truncate text-xs font-medium text-[#eef0f4]">
                            {task.title}
                          </div>
                          <div className="text-[11px] text-[#646c7d]">
                            Reviewer: <span className="capitalize text-[#9aa2b1]">{task.assigned_agent}</span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusBadge value={task.priority} />
                          <StatusBadge value={task.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-white/[0.12] bg-[#0e1015] p-6 text-center">
              <Sparkles className="mx-auto h-6 w-6 text-[#8a94f2]" />
              <h4 className="mt-2 text-sm font-medium text-[#eef0f4]">
                No Active Assignment Yet
              </h4>
              <p className="mt-1 text-xs text-[#9aa2b1]">
                Sarah (Project Manager) has your onboarding assignment ready: <strong className="text-[#eef0f4]">AI-001: Customer Support RAG Assistant</strong>.
              </p>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleAssignInitialProject()}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#5e6ad2] px-4 py-2 text-xs font-medium text-white hover:bg-[#6f7bf0] disabled:opacity-60"
              >
                {seeding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Accept Assignment AI-001 from Sarah
              </button>
            </div>
          )}
        </div>

        {/* AI Colleagues Availability */}
        <div className="surface-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#eef0f4]">Engineering Colleagues</h3>
            <Link to="/team" className="text-xs text-[#8a94f2] hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2.5">
            {employees.map((emp) => (
              <Link
                key={emp.id}
                to={`/chat/${emp.id}`}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0e1015] p-2.5 transition hover:border-white/[0.14] hover:bg-[#191d26]"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: `${emp.accent_color}30`, border: `1px solid ${emp.accent_color}66` }}
                  >
                    {emp.name[0]}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[#eef0f4]">{emp.name}</div>
                    <div className="text-[11px] text-[#646c7d]">{emp.role}</div>
                  </div>
                </div>
                <span className="h-2 w-2 rounded-full bg-emerald-400" title="Online" />
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Conversations + Activity Feed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="surface-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-[#eef0f4]">Recent Conversations</h3>
          {summary?.recent_conversations.length ? (
            <div className="space-y-2">
              {summary.recent_conversations.map((conv) => (
                <Link
                  key={conv.id}
                  to={`/chat/${conv.agent_id}`}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0e1015] px-3 py-2.5 hover:bg-[#191d26]"
                >
                  <span className="text-xs font-medium text-[#eef0f4]">{conv.title}</span>
                  <span className="font-mono text-[11px] text-[#646c7d]">
                    {new Date(conv.last_message_at).toLocaleDateString()}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#646c7d]">
              No conversations yet. Start a 1-on-1 with Sarah or Alex in Team Chat.
            </p>
          )}
        </div>

        <div className="surface-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#8a94f2]" />
            <h3 className="text-sm font-semibold text-[#eef0f4]">Company Activity Feed</h3>
          </div>
          {summary?.activity_feed.length ? (
            <div className="space-y-2">
              {summary.activity_feed.slice(0, 5).map((act) => (
                <div
                  key={act.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0e1015] px-3 py-2"
                >
                  <div className="text-xs text-[#eef0f4]">{act.summary}</div>
                  <span className="shrink-0 font-mono text-[11px] text-[#646c7d]">
                    {new Date(act.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#646c7d]">No engineering activity recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};
