import type {
  ChatMessage,
  Conversation,
  DashboardSummary,
  Employee,
  LearningResource,
  PerformanceReport,
  Project,
  ProjectReview,
  ProjectTask,
  SendMessageResponse,
  TargetAgent,
  UserProfile,
  UserProgress,
  Workspace,
} from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const TOKEN_STORAGE_KEY = 'ai_workspace_access_token';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const getCache = new Map<string, CacheEntry>();
const inFlightGets = new Map<string, Promise<unknown>>();

export function clearApiCache(): void {
  getCache.clear();
  inFlightGets.clear();
}

function invalidateCachePrefix(prefix: string): void {
  for (const key of getCache.keys()) {
    if (key.includes(prefix)) {
      getCache.delete(key);
    }
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  clearApiCache();
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = true,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (requiresAuth) {
    const token = getStoredToken();
    if (!token) {
      throw new ApiError(401, 'Not authenticated. Please sign in.');
    }
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the engineering backend. If hosted on Render free tier, it may be waking up—please retry in a few seconds.',
    );
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      detail = errBody.detail || errBody.message || detail;
    } catch {
      // ignore JSON parse failure
    }
    if (response.status === 401 && requiresAuth) {
      setStoredToken(null);
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

async function cachedGet<T>(path: string, ttlMs: number): Promise<T> {
  const token = getStoredToken() || 'anon';
  // Scope cache key to current token so private data is never shared across users
  const cacheKey = `${token.slice(-16)}:${path}`;
  const now = Date.now();

  const cached = getCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const existingFlight = inFlightGets.get(cacheKey);
  if (existingFlight) {
    return (await existingFlight) as T;
  }

  const promise = apiRequest<T>(path)
    .then((data) => {
      getCache.set(cacheKey, { value: data, expiresAt: Date.now() + ttlMs });
      return data;
    })
    .finally(() => {
      inFlightGets.delete(cacheKey);
    });

  inFlightGets.set(cacheKey, promise);
  return await promise;
}

export const authApi = {
  register: (email: string, password: string, fullName: string) =>
    apiRequest<{
      message: string;
      session_available: boolean;
      access_token?: string | null;
      user: { id: string; email: string };
    }>(
      '/api/v1/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ email, password, full_name: fullName }),
      },
      false,
    ),

  login: (email: string, password: string) =>
    apiRequest<{
      access_token: string;
      refresh_token?: string;
      token_type: string;
      user: { id: string; email: string };
    }>(
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    ),

  logout: async () => {
    try {
      return await apiRequest<{ message: string }>('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      clearApiCache();
    }
  },

  me: () =>
    cachedGet<{ profile: UserProfile; workspace: Workspace | null }>('/api/v1/auth/me', 60_000),
};

export const chatApi = {
  listEmployees: () =>
    cachedGet<{ employees: Employee[] }>('/api/v1/chat/employees', 300_000),

  listConversations: () =>
    cachedGet<{ conversations: Conversation[] }>('/api/v1/chat/conversations', 30_000),

  getMessages: (agentId: TargetAgent) =>
    cachedGet<{ conversation_id: string | null; messages: ChatMessage[] }>(
      `/api/v1/chat/conversations/${agentId}/messages`,
      60_000,
    ),

  clearConversation: async (agentId: TargetAgent) => {
    const res = await apiRequest<{ cleared: boolean }>(
      `/api/v1/chat/conversations/${agentId}`,
      { method: 'DELETE' },
    );
    invalidateCachePrefix(`/api/v1/chat/conversations/${agentId}/messages`);
    invalidateCachePrefix('/api/v1/chat/conversations');
    invalidateCachePrefix('/api/v1/dashboard/summary');
    return res;
  },

  sendMessage: async (agentId: TargetAgent, message: string) => {
    const res = await apiRequest<SendMessageResponse>('/api/v1/chat/send', {
      method: 'POST',
      body: JSON.stringify({ agent_id: agentId, message }),
    });
    // Update cached message list in place so tab switches stay instant
    const token = getStoredToken() || 'anon';
    const msgKey = `${token.slice(-16)}:/api/v1/chat/conversations/${agentId}/messages`;
    const cached = getCache.get(msgKey)?.value as
      | { conversation_id: string | null; messages: ChatMessage[] }
      | undefined;
    if (cached) {
      getCache.set(msgKey, {
        value: {
          conversation_id: res.conversation_id,
          messages: [...cached.messages, res.user_message, ...res.agent_messages],
        },
        expiresAt: Date.now() + 60_000,
      });
    }
    invalidateCachePrefix('/api/v1/chat/conversations');
    invalidateCachePrefix('/api/v1/dashboard/summary');
    return res;
  },
};

export const projectsApi = {
  list: () => cachedGet<{ projects: Project[] }>('/api/v1/projects', 30_000),

  seedInitial: async () => {
    const res = await apiRequest<{ project: Project; tasks: ProjectTask[]; seeded: boolean }>(
      '/api/v1/projects/seed-initial',
      { method: 'POST' },
    );
    invalidateCachePrefix('/api/v1/projects');
    invalidateCachePrefix('/api/v1/dashboard/');
    return res;
  },

  getDetail: (projectId: string) =>
    cachedGet<{ project: Project; tasks: ProjectTask[]; reviews: ProjectReview[] }>(
      `/api/v1/projects/${projectId}`,
      30_000,
    ),

  updateTask: async (
    taskId: string,
    payload: { status?: ProjectTask['status']; submission_notes?: string },
  ) => {
    const res = await apiRequest<{ task: ProjectTask }>(`/api/v1/projects/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    invalidateCachePrefix('/api/v1/projects');
    invalidateCachePrefix('/api/v1/dashboard/');
    return res;
  },

  submitProject: async (
    projectId: string,
    submissionContent: string,
    reviewerAgent: 'alex' | 'daniel' | 'emma',
  ) => {
    const res = await apiRequest<{ review: ProjectReview; project_status: Project['status'] }>(
      `/api/v1/projects/${projectId}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({
          submission_content: submissionContent,
          reviewer_agent: reviewerAgent,
        }),
      },
    );
    invalidateCachePrefix('/api/v1/projects');
    invalidateCachePrefix('/api/v1/dashboard/');
    return res;
  },
};

export const learningApi = {
  listResources: (params?: { category?: string; difficulty?: string; resource_type?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.resource_type) qs.set('resource_type', params.resource_type);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return cachedGet<{ resources: LearningResource[] }>(
      `/api/v1/learning/resources${suffix}`,
      120_000,
    );
  },

  getProgress: () =>
    cachedGet<{ progress: UserProgress[] }>('/api/v1/learning/progress', 30_000),

  updateProgress: async (payload: {
    resource_id: string;
    status: UserProgress['status'];
    progress_percent: number;
    notes?: string;
  }) => {
    const res = await apiRequest<{ progress: UserProgress }>('/api/v1/learning/progress', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    invalidateCachePrefix('/api/v1/learning/progress');
    invalidateCachePrefix('/api/v1/dashboard/performance');
    return res;
  },

  getRecommendations: () =>
    cachedGet<{
      active_project_code: string;
      recommended_by: string;
      resources: LearningResource[];
    }>('/api/v1/learning/recommendations', 60_000),
};

export const dashboardApi = {
  getSummary: () => cachedGet<DashboardSummary>('/api/v1/dashboard/summary', 30_000),
  getPerformance: () => cachedGet<PerformanceReport>('/api/v1/dashboard/performance', 30_000),
};
