import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BookOpen, ExternalLink, Loader2, Sparkles } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { learningApi } from '../services/api';
import type { LearningResource, UserProgress } from '../types';

export const LearningHubPage: React.FC = () => {
  const [resources, setResources] = useState<LearningResource[]>([]);
  const [recommended, setRecommended] = useState<LearningResource[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, UserProgress>>({});
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLearning = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resList, recRes, progRes] = await Promise.all([
        learningApi.listResources(categoryFilter ? { category: categoryFilter } : undefined),
        learningApi.getRecommendations(),
        learningApi.getProgress(),
      ]);
      setResources(resList.resources);
      setRecommended(recRes.resources);
      const map: Record<string, UserProgress> = {};
      progRes.progress.forEach((p) => {
        map[p.resource_id] = p;
      });
      setProgressMap(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Learning Hub');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    void loadLearning();
  }, [loadLearning]);

  const handleProgressChange = async (
    resourceId: string,
    status: UserProgress['status'],
  ) => {
    const pct = status === 'completed' ? 100 : status === 'in_progress' ? 50 : 0;
    try {
      const res = await learningApi.updateProgress({
        resource_id: resourceId,
        status,
        progress_percent: pct,
      });
      setProgressMap((prev) => ({ ...prev, [resourceId]: res.progress }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save learning progress');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[#9aa2b1]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading curated resources...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#eef0f4]">Learning Hub</h2>
          <p className="text-xs text-[#9aa2b1]">
            Verified documentation, free courses, and exercises curated by Maya for your active project.
          </p>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-white/[0.12] bg-[#13161d] px-3 py-1.5 text-xs text-[#eef0f4] focus:border-[#5e6ad2] focus:outline-none"
        >
          <option value="">All Categories</option>
          <option value="Python">Python</option>
          <option value="RAG">RAG</option>
          <option value="LLMs">LLMs</option>
          <option value="LangGraph">LangGraph</option>
          <option value="NLP">NLP</option>
          <option value="Docker">Docker</option>
          <option value="MLOps">MLOps</option>
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {recommended.length > 0 && !categoryFilter && (
        <div className="surface-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#06b6d4]" />
            <h3 className="text-sm font-semibold text-[#eef0f4]">
              Recommended by Maya for Your Active Project
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {recommended.slice(0, 4).map((r) => (
              <a
                key={r.id}
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0e1015] p-3 hover:border-[#06b6d4]/40"
              >
                <div>
                  <div className="text-xs font-medium text-[#eef0f4]">{r.title}</div>
                  <div className="mt-1 text-[11px] text-[#9aa2b1]">
                    {r.category} • {r.resource_type} • {r.difficulty}
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#06b6d4]" />
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {resources.length === 0 ? (
          <div className="surface-card col-span-full p-6 text-center text-xs text-[#646c7d]">
            No learning resources found. Ensure migration 003_seed_learning_resources.sql has been applied.
          </div>
        ) : (
          resources.map((res) => {
            const prog = progressMap[res.id];
            return (
              <div key={res.id} className="surface-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#06b6d4]">
                      <BookOpen className="h-3.5 w-3.5" />
                      {res.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge value={res.difficulty} />
                      <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        {res.is_free ? 'FREE' : 'PAID'}
                      </span>
                    </div>
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-[#eef0f4]">{res.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9aa2b1]">{res.description}</p>
                  {res.has_certificate && res.certificate_note && (
                    <p className="mt-2 text-[11px] text-amber-300">
                      Certificate: {res.certificate_note}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8a94f2] hover:underline"
                  >
                    Open Resource <ExternalLink className="h-3 w-3" />
                  </a>

                  <select
                    value={prog?.status || 'not_started'}
                    onChange={(e) =>
                      void handleProgressChange(
                        res.id,
                        e.target.value as UserProgress['status'],
                      )
                    }
                    className="rounded-md border border-white/[0.1] bg-[#0e1015] px-2 py-1 font-mono text-[11px] text-[#eef0f4] focus:border-[#5e6ad2] focus:outline-none"
                  >
                    <option value="not_started">not_started</option>
                    <option value="in_progress">in_progress</option>
                    <option value="completed">completed</option>
                  </select>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
