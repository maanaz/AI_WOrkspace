export type AgentId = 'sarah' | 'alex' | 'priya' | 'daniel' | 'emma' | 'maya';
export type TargetAgent = AgentId | 'supervisor';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  designation: string;
  avatar_url?: string | null;
  experience_level?: string;
  daily_message_count: number;
  daily_message_limit: number;
  quota_reset_date?: string;
}

export interface Workspace {
  id: string;
  owner_id: string;
  name: string;
  company_name: string;
  description: string;
}

export interface Employee {
  id: AgentId;
  name: string;
  role: string;
  expertise: string[];
  accent_color: string;
  availability: string;
}

export interface Conversation {
  id: string;
  workspace_id: string;
  user_id: string;
  agent_id: TargetAgent;
  project_id?: string | null;
  title: string;
  last_message_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_type: 'user' | 'agent' | 'system';
  sender_agent_id?: TargetAgent | null;
  content: string;
  token_count?: number;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface SendMessageResponse {
  conversation_id: string;
  routing: {
    primary_agent: AgentId;
    collaborators: AgentId[];
    intent: string;
    reason: string;
  };
  user_message: ChatMessage;
  agent_messages: ChatMessage[];
  quota: {
    used: number;
    limit: number;
    remaining: number;
  };
}

export interface Project {
  id: string;
  workspace_id: string;
  project_code: string;
  title: string;
  client_requirement: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  status: 'assigned' | 'in_progress' | 'in_review' | 'completed';
  assigned_by: string;
  assigned_reviewers: string[];
  deadline?: string | null;
  submission_content?: string | null;
  submitted_at?: string | null;
  created_at: string;
}

export interface ProjectTask {
  id: string;
  workspace_id: string;
  project_id: string;
  title: string;
  instructions: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'todo' | 'in_progress' | 'in_review' | 'done';
  assigned_agent: AgentId;
  order_index: number;
  submission_notes?: string | null;
  due_date?: string | null;
  completed_at?: string | null;
}

export interface ProjectReview {
  id: string;
  project_id: string;
  reviewer_agent: AgentId;
  verdict: 'approved' | 'changes_requested' | 'needs_discussion';
  rubric_scores: Record<string, number>;
  feedback_summary: string;
  action_items: string[];
  created_at: string;
}

export interface LearningResource {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  resource_type: 'youtube' | 'documentation' | 'course' | 'certification' | 'exercise';
  url: string;
  is_free: boolean;
  has_certificate: boolean;
  certificate_note?: string | null;
  related_project_codes: string[];
}

export interface UserProgress {
  id: string;
  resource_id: string;
  status: 'not_started' | 'in_progress' | 'completed';
  progress_percent: number;
  notes?: string | null;
  updated_at: string;
}

export interface AgentActivity {
  id: string;
  actor_agent: TargetAgent;
  target_agent?: string | null;
  activity_type: string;
  summary: string;
  created_at: string;
}

export interface DashboardSummary {
  profile: UserProfile | null;
  current_project: Project | null;
  pending_tasks: ProjectTask[];
  project_progress_percent: number;
  recent_conversations: Conversation[];
  activity_feed: AgentActivity[];
}

export interface PerformanceReport {
  projects_completed: number;
  projects_total: number;
  tasks_completed: number;
  tasks_total: number;
  reviews: ProjectReview[];
  learning_completed: number;
  learning_in_progress: number;
}
