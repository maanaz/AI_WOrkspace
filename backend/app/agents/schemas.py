from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

AgentId = Literal["sarah", "alex", "priya", "daniel", "emma", "maya"]


class SupervisorRouteDecision(BaseModel):
    """Structured routing decision returned by the Supervisor."""

    primary_agent: AgentId
    collaborators: List[AgentId] = Field(default_factory=list, max_length=2)
    intent: str = Field(..., min_length=2, max_length=120)
    reason: str = Field(..., min_length=2, max_length=300)


class PlannedTask(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    instructions: str = Field(..., min_length=10, max_length=2000)
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    assigned_agent: AgentId = "alex"


class ProjectPlanOutput(BaseModel):
    """Structured JSON output when Sarah creates or breaks down a project."""

    project_code: str = Field(..., min_length=2, max_length=20)
    title: str = Field(..., min_length=3, max_length=160)
    summary: str
    tasks: List[PlannedTask] = Field(default_factory=list, min_length=1, max_length=8)


class ReviewEvaluationOutput(BaseModel):
    """Structured JSON output for Emma/Alex project or task reviews."""

    verdict: Literal["approved", "changes_requested", "needs_discussion"]
    rubric_scores: Dict[str, int] = Field(
        default_factory=dict,
        description="Scores 1-5 on explicit criteria like requirements_coverage, architecture, testing, security",
    )
    feedback_summary: str
    action_items: List[str] = Field(default_factory=list)
