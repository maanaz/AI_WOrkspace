-- =============================================================================
-- AI WORKSPACE - CURATED LEARNING RESOURCES SEED
-- Migration: 003_seed_learning_resources.sql
-- Only verified official documentation and well-known free resources.
-- =============================================================================

INSERT INTO public.learning_resources
    (title, description, category, difficulty, resource_type, url, is_free, has_certificate, certificate_note, related_project_codes)
VALUES
    (
        'FastAPI Official Tutorial & User Guide',
        'Comprehensive official guide covering Pydantic validation, dependency injection, security/JWT, and async endpoints.',
        'Python',
        'beginner',
        'documentation',
        'https://fastapi.tiangolo.com/tutorial/',
        TRUE,
        FALSE,
        NULL,
        ARRAY['AI-001']
    ),
    (
        'LangChain RAG Tutorial (Official Docs)',
        'Step-by-step official guide to building Retrieval-Augmented Generation pipelines with document loaders, splitters, and vector stores.',
        'RAG',
        'intermediate',
        'documentation',
        'https://python.langchain.com/docs/tutorials/rag/',
        TRUE,
        FALSE,
        NULL,
        ARRAY['AI-001']
    ),
    (
        'LangGraph Quickstart & Multi-Agent Workflows',
        'Official documentation for stateful, supervisor-based multi-agent orchestration graphs.',
        'LangGraph',
        'intermediate',
        'documentation',
        'https://langchain-ai.github.io/langgraph/tutorials/introduction/',
        TRUE,
        FALSE,
        NULL,
        ARRAY['AI-001']
    ),
    (
        'Hugging Face NLP Course (Free)',
        'Hands-on free course covering Transformers, tokenizers, embeddings, and semantic search.',
        'NLP',
        'intermediate',
        'course',
        'https://huggingface.co/learn/nlp-course/chapter1/1',
        TRUE,
        TRUE,
        'Free completion certificate via Hugging Face course quizzes',
        ARRAY['AI-001']
    ),
    (
        'Anthropic Prompt Engineering Guide',
        'Practical techniques for reducing hallucinations, enforcing citations, and structured outputs in LLM apps.',
        'LLMs',
        'beginner',
        'documentation',
        'https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview',
        TRUE,
        FALSE,
        NULL,
        ARRAY['AI-001']
    ),
    (
        'Pytest Official Documentation',
        'Official guide for writing unit tests, fixtures, parametrized edge-case tests, and FastAPI test suites.',
        'Python',
        'beginner',
        'documentation',
        'https://docs.pytest.org/en/stable/getting-started.html',
        TRUE,
        FALSE,
        NULL,
        ARRAY['AI-001']
    ),
    (
        'PostgreSQL Row Level Security (Official Docs)',
        'Official PostgreSQL documentation on multi-tenant Row Level Security policies.',
        'MLOps',
        'intermediate',
        'documentation',
        'https://www.postgresql.org/docs/current/ddl-rowsecurity.html',
        TRUE,
        FALSE,
        NULL,
        ARRAY['AI-001']
    ),
    (
        'Docker Get Started Guide',
        'Official containerization tutorial for packaging Python FastAPI services.',
        'Docker',
        'beginner',
        'documentation',
        'https://docs.docker.com/get-started/',
        TRUE,
        FALSE,
        NULL,
        ARRAY['AI-001']
    )
ON CONFLICT DO NOTHING;
