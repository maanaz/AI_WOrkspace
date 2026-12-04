import React, { useEffect, useState } from 'react';
import { AlertCircle, Award, CheckSquare, FolderCheck, Loader2 } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { dashboardApi } from '../services/api';
import type { PerformanceReport } from '../types';

export const PerformancePage: React.FC = () => {
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dashboardApi
      .getPerformance()
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load performance'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#9aa2b1]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Computing performance report...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-[#eef0f4]">My Performance</h2>
        <p className="text-xs text-[#9aa2b1]">
          Objective metrics computed from completed deliverables, rubric reviews, and learning progress.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="surface-card p-5">
              <div className="flex items-center gap-2 text-xs text-[#9aa2b1]">
                <FolderCheck className="h-4 w-4 text-[#8a94f2]" />
                Projects Completed
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-[#eef0f4]">
                {report.projects_completed} / {report.projects_total}
              </div>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center gap-2 text-xs text-[#9aa2b1]">
                <CheckSquare className="h-4 w-4 text-emerald-400" />
                Tasks Completed
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-[#eef0f4]">
                {report.tasks_completed} / {report.tasks_total}
              </div>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center gap-2 text-xs text-[#9aa2b1]">
                <Award className="h-4 w-4 text-[#06b6d4]" />
                Learning Modules Completed
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-[#eef0f4]">
                {report.learning_completed}
                <span className="ml-2 text-xs font-normal text-[#646c7d]">
                  ({report.learning_in_progress} in progress)
                </span>
              </div>
            </div>
          </div>

          <div className="surface-card space-y-3 p-5">
            <h3 className="text-sm font-semibold text-[#eef0f4]">
              Rubric Review History ({report.reviews.length})
            </h3>
            {report.reviews.length === 0 ? (
              <p className="text-xs text-[#646c7d]">
                Submit work in the Engineering Workspace to receive your first rubric evaluation.
              </p>
            ) : (
              report.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-lg border border-white/[0.06] bg-[#0e1015] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium capitalize text-[#eef0f4]">
                      Reviewed by {rev.reviewer_agent}
                    </span>
                    <StatusBadge value={rev.verdict} />
                  </div>
                  <p className="mt-2 text-xs text-[#9aa2b1]">{rev.feedback_summary}</p>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
