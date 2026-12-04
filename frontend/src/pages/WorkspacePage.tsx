import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Send } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { projectsApi } from '../services/api';
import type { Project, ProjectReview, ProjectTask } from '../types';

export const WorkspacePage: React.FC = () => {
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [reviews, setReviews] = useState<ProjectReview[]>([]);
  const [submission, setSubmission] = useState('');
  const [reviewer, setReviewer] = useState<'emma' | 'alex' | 'daniel'>('emma');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const listRes = await projectsApi.list();
      if (listRes.projects.length > 0) {
        const detail = await projectsApi.getDetail(listRes.projects[0].id);
        setProject(detail.project);
        setTasks(detail.tasks);
        setReviews(detail.reviews);
        if (detail.project.submission_content) {
          setSubmission(detail.project.submission_content);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load engineering workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || submission.trim().length < 20) return;

    setSubmitting(true);
    setError(null);
    try {
      await projectsApi.submitProject(project.id, submission.trim(), reviewer);
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#9aa2b1]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading Engineering Workspace...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="surface-card p-6 text-center text-sm text-[#9aa2b1]">
        No active project yet. Visit Dashboard or My Projects to accept <strong className="text-[#eef0f4]">AI-001</strong> from Sarah.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
      {/* Left: Requirements & Task Instructions */}
      <div className="space-y-4 lg:col-span-2">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="rounded bg-[#5e6ad2]/15 px-2 py-0.5 font-mono text-xs text-[#9aa6ff]">
              {project.project_code}
            </span>
            <StatusBadge value={project.status} />
          </div>
          <h2 className="mt-2 text-base font-semibold text-[#eef0f4]">{project.title}</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#9aa2b1]">
            {project.client_requirement}
          </p>
        </div>

        <div className="surface-card p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#9aa2b1]">
            Task Checklist
          </h3>
          <div className="space-y-2.5">
            {tasks.map((t) => (
              <div key={t.id} className="rounded-lg border border-white/[0.06] bg-[#0e1015] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#eef0f4]">{t.title}</span>
                  <StatusBadge value={t.status} />
                </div>
                <p className="mt-1 text-[11px] text-[#9aa2b1]">{t.instructions}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Code / Architecture Submission & Rubric Reviews */}
      <div className="space-y-5 lg:col-span-3">
        <form onSubmit={(e) => void handleSubmit(e)} className="surface-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#eef0f4]">Submit Deliverable for Review</h3>
              <p className="text-[11px] text-[#646c7d]">
                Paste your architecture proposal, FastAPI code, or Pytest suite (not executed on server).
              </p>
            </div>

            <select
              value={reviewer}
              onChange={(e) => setReviewer(e.target.value as 'emma' | 'alex' | 'daniel')}
              className="rounded-lg border border-white/[0.12] bg-[#0e1015] px-3 py-1.5 text-xs text-[#eef0f4] focus:border-[#5e6ad2] focus:outline-none"
            >
              <option value="emma">Reviewer: Emma (QA)</option>
              <option value="alex">Reviewer: Alex (Tech Lead)</option>
              <option value="daniel">Reviewer: Daniel (Backend)</option>
            </select>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          <textarea
            rows={12}
            required
            minLength={20}
            value={submission}
            onChange={(e) => setSubmission(e.target.value)}
            placeholder="Describe your RAG pipeline, chunking strategy, FastAPI endpoints, citation guardrails, and Pytest cases..."
            className="w-full rounded-lg border border-white/[0.1] bg-[#0b0d11] p-3 font-mono text-xs leading-relaxed text-[#eef0f4] placeholder-[#646c7d] focus:border-[#5e6ad2] focus:outline-none"
          />

          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[#646c7d]">
              {submission.length} chars (min 20)
            </span>
            <button
              type="submit"
              disabled={submitting || submission.trim().length < 20}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5e6ad2] px-4 py-2 text-xs font-medium text-white hover:bg-[#6f7bf0] disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Submit for Rubric Review
            </button>
          </div>
        </form>

        {/* Reviews */}
        <div className="surface-card space-y-3 p-5">
          <h3 className="text-sm font-semibold text-[#eef0f4]">
            Engineering Reviews ({reviews.length})
          </h3>
          {reviews.length === 0 ? (
            <p className="text-xs text-[#646c7d]">No reviews submitted yet.</p>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0e1015] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold capitalize text-[#eef0f4]">
                    Reviewer: {rev.reviewer_agent}
                  </span>
                  <StatusBadge value={rev.verdict} />
                </div>
                <p className="text-xs leading-relaxed text-[#9aa2b1]">{rev.feedback_summary}</p>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {Object.entries(rev.rubric_scores).map(([key, score]) => (
                    <div
                      key={key}
                      className="rounded-md border border-white/[0.06] bg-[#13161d] px-2.5 py-2"
                    >
                      <div className="truncate text-[10px] capitalize text-[#646c7d]">
                        {key.replace(/_/g, ' ')}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-[#eef0f4]">
                        {score}/5
                      </div>
                    </div>
                  ))}
                </div>

                {rev.action_items.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-[#9aa2b1]">Action Items:</div>
                    {rev.action_items.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-xs text-[#eef0f4]">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a94f2]" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
