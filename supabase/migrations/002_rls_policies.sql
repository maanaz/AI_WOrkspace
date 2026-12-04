-- =============================================================================
-- AI WORKSPACE - ROW LEVEL SECURITY (RLS) POLICIES
-- Migration: 002_rls_policies.sql
-- Security Rule: One user must NEVER access another user's private data.
-- =============================================================================

-- Helper function: checks if the current authenticated user is a member of a workspace
CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.workspace_members wm
        WHERE wm.workspace_id = ws_id
          AND wm.user_id = auth.uid()
    );
$$;

-- Enable RLS on ALL tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_activity ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. profiles: users can only read/update their own profile
-- -----------------------------------------------------------------------------
CREATE POLICY "profiles_select_own"
    ON public.profiles FOR SELECT
    USING (id = auth.uid());

CREATE POLICY "profiles_update_own"
    ON public.profiles FOR UPDATE
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- -----------------------------------------------------------------------------
-- 2. workspaces: users can only access workspaces they belong to
-- -----------------------------------------------------------------------------
CREATE POLICY "workspaces_select_member"
    ON public.workspaces FOR SELECT
    USING (public.is_workspace_member(id));

CREATE POLICY "workspaces_insert_owner"
    ON public.workspaces FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "workspaces_update_owner"
    ON public.workspaces FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "workspaces_delete_owner"
    ON public.workspaces FOR DELETE
    USING (owner_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 3. workspace_members: users can view their own memberships
-- -----------------------------------------------------------------------------
CREATE POLICY "workspace_members_select_own"
    ON public.workspace_members FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "workspace_members_insert_owner"
    ON public.workspace_members FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.workspaces w
            WHERE w.id = workspace_id AND w.owner_id = auth.uid()
        )
    );

-- -----------------------------------------------------------------------------
-- 4. projects: workspace-isolated
-- -----------------------------------------------------------------------------
CREATE POLICY "projects_select_member"
    ON public.projects FOR SELECT
    USING (public.is_workspace_member(workspace_id));

CREATE POLICY "projects_insert_member"
    ON public.projects FOR INSERT
    WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "projects_update_member"
    ON public.projects FOR UPDATE
    USING (public.is_workspace_member(workspace_id))
    WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "projects_delete_member"
    ON public.projects FOR DELETE
    USING (public.is_workspace_member(workspace_id));

-- -----------------------------------------------------------------------------
-- 5. tasks: workspace-isolated
-- -----------------------------------------------------------------------------
CREATE POLICY "tasks_select_member"
    ON public.tasks FOR SELECT
    USING (public.is_workspace_member(workspace_id));

CREATE POLICY "tasks_insert_member"
    ON public.tasks FOR INSERT
    WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "tasks_update_member"
    ON public.tasks FOR UPDATE
    USING (public.is_workspace_member(workspace_id))
    WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "tasks_delete_member"
    ON public.tasks FOR DELETE
    USING (public.is_workspace_member(workspace_id));

-- -----------------------------------------------------------------------------
-- 6. conversations: strict user + workspace isolation
-- -----------------------------------------------------------------------------
CREATE POLICY "conversations_select_own"
    ON public.conversations FOR SELECT
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "conversations_insert_own"
    ON public.conversations FOR INSERT
    WITH CHECK (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "conversations_update_own"
    ON public.conversations FOR UPDATE
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id))
    WITH CHECK (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "conversations_delete_own"
    ON public.conversations FOR DELETE
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

-- -----------------------------------------------------------------------------
-- 7. messages: strict user + workspace isolation
-- -----------------------------------------------------------------------------
CREATE POLICY "messages_select_own"
    ON public.messages FOR SELECT
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "messages_insert_own"
    ON public.messages FOR INSERT
    WITH CHECK (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "messages_delete_own"
    ON public.messages FOR DELETE
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

-- -----------------------------------------------------------------------------
-- 8. project_reviews: workspace-isolated
-- -----------------------------------------------------------------------------
CREATE POLICY "project_reviews_select_member"
    ON public.project_reviews FOR SELECT
    USING (public.is_workspace_member(workspace_id));

CREATE POLICY "project_reviews_insert_member"
    ON public.project_reviews FOR INSERT
    WITH CHECK (public.is_workspace_member(workspace_id));

-- -----------------------------------------------------------------------------
-- 9. learning_resources: authenticated users can read curated catalog only
-- -----------------------------------------------------------------------------
CREATE POLICY "learning_resources_select_authenticated"
    ON public.learning_resources FOR SELECT
    TO authenticated
    USING (true);

-- -----------------------------------------------------------------------------
-- 10. user_progress: strict user + workspace isolation
-- -----------------------------------------------------------------------------
CREATE POLICY "user_progress_select_own"
    ON public.user_progress FOR SELECT
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "user_progress_insert_own"
    ON public.user_progress FOR INSERT
    WITH CHECK (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "user_progress_update_own"
    ON public.user_progress FOR UPDATE
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id))
    WITH CHECK (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

-- -----------------------------------------------------------------------------
-- 11. agent_activity: strict user + workspace isolation
-- -----------------------------------------------------------------------------
CREATE POLICY "agent_activity_select_own"
    ON public.agent_activity FOR SELECT
    USING (user_id = auth.uid() AND public.is_workspace_member(workspace_id));

CREATE POLICY "agent_activity_insert_own"
    ON public.agent_activity FOR INSERT
    WITH CHECK (user_id = auth.uid() AND public.is_workspace_member(workspace_id));
