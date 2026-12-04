-- =============================================================================
-- AI WORKSPACE - INITIAL DATABASE SCHEMA
-- Migration: 001_initial_schema.sql
-- Target: Supabase PostgreSQL 15+
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- Shared updated_at trigger function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL DEFAULT 'Junior AI Engineer',
    designation TEXT NOT NULL DEFAULT 'Junior AI Engineer',
    avatar_url TEXT,
    experience_level TEXT NOT NULL DEFAULT 'junior'
        CHECK (experience_level IN ('intern', 'junior', 'mid')),
    daily_message_count INTEGER NOT NULL DEFAULT 0 CHECK (daily_message_count >= 0),
    daily_message_limit INTEGER NOT NULL DEFAULT 40 CHECK (daily_message_limit > 0),
    quota_reset_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. workspaces
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
    company_name TEXT NOT NULL DEFAULT 'NexusAI Labs',
    description TEXT NOT NULL DEFAULT 'Engineering Department Workspace',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workspaces_owner_id ON public.workspaces(owner_id);

CREATE TRIGGER trg_workspaces_updated_at
    BEFORE UPDATE ON public.workspaces
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. workspace_members
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'owner'
        CHECK (role IN ('owner', 'admin', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, user_id)
);

CREATE INDEX idx_workspace_members_user_id ON public.workspace_members(user_id);
CREATE INDEX idx_workspace_members_workspace_id ON public.workspace_members(workspace_id);

-- -----------------------------------------------------------------------------
-- 4. projects
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    project_code TEXT NOT NULL CHECK (char_length(project_code) BETWEEN 2 AND 20),
    title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
    client_requirement TEXT NOT NULL,
    description TEXT NOT NULL,
    difficulty TEXT NOT NULL DEFAULT 'intermediate'
        CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
    status TEXT NOT NULL DEFAULT 'assigned'
        CHECK (status IN ('assigned', 'in_progress', 'in_review', 'completed')),
    assigned_by TEXT NOT NULL DEFAULT 'sarah',
    assigned_reviewers TEXT[] NOT NULL DEFAULT ARRAY['alex', 'daniel', 'emma'],
    deadline TIMESTAMPTZ,
    submission_content TEXT,
    submitted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, project_code)
);

CREATE INDEX idx_projects_workspace_id ON public.projects(workspace_id);
CREATE INDEX idx_projects_status ON public.projects(status);

CREATE TRIGGER trg_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. tasks
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 200),
    instructions TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    status TEXT NOT NULL DEFAULT 'todo'
        CHECK (status IN ('todo', 'in_progress', 'in_review', 'done')),
    assigned_agent TEXT NOT NULL DEFAULT 'sarah'
        CHECK (assigned_agent IN ('sarah', 'alex', 'priya', 'daniel', 'emma', 'maya')),
    order_index INTEGER NOT NULL DEFAULT 0,
    submission_notes TEXT,
    due_date TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_project_id ON public.tasks(project_id);
CREATE INDEX idx_tasks_workspace_id ON public.tasks(workspace_id);
CREATE INDEX idx_tasks_status ON public.tasks(status);

CREATE TRIGGER trg_tasks_updated_at
    BEFORE UPDATE ON public.tasks
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. conversations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    agent_id TEXT NOT NULL
        CHECK (agent_id IN ('sarah', 'alex', 'priya', 'daniel', 'emma', 'maya', 'supervisor')),
    project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT 'Direct Message',
    last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, user_id, agent_id)
);

CREATE INDEX idx_conversations_user_workspace ON public.conversations(user_id, workspace_id);

CREATE TRIGGER trg_conversations_updated_at
    BEFORE UPDATE ON public.conversations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. messages
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    sender_type TEXT NOT NULL CHECK (sender_type IN ('user', 'agent', 'system')),
    sender_agent_id TEXT
        CHECK (sender_agent_id IS NULL OR sender_agent_id IN ('sarah', 'alex', 'priya', 'daniel', 'emma', 'maya', 'supervisor')),
    content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 16000),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    token_count INTEGER NOT NULL DEFAULT 0 CHECK (token_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_conversation_created ON public.messages(conversation_id, created_at ASC);
CREATE INDEX idx_messages_workspace_id ON public.messages(workspace_id);

-- -----------------------------------------------------------------------------
-- 8. project_reviews
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
    reviewer_agent TEXT NOT NULL
        CHECK (reviewer_agent IN ('sarah', 'alex', 'priya', 'daniel', 'emma', 'maya')),
    verdict TEXT NOT NULL
        CHECK (verdict IN ('approved', 'changes_requested', 'needs_discussion')),
    rubric_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    feedback_summary TEXT NOT NULL,
    action_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_project_reviews_project_id ON public.project_reviews(project_id);
CREATE INDEX idx_project_reviews_workspace_id ON public.project_reviews(workspace_id);

-- -----------------------------------------------------------------------------
-- 9. learning_resources (Global curated catalog, read-only for users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.learning_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN (
        'Python', 'Machine Learning', 'Deep Learning', 'NLP',
        'Generative AI', 'LLMs', 'RAG', 'Vector Databases',
        'Agentic AI', 'LangGraph', 'MLOps', 'Docker',
        'Cloud', 'AI Engineer Interview Prep'
    )),
    difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
    resource_type TEXT NOT NULL CHECK (resource_type IN (
        'youtube', 'documentation', 'course', 'certification', 'exercise'
    )),
    url TEXT NOT NULL,
    is_free BOOLEAN NOT NULL DEFAULT TRUE,
    has_certificate BOOLEAN NOT NULL DEFAULT FALSE,
    certificate_note TEXT,
    related_project_codes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_learning_resources_category ON public.learning_resources(category);
CREATE INDEX idx_learning_resources_type ON public.learning_resources(resource_type);

-- -----------------------------------------------------------------------------
-- 10. user_progress
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    resource_id UUID REFERENCES public.learning_resources(id) ON DELETE CASCADE,
    skill_name TEXT,
    status TEXT NOT NULL DEFAULT 'not_started'
        CHECK (status IN ('not_started', 'in_progress', 'completed')),
    progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
    notes TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workspace_id, user_id, resource_id)
);

CREATE INDEX idx_user_progress_user_workspace ON public.user_progress(user_id, workspace_id);

CREATE TRIGGER trg_user_progress_updated_at
    BEFORE UPDATE ON public.user_progress
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. agent_activity (Audit & Company Activity Feed)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agent_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    actor_agent TEXT NOT NULL
        CHECK (actor_agent IN ('sarah', 'alex', 'priya', 'daniel', 'emma', 'maya', 'supervisor')),
    target_agent TEXT
        CHECK (target_agent IS NULL OR target_agent IN ('sarah', 'alex', 'priya', 'daniel', 'emma', 'maya', 'user')),
    activity_type TEXT NOT NULL
        CHECK (activity_type IN (
            'message_routed', 'project_assigned', 'task_created',
            'architecture_review', 'qa_review', 'resource_recommended',
            'agent_handoff', 'error_handled'
        )),
    summary TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_activity_workspace_created ON public.agent_activity(workspace_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- Auto-provision profile + default workspace on Supabase Auth signup
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    new_workspace_id UUID;
    display_name TEXT;
BEGIN
    display_name := COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
        SPLIT_PART(NEW.email, '@', 1),
        'Junior AI Engineer'
    );

    INSERT INTO public.profiles (id, email, full_name, designation)
    VALUES (NEW.id, NEW.email, display_name, 'Junior AI Engineer');

    INSERT INTO public.workspaces (owner_id, name, company_name)
    VALUES (NEW.id, display_name || '''s Engineering Workspace', 'NexusAI Labs')
    RETURNING id INTO new_workspace_id;

    INSERT INTO public.workspace_members (workspace_id, user_id, role)
    VALUES (new_workspace_id, NEW.id, 'owner');

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
