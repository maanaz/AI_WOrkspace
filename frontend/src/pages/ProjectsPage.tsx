import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Calendar, Code2, Loader2, Sparkles } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { projectsApi } from '../services/api';
import type { Project, ProjectTask } from '../types';

export const ProjectsPage: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasksByProject, setTasksByProject] = useState<Record<string, ProjectTask[]>>({});
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const listRes = await projectsApi.list();
      setProjects(listRes.projects);
      const details = await Promise.all(
        listRes.projects.map((p) => projectsApi.getDetail(p.id)),
      );
      const map: Record<string, ProjectTask[]> = {};
      details.forEach((d) => {
        map[d.project.id] = d.tasks;
      });
      setTasksByProject(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await projectsApi.seedInitial();
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign AI-001');
    } finally {
      setSeeding(false);
    }
  };

  const handleStatusChange = async (projectId: string, taskId: string, status: ProjectTask['status']) => {
    try {
      const res = await projectsApi.updateTask(taskId, { status });
      setTasksByProject((prev) => ({
        ...prev,
        [projectId]: (prev[projectId] || []).map((t) => (t.id === taskId ? res.task : t)),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#9aa2b1]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading projects...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#eef0f4]">My Projects & Tasks</h2>
          <p className="text-xs text-[#9aa2b1]">
            Track assigned engineering deliverables, deadlines, and peer reviewers.
          </p>
        </div>
        {projects.length === 0 && (
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeed()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#5e6ad2] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#6f7bf0]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Assign AI-001 from Sarah
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {projects.length === 0 ? (
        <div className="surface-card p-8 text-center">
          <p className="text-sm text-[#eef0f4]">No projects assigned to your workspace yet.</p>
          <p className="mt-1 text-xs text-[#646c7d]">
            Click &ldquo;Assign AI-001 from Sarah&rdquo; to start your first RAG engineering assignment.
          </p>
        </div>
      ) : (
        projects.map((proj) => {
          const tasks = tasksByProject[proj.id] || [];
          return (
            <div key={proj.id} className="surface-card space-y-4 p-5">
              <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] pb-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#5e6ad2]/15 px-2 py-0.5 font-mono text-xs text-[#9aa6ff]">
                      {proj.project_code}
                    </span>
                    <h3 className="text-base font-semibold text-[#eef0f4]">{proj.title}</h3>
                    <StatusBadge value={proj.status} />
                    <StatusBadge value={proj.difficulty} />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#9aa2b1]">
                    {proj.client_requirement}
                  </p>
                </div>

                <Link
                  to="/workspace"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#5e6ad2] px-3 py-2 text-xs font-medium text-white hover:bg-[#6f7bf0]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Submit Work
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#9aa2b1]">
                <span>
                  Assigned by: <strong className="capitalize text-[#eef0f4]">{proj.assigned_by}</strong>
                </span>
                <span>
                  Reviewers:{' '}
                  <strong className="capitalize text-[#eef0f4]">
                    {proj.assigned_reviewers.join(', ')}
                  </strong>
                </span>
                {proj.deadline && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    Due {new Date(proj.deadline).toLocaleDateString()}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-[#9aa2b1]">Project Tasks ({tasks.length})</div>
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0e1015] p-3 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[#eef0f4]">{task.title}</span>
                        <StatusBadge value={task.priority} />
                      </div>
                      <p className="text-[11px] text-[#9aa2b1]">{task.instructions}</p>
                      <div className="text-[11px] text-[#646c7d]">
                        Assigned reviewer: <span className="capitalize text-[#9aa2b1]">{task.assigned_agent}</span>
                      </div>
                    </div>

                    <select
                      value={task.status}
                      onChange={(e) =>
                        void handleStatusChange(
                          proj.id,
                          task.id,
                          e.target.value as ProjectTask['status'],
                        )
                      }
                      className="rounded-md border border-white/[0.12] bg-[#13161d] px-2.5 py-1.5 font-mono text-xs text-[#eef0f4] focus:border-[#5e6ad2] focus:outline-none"
                    >
                      <option value="todo">todo</option>
                      <option value="in_progress">in_progress</option>
                      <option value="in_review">in_review</option>
                      <option value="done">done</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
