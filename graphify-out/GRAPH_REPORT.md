# Graph Report - yoshi-saddle  (2026-12-01)

## Corpus Check
- 281 files · ~199,318 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 4, .log 2)

## Summary
- 1842 nodes · 3553 edges · 114 communities (108 shown, 6 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 451 edges (avg confidence: 0.86)
- Token cost: 2,261,107 input · 0 output

## Community Hubs (Navigation)
- 프롬프트 작성 규칙·스킬 저작
- lang.js 언어 결정 코어
- i18n-check 정적 검사
- 검색 어댑터·딥리서치
- Git 워크플로우·테스트 규칙
- 개발 워크플로우 흐름
- deploy-harness 배포 스크립트
- flow-spec 리뷰 반영
- 훅 스크립트·Codex 감지
- dev-context·Codex 리뷰 어댑터
- 백엔드·코딩 스타일 패턴
- Python·코딩 표준 스킬
- lang.js 테스트 픽스처
- flow-init·lang.js 서브커맨드
- 컴포넌트 경계·메시지 카탈로그
- flow 커맨드 파이프라인
- 훅 테스트·경로 검증
- 배포 패리티 검증
- flow-impl Story 실행
- flow-init 쓰기 단계
- LangChain v1 마이그레이션
- Codex plan-review
- dev-context 전역 설정
- flow-pr·Git 설정
- LangChain 모델 통합
- 프로젝트 개요·graphify
- 어댑터 계약·skill-registry
- Story 커밋·자동 리뷰
- 토픽 라이프사이클 스펙
- 훅 인프라·경로 검증
- Task 추적·진행 가시성
- Eval 주도 프롬프트 사이클
- 리뷰 에이전트·보안 규칙
- LangGraph 고급 패턴
- worktree 프로비저닝
- planner·Story 타입
- CLAUDE.md·AGENTS.md 구조
- Postgres·DB 리뷰
- LangChain 퀵스타트·메모리
- 5-tier 스킬 체계
- flow-plan 자동 리뷰 루프
- 장기 메모리·Deep Agent 저장소
- 검증·에이전트 디버그
- 커밋 스코프·계약 문서
- 구현 계획 계약
- 하네스 가이드
- i18n-check 테스트
- 에이전트 조율 규칙
- 의존성 분석 스킬
- 스펙 결정 기록 계약
- DB 마이그레이션
- LLM 프로바이더 통합
- add-language-rules 카탈로그
- 배포 패턴
- Fastify 공통 패턴
- 워크플로우 대 에이전트
- lang.js 통합 테스트
- Codex 리뷰 상태 전이
- 딥리서치 어댑터 탐색
- 프롬프트 규칙 강화 채널
- Codex 스킬·Eval 스키마
- 위임 Language 줄
- 체크포인트·컴팩션
- Codex spec-review
- Docker 패턴
- Deep Agent 커스터마이징
- harness-audit 스크립트
- dev-context.js CLI 코드
- 커밋 메시지 노출 금지 정책
- statusline·크로스 플랫폼
- 검증 게이트·빌드 오류
- Claude API 패턴
- LangChain 레퍼런스 색인
- Fastify 퀵 레퍼런스
- 프론트엔드 패턴
- 스펙 문서 계약
- prompt-engineer 카탈로그
- flow-spec·브레인스토밍
- 배포 스크립트 테스트
- 아키텍트·모델 선택
- LangGraph 영속성·내구 실행
- Human-in-the-Loop
- Next.js·Turbopack
- harness:learn 카탈로그
- deploy-manifest 헬퍼
- dev-context 테스트
- prettier-format 훅
- flow-review 최종 리뷰
- E2E 테스트 패턴
- 메시지 카탈로그·i18n 검사
- deploy-manifest 테스트
- undeploy 스크립트
- TDD·하네스 감사
- LangChain 도구 정의
- LangChain 미들웨어
- suggest-compact 훅
- 지속 학습·패턴 추출
- flow-impl 카탈로그
- React Agent·수퍼바이저
- Fastify 스킬
- 컨텍스트 엔지니어링
- 서브그래프 패턴
- statusline 테스트
- 산출물 아카이브
- StateGraph 기초
- codex:setup 카탈로그
- 소규모: Global Error Handler
- 소규모: Route with Validation (TypeBox
- 소규모: eval-harness Codex skill messa
- 소규모: git-push-review.js
- 소규모: harness-optimizer agent messag
- 소규모: harness-optimizer agent messag
- 소규모: .claude/scripts/package.json
- 소규모: .harness/scripts/package.json

## God Nodes (most connected - your core abstractions)
1. `Component Boundaries: 5-tier Skill System` - 42 edges
2. `flow-spec skill` - 37 edges
3. `lang.js (language resolver CLI)` - 36 edges
4. `flow-plan skill` - 35 edges
5. `dev-context.js (topic lifecycle state CLI)` - 32 edges
6. `flow-impl skill` - 32 edges
7. `flow-init skill` - 27 edges
8. `flow-pr skill` - 24 edges
9. `flow-review skill` - 23 edges
10. `Harness guide (harness-guide.md)` - 23 edges

## Surprising Connections (you probably didn't know these)
- `Legacy /dev:* workflow command sequence` --semantically_similar_to--> `/flow-* workflow pipeline (spec to done)`  [INFERRED] [semantically similar]
  README.md → docs/specs/README.md
- `Post-fix verification (tsc, lint, test, build)` --semantically_similar_to--> `wf-verification skill`  [INFERRED] [semantically similar]
  src/.claude/agents/build-error-resolver.md → docs/specs/meta/command-skill-boundary.md
- `eval-harness Codex skill message catalog (ko)` --semantically_similar_to--> `plan-review message catalog (en): REVIEW_TARGET_CONFIRM`  [AMBIGUOUS] [semantically similar]
  src/.codex/skills/eval-harness/templates/messages.ko.md → src/.codex/skills/plan-review/templates/messages.en.md
- `harness-rules marker block with @.harness/rules imports` --implements--> `harness-rules begin/end marker block`  [INFERRED]
  src/CLAUDE.md → docs/specs/infrastructure/src-layout.md
- `Embedded harness-guide block in AGENTS.md` --references--> `/harness:learn`  [EXTRACTED]
  src/AGENTS.md → docs/specs/meta/skill-creator.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **/flow-* workflow pipeline stages** — docs_specs_topic_lifecycle_flow_spec, docs_specs_topic_lifecycle_flow_plan, docs_specs_topic_lifecycle_flow_impl, docs_specs_topic_lifecycle_flow_review, docs_specs_topic_lifecycle_flow_docs, docs_specs_topic_lifecycle_flow_pr, docs_specs_topic_lifecycle_flow_done [EXTRACTED 1.00]
- **Language resolution and message localization stack** — docs_specs_language_resolution_lang_js, docs_specs_language_resolution_language_block, docs_specs_flow_init_language_block_flow_init, docs_specs_message_catalogs_message_catalog, docs_specs_message_catalogs_language_line_delegation, docs_specs_message_catalogs_i18n_check_js [INFERRED 0.85]
- **Task tool progress tracking across planner and implementation agents** — docs_specs_planner_progress_tracking_task_tool, docs_specs_planner_progress_tracking_milestones_p1_p5, docs_specs_wf_task_tracking_wf_task_tracking, docs_specs_wf_task_tracking_step_9_5_sync, docs_specs_topic_lifecycle_flow_impl [INFERRED 0.85]
- **Flow skills forming the spec -> done development pipeline** — docs_specs_workflows_spec_flow_spec, docs_specs_workflows_plan_flow_plan, docs_specs_workflows_impl_flow_impl, docs_specs_workflows_review_flow_review, docs_specs_meta_command_skill_boundary_flow_verify, docs_specs_workflows_docs_flow_docs, docs_specs_workflows_pr_flow_pr, docs_specs_workflows_done_flow_done [EXTRACTED 1.00]
- **Search-adapter contract and its implementers/consumers** — docs_specs_meta_skill_registry_search_adapter_contract, docs_specs_meta_skill_registry_skill_registry, docs_specs_search_adapters_exa_adapter_exa, docs_specs_search_adapters_firecrawl_adapter_firecrawl, docs_specs_workflows_spec_adapter_deep_research [EXTRACTED 1.00]
- **Meta components that explicitly load prompt-authoring.md** — docs_specs_prompt_authoring_guide_prompt_authoring_md, docs_specs_meta_skill_creator_meta_skill_creator, docs_specs_workflows_plan_planner_agent, docs_specs_prompt_eval_workflow_prompt_engineer_agent [EXTRACTED 1.00]
- **Agents implementing the Language line protocol** — src__claude_agents_code_reviewer, src__claude_agents_database_reviewer, src__claude_agents_doc_updater, src__claude_agents_harness_optimizer, src__claude_agents_planner, src__claude_agents_prompt_engineer, src__claude_agents_refactor_cleaner, src__claude_agents_security_reviewer, src__claude_agents_tdd_specialist, src__claude_rules_common_agents_language_line_on_delegation [EXTRACTED 1.00]
- **Components using the standard catalog load step and failure policy** — src__claude_commands_add_language_rules, src__claude_commands_codex_setup, src__claude_commands_harness_learn, src__claude_skills_adapter_codex_review_skill, src__claude_agents_code_reviewer, src__claude_agents_harness_optimizer, src__claude_agents_prompt_engineer, src__claude_rules_common_component_boundaries_standard_load_step, src__claude_rules_common_component_boundaries_failure_policy [INFERRED 0.95]
- **Codex review bridge flow (detect, gate, validate, invoke, parse)** — src__claude_skills_adapter_codex_review_skill_auto_detect_entry_point, src__claude_skills_adapter_codex_review_skill_availability_gate, src__claude_skills_adapter_codex_review_skill_path_validation, src__claude_skills_adapter_codex_review_skill_invocation_pattern, src__claude_skills_adapter_codex_review_skill_parsing_the_decision, src__claude_skills_adapter_codex_review_skill_failure_handling [EXTRACTED 1.00]
- **search-adapter contract: discovery, adapters, and standard result schema** — src__claude_skills_adapter_deep_research_skill_adapter_discovery, src__claude_skills_adapter_exa_skill, src__claude_skills_adapter_firecrawl_skill, src__claude_skills_adapter_exa_skill_standard_schema, src__claude_skills_adapter_firecrawl_skill_response_format, src__claude_skills_adapter_deep_research_skill_result_merge_dedup [INFERRED 0.95]
- **Skills implementing the standard message-catalog load step and missing-message diagnostics** — src__claude_skills_adapter_deep_research_skill, src__claude_skills_adapter_exa_skill, src__claude_skills_adapter_firecrawl_skill, src__claude_skills_flow_checkpoint_skill, src__claude_skills_flow_docs_skill, src__claude_skills_flow_done_skill, src__claude_skills_flow_impl_skill [EXTRACTED 1.00]
- **flow-impl per-Story execution pipeline** — src__claude_skills_flow_impl_skill_gate_transition, src__claude_skills_flow_impl_skill_pre_work_briefing, src__claude_skills_flow_impl_skill_taskcreate_batch, src__claude_skills_flow_impl_skill_agent_by_story_type, src__claude_skills_flow_impl_skill_code_review_and_simplify, src__claude_skills_flow_impl_skill_criteria_verification, src__claude_skills_flow_impl_skill_execute_commit, src__claude_skills_flow_impl_skill_sync_checkboxes_from_tasks, src__claude_skills_flow_impl_skill_batch_loop_decision, src__claude_skills_flow_impl_skill_terminal_briefing [EXTRACTED 1.00]
- **Flow workflow pipeline: spec, plan, review, PR gated by dev-context phase:status** — src__claude_skills_flow_spec_skill, src__claude_skills_flow_plan_skill, src__claude_skills_flow_review_skill, src__claude_skills_flow_pr_skill, src__claude_skills_flow_topic_skill [INFERRED 0.85]
- **Skills implementing the standard catalog load step and answer-required check** — src__claude_skills_flow_init_skill, src__claude_skills_flow_plan_skill, src__claude_skills_flow_pr_skill, src__claude_skills_flow_review_skill, src__claude_skills_flow_setup_skill, src__claude_skills_flow_spec_skill, src__claude_skills_flow_topic_skill [EXTRACTED 1.00]
- **Review reflection flow: early warning, classify, approve rejections, record (W2), reflect (W3)** — src__claude_skills_flow_spec_references_review_reflection_early_warning, src__claude_skills_flow_spec_references_review_reflection_classify_fixes, src__claude_skills_flow_spec_references_review_reflection_reject_approval, src__claude_skills_flow_spec_references_review_reflection_w2_record, src__claude_skills_flow_spec_references_review_reflection_w3_reflect [EXTRACTED 1.00]
- **flow-worktree teardown safety flow (done gate, merge check, sync-back, dev-context reconciliation)** — src__claude_skills_flow_worktree_skill_teardown, src__claude_skills_flow_worktree_skill_completion_gate, src__claude_skills_flow_worktree_skill_branch_merge_check, src__claude_skills_flow_worktree_skill_main_dev_context_reconciliation, src__claude_skills_flow_worktree_skill_operating_rule [EXTRACTED 1.00]
- **Learned patterns whose content reappears in harness rules (security, testing, component-boundaries, development-workflow)** — src__claude_skills_learned_bash_set_u_empty_array_skill, src__claude_skills_learned_prototype_pollution_defense_cli_skill, src__claude_skills_learned_shell_heredoc_injection_skill, src__claude_skills_learned_skill_checklist_duplication_skill, src__claude_skills_learned_state_table_before_branch_skill, src__claude_skills_learned_test_guard_precedence_skill [INFERRED 0.85]
- **Skills sharing the standard message-catalog load step (lang.js resolve + ko/en catalogs + Failure Policy)** — src__claude_skills_flow_worktree_skill, src__claude_skills_meta_dev_context_skill, src__claude_skills_skill_registry_skill [EXTRACTED 1.00]
- **JS/TS Dependency Analysis Toolchain feeding refactor-cleaner** — src__claude_skills_stack_knip_skill, src__claude_skills_stack_dependency_cruiser_skill, src__claude_skills_stack_knip_skill_refactor_cleaner_delegation, src__claude_skills_stack_dependency_cruiser_skill_refactor_cleaner_delegation [EXTRACTED 1.00]
- **LangGraph Checkpoint-Based Persistence and Recovery** — src__claude_skills_stack_langchain_references_advanced_persistence_checkpointer_basics, src__claude_skills_stack_langchain_references_advanced_persistence_checkpoint_operations, src__claude_skills_stack_langchain_references_advanced_durable_execution_automatic_recovery, src__claude_skills_stack_langchain_references_advanced_durable_execution_executewithretry, src__claude_skills_stack_langchain_references_agents_graph_basics_compile_options, src__claude_skills_stack_langchain_references_agents_react_agent_with_memory [INFERRED 0.85]
- **Zero-Downtime Release Practices (deploy strategy + backward-compatible migrations)** — src__claude_skills_stack_deploy_skill_rolling_deployment, src__claude_skills_stack_deploy_skill_blue_green_deployment, src__claude_skills_stack_deploy_skill_canary_deployment, src__claude_skills_stack_deploy_skill_rollback_strategy, src__claude_skills_stack_db_migrations_skill_expand_contract_pattern, src__claude_skills_stack_db_migrations_skill_create_index_concurrently [INFERRED 0.75]
- **Chat model provider integrations sharing invoke/stream/bindTools interface** — src__claude_skills_stack_langchain_references_integrations_anthropic_chatanthropic, src__claude_skills_stack_langchain_references_integrations_openai_chatopenai, src__claude_skills_stack_langchain_references_integrations_azure_azurechatopenai, src__claude_skills_stack_langchain_references_integrations_bedrock_chatbedrock, src__claude_skills_stack_langchain_references_integrations_google_chatgooglegenerativeai [INFERRED 0.85]
- **v0 hooks to v1 middleware migration** — src__claude_skills_stack_langchain_references_getting_started_quickstart_createreactagent, src__claude_skills_stack_langchain_references_migration_langchain_v1_createagent, src__claude_skills_stack_langchain_references_migration_langchain_v1_pre_model_hook, src__claude_skills_stack_langchain_references_migration_langchain_v1_post_model_hook, src__claude_skills_stack_langchain_references_migration_langchain_v1_createmiddleware, src__claude_skills_stack_langchain_references_middleware_overview_middleware_types, src__claude_skills_stack_langchain_references_migration_langgraph_v1_createreactagent_deprecation [INFERRED 0.85]
- **Prompt eval strategies feeding pass_count and termination signals** — src__claude_skills_stack_prompt_skill_direct_strategy, src__claude_skills_stack_prompt_skill_rubric_strategy, src__claude_skills_stack_prompt_skill_judge_strategy, src__claude_skills_stack_prompt_skill_pass_count, src__claude_skills_stack_prompt_skill_stagnation_signal, src__claude_skills_stack_prompt_skill_termination_signals [EXTRACTED 1.00]
- **Opus 4.7 Literal-Interpretation Prompt Guidance** — src__claude_skills_stack_prompt_reference_authoring_patterns_literal_interpretation, src__claude_skills_stack_prompt_reference_authoring_patterns_hedge_removal, src__claude_skills_stack_prompt_reference_authoring_patterns_anti_laziness_scaffolding, src__claude_skills_stack_prompt_reference_authoring_patterns_template_m, src__claude_skills_stack_prompt_reference_diagnostic_patterns_vague_first_turn_on_opus_4_7 [INFERRED 0.85]
- **Sequential Verification Gate Pipeline** — src__claude_skills_wf_verification_skill_gate_build, src__claude_skills_wf_verification_skill_gate_type_check, src__claude_skills_wf_verification_skill_gate_lint, src__claude_skills_wf_verification_skill_gate_test, src__claude_skills_wf_verification_skill_gate_security [EXTRACTED 1.00]
- **Skills Implementing the Message Catalog Load Step** — src__claude_skills_wf_agent_debug_skill, src__claude_skills_wf_brainstorming_skill, src__claude_skills_wf_verification_skill, src__codex_skills_eval_harness_skill [INFERRED 0.95]
- **READY / READY WITH NOTE / NOT READY decision rule shared by reviews** — src__codex_skills_plan_review_skill_decision_rule, src__harness_contracts_plan_review_decision_rules, src__harness_contracts_spec_review_decision_rules [INFERRED 0.95]
- **Spec review convergence: decision record, Anchor check, re-raise form** — src__codex_skills_spec_review_skill_apply_decision_record, src__codex_skills_spec_review_references_rules_and_inputs_anchor_check, src__harness_contracts_spec_decisions_anchor_block, src__harness_contracts_spec_decisions_round, src__harness_contracts_spec_review_required_fixes_item_format, src__harness_contracts_spec_review_blocking_criteria [INFERRED 0.85]
- **Harness Producer-Consumer contract set** — src__harness_contracts_implementation_plan, src__harness_contracts_plan_review, src__harness_contracts_review_report, src__harness_contracts_spec_decisions, src__harness_contracts_spec_review, src__harness_contracts_spec [EXTRACTED 1.00]
- **Commit and PR message hygiene** — src__harness_rules_git_workflow_commit_message_format, src__harness_rules_git_workflow_workflow_exposure_policy, src__harness_i18n_ko_agents_code_reviewer_commit_exposure_warning, src__harness_templates_pr_body_no_workflow_tools_note, src__harness_rules_security_shell_injection_defense [INFERRED 0.85]
- **TypeScript test discipline (TDD, Vitest, 80% coverage)** — src__harness_rules_testing_tdd, src__harness_rules_testing_minimum_coverage_80, src__harness_rules_testing_vitest_basic_pattern, src__harness_rules_testing_mock_principles, src__harness_rules_typescript_testing_coverage_configuration, src__harness_rules_typescript_testing_test_isolation [INFERRED 0.85]
- **Validation of external input at boundaries** — src__harness_rules_coding_style_input_validation, src__harness_rules_coding_style_environment_variables, src__harness_rules_typescript_patterns_zod_schema_patterns, src__harness_rules_typescript_patterns_type_guards, src__harness_rules_security_pre_commit_checklist [INFERRED 0.85]

## Communities (114 total, 6 thin omitted)

### Community 0 - "프롬프트 작성 규칙·스킬 저작"
Cohesion: 0.05
Nodes (44): prompt-engineer agent, Prompt Authoring rule (Opus 4.7), meta-skill-creator skill, Anatomy of a Skill (SKILL.md + scripts/references/assets), Anthropic official skill-creator plugin, Eval Loop Concept (with-skill vs baseline, triggering accuracy), Progressive Disclosure (three-level loading), Skill Creation Process (6 steps) (+36 more)

### Community 1 - "lang.js 언어 결정 코어"
Cohesion: 0.07
Nodes (62): BLOCK_FILES, CANONICAL_VALUES, checkAssembly(), countLines(), expectedPosition(), FLAG_NAMES, inspectLine(), linesInRange() (+54 more)

### Community 2 - "i18n-check 정적 검사"
Cohesion: 0.08
Nodes (56): ALLOW_FIELDS, arrayElementLines(), catalogPath(), check(), checkCatalogPairs(), checkCommonUnused(), checkIdSets(), checkOwnRefs() (+48 more)

### Community 3 - "검색 어댑터·딥리서치"
Cohesion: 0.08
Nodes (33): EVAL: adapter-exa, EVAL: adapter-firecrawl, adapter-deep-research skill, Output Contract (report template, citation format, file-save policy), Result merge and URL deduplication, adapter-deep-research message catalog (en), adapter-deep-research message catalog (ko), adapter-exa skill (+25 more)

### Community 4 - "Git 워크플로우·테스트 규칙"
Cohesion: 0.09
Nodes (29): code-reviewer agent message catalog (ko), COMMIT_EXPOSURE_WARNING message (ko), git-workflow rule, Branch strategy (main, develop, feature/fix/chore), Commit message format <type>(<scope>): <description>, Commit timing: task completion (config.dev_impl.auto_commit), Feature implementation workflow, Forbidden categories (slash command, workflow narrative, internal state, procedural via) (+21 more)

### Community 5 - "개발 워크플로우 흐름"
Cohesion: 0.08
Nodes (21): Development Workflow rule, flow-docs skill, Identify docs/specs/ update candidates (mixed report+question block), Collect changed files (three git diff sources, deduplicated), flow-docs message catalog (en), flow-docs message catalog (ko), flow-done skill, Remove topic from dev-context.json (remove-topic) (+13 more)

### Community 6 - "deploy-harness 배포 스크립트"
Cohesion: 0.10
Nodes (27): Deploy Harness Manifest (spec), backup_existing (.harness-backups nested-path backup), deploy-manifest.js helper (list-src / read-files / write / strip-gitignore-block), .harness/.deploy-manifest.json (manifest_version=1), scripts/verify-deploy-parity.sh (S1-S5 scenarios), Harness Scripts ESM Compatibility (spec), Adopter custom CJS scripts break after upgrade, ESM script authoring convention (keep .js extension) (+19 more)

### Community 7 - "flow-spec 리뷰 반영"
Cohesion: 0.13
Nodes (23): Gate: spec:confirmed required before planning, Review Reflection procedure (NOT READY), Step 2 decide what to process (rows a, r, c, e, g, f), Rejection approval question (REJECT_FIX), Reset section (baseline reset after rework), Return values reflected / nothing / stopped, State command (key=value summary of spec-decisions.md and reports), W2 record Round block (table rows and Anchor blocks) (+15 more)

### Community 8 - "훅 스크립트·Codex 감지"
Cohesion: 0.10
Nodes (20): args, detectAndCacheCodex(), devContextScript, findCompanionPath(), force, isCacheValid(), setCodexUnavailable(), writeCodexCache() (+12 more)

### Community 9 - "dev-context·Codex 리뷰 어댑터"
Cohesion: 0.11
Nodes (17): adapter-codex-review skill, adapter-codex-review message catalog (en), CODEX_UNAVAILABLE message, MANUAL_FALLBACK message, STATE_NOT_SUPPORTED message, cmux session launch without focus steal (S4-S5, manual fallback), Main dev-context reconciliation (T6), flow-worktree Start (S1-S6: provision + session launch) (+9 more)

### Community 10 - "백엔드·코딩 스타일 패턴"
Cohesion: 0.11
Nodes (24): stack-backend skill (Backend Development Patterns), Custom Error Classes (AppError, NotFoundError, ConflictError, ValidationError), Fastify Plugin Pattern (authPlugin), Background Jobs & Queues (BullMQ), BaseRepository (MongoDB repository pattern), CacheableBaseRepository (Redis read-through cache), Fastify Error Handler (errorHandler), JWT with Fastify (jwtPlugin) (+16 more)

### Community 11 - "Python·코딩 표준 스킬"
Cohesion: 0.07
Nodes (22): stack-python Skill (Python Development Patterns), Python Anti-Patterns to Avoid, Context Managers for Resource Management, Custom Exception Hierarchy and Chaining, Data Classes and Named Tuples, Decorators (function, parameterized, class-based), Memory and Performance (__slots__, generators, join), Python Tooling (black, ruff, mypy, pytest, bandit) (+14 more)

### Community 12 - "lang.js 테스트 픽스처"
Cohesion: 0.13
Nodes (17): assembled(), checkArgs(), expectCheck(), GOOD_INNER, VALID, expectExplain(), KO_DEFAULT_NULL, legacy() (+9 more)

### Community 13 - "flow-init·lang.js 서브커맨드"
Cohesion: 0.13
Nodes (23): Per-file status labels (new / updated / unchanged / write aborted), /flow-init skill, Language questions for docs, commit, comments, Mode determination (new / update / one-time migration / boundary undetectable), Result report with applied language values, Start-of-run file snapshot (status, SHA-256 hash, content), Write stages A-E (check, recheck, change detection, backup, write), Language block grammar (fences, markers, key lines, validity) (+15 more)

### Community 14 - "컴포넌트 경계·메시지 카탈로그"
Cohesion: 0.13
Nodes (6): /add-language-rules command, /codex:setup command, Component Boundaries: 5-tier Skill System, detect-and-cache.js (codex detection), session-start.js hook, residual-allow.json

### Community 15 - "flow 커맨드 파이프라인"
Cohesion: 0.13
Nodes (21): /flow-verify, wf-verification skill, Reference Docs Workflow (/flow-docs spec), docs:generated state, docs/specs/ reference documents (git-tracked), /flow-docs, Spec-implementation reconciliation via git diff, Partial edit vs full rewrite heuristics (+13 more)

### Community 16 - "훅 테스트·경로 검증"
Cohesion: 0.15
Nodes (9): commitInitial(), git(), HOOK, ISOLATED_ENV, HOOK, __dirname, main(), parseArgs() (+1 more)

### Community 17 - "배포 패리티 검증"
Cohesion: 0.26
Nodes (22): compare_modes(), expect_absent(), expect_content(), expect_present(), expect_same_as_src(), fail(), main(), make_shim() (+14 more)

### Community 18 - "flow-impl Story 실행"
Cohesion: 0.13
Nodes (10): flow-impl skill, Batch failure conditions (batch_failed -> Step 11 terminal), Step 10.5: Batch Loop Decision (persisted state recovery), Pre-work briefing and approval (auto_start), Step 11: terminal briefing and batch state reset, flow-impl message catalog (en), Gate: impl:in-progress and all Stories/Tasks checked, wf-task-tracking skill (+2 more)

### Community 19 - "flow-init 쓰기 단계"
Cohesion: 0.17
Nodes (15): flow-init skill, AGENTS.md mode (new / update / boundary undetectable), Answer-required check (grep catalog IDs before asking), Boundary-undetectable question (BACKUP or ABORT), CLAUDE.md mode table (new / boundary undetectable / update / one-time migration), AGENTS.md harness-guide embedded block (harness-guide begin/end markers), Applied-language report (lang.js explain, mismatch warning), Pre-write lang.js check (expected begin/end lines and values) (+7 more)

### Community 20 - "LangChain v1 마이그레이션"
Cohesion: 0.15
Nodes (23): Minimum requirements: Node.js 20+, TypeScript 5.0+, LangChain v1 Migration Guide, createAgent() (LangChain v1), createMiddleware() (stateSchema, wrapModelCall, wrapToolCall), Custom state via middleware stateSchema (Zod only), Dropped Node 18 support (Node.js 20+), Dynamic model selection via wrapModelCall, dynamicSystemPromptMiddleware (dynamic prompts) (+15 more)

### Community 21 - "Codex plan-review"
Cohesion: 0.13
Nodes (14): Plan review checklist template (8 checks), Codex plan-review skill, Plan review decision (READY / READY WITH NOTE / NOT READY), plan:confirmed / plan:ready state transition + planReview field, plan-review message catalog (en): REVIEW_TARGET_CONFIRM, plan-review message catalog (ko): REVIEW_TARGET_CONFIRM, Answer-required check (spec-review), Plan key constraints (independent, verifiable, ordered, in-scope Stories) (+6 more)

### Community 22 - "dev-context 전역 설정"
Cohesion: 0.14
Nodes (21): config.codex.* (Codex CLI detection cache, system-owned), config.dev_impl.* (auto_start, auto_commit, batch mode state), config.docs.sourceFilter (/flow-docs diff path filter), config.git.* (pushRemote, pullRemote, baseBranch, branchPattern), config.review.adversarial_enabled (adversarial-review opt-in), dev-context.json global config section, /flow-setup git (auto-detect and save config.git.*), Fork / non-fork remote classification via upstream remote (+13 more)

### Community 23 - "flow-pr·Git 설정"
Cohesion: 0.18
Nodes (15): flow-pr skill, PR body draft from pr-body.md template placeholders, Gate: clean working tree and branch pattern check, Entry mode table (docs:generated first-run / pr:created re-entry / stop), Push branch (first-run only), PR title draft from plan Commit fields (Conventional Commits), flow-pr message catalog (en), flow-pr message catalog (ko) (+7 more)

### Community 24 - "LangChain 모델 통합"
Cohesion: 0.17
Nodes (21): Provider integration packages (@langchain/anthropic, openai, google-genai, aws), ChatAnthropic, Azure OpenAI Integration, AzureChatOpenAI, Azure Managed Identity (DefaultAzureCredential / azureADTokenProvider), ChatBedrock, ChatGoogleGenerativeAI, OpenAI Integration (GPT) (+13 more)

### Community 25 - "프로젝트 개요·graphify"
Cohesion: 0.15
Nodes (18): CLAUDE.md (project instructions), scripts/deploy-harness.sh (deploy / self-sync script), .harness/harness-guide.md (harness guide), Claude Code development harness (project template), config.graphify.targets (graphify analysis directories), graphify Stage 1 integration spec, graphify-out/ gitignore policy (only GRAPH_REPORT.md and cost.json tracked), graphify (PyPI graphifyy knowledge-graph tool) (+10 more)

### Community 26 - "어댑터 계약·skill-registry"
Cohesion: 0.13
Nodes (19): adapter-* Adapter tier (availability gate + fallback), stack-* Stack tier (capabilities discovery), Harness skill conventions (path, frontmatter, English), skill-registry skill (spec), capabilities taxonomy (6 group tags), search-adapter adapter pattern contract, adapter-exa skill (spec), adapter-exa skill (Exa REST via curl) (+11 more)

### Community 27 - "Story 커밋·자동 리뷰"
Cohesion: 0.12
Nodes (18): dev-context.js remove-topic, advisor() built-in tool with availability fallback, Batch mode (--all / config.dev_impl.batch_mode), code-reviewer agent, Story commit contract (plan Commit field, no amend, no git add -A), .harness/commit-scopes.md, /flow-impl, .harness/rules/git-workflow.md (message content policy) (+10 more)

### Community 28 - "토픽 라이프사이클 스펙"
Cohesion: 0.16
Nodes (19): docs/README.md (docs directory guide), docs/_local/ (git-ignored per-topic artifacts: backlog/active/done), docs/notes/ (ephemeral implementation notes), docs/research/ (ephemeral external reference analysis), docs/specs/ (permanent design contracts and behavior specs), adapter-codex-review skill spec, Codex session detection spec, deploy cp fallback path when rsync is absent (+11 more)

### Community 29 - "훅 인프라·경로 검증"
Cohesion: 0.13
Nodes (17): resolveSafePath(repoRoot, rawPath), validate-path.js (path validation and normalization), session-start.js SessionStart hook, console-log-audit.js Stop hook, Entry-point detection via realpath comparison of argv[1], prettier-format.js hook, config.<namespace>.<key> dot-path read/set-field (depth 2 fixed), Reserved-segment rejection and Object.hasOwn guard (+9 more)

### Community 30 - "Task 추적·진행 가시성"
Cohesion: 0.12
Nodes (17): codex-companion.mjs (plugin companion), /codex:setup harness wrapper, detect-and-cache.js (shared detection script), One-hour TTL cache, ID space separation from wf-task-tracking, P-label to integer Task ID mapping, Planner milestones P1-P5 surfaced via Task tool, Claude Code Task tool (TaskCreate / TaskUpdate) (+9 more)

### Community 31 - "Eval 주도 프롬프트 사이클"
Cohesion: 0.12
Nodes (17): eval-harness (spec), .claude/evals/baseline.json baseline snapshot, [CAPABILITY] / [REGRESSION] tags and thresholds, Codex CLI runtime, .claude/evals/<skill>.md eval case file, eval-harness Codex skill (Eval-Driven Development), pass@3 / pass^3 metrics, Eval trust model (no secrets in shell, env -i isolation) (+9 more)

### Community 32 - "리뷰 에이전트·보안 규칙"
Cohesion: 0.16
Nodes (5): code-reviewer agent, security-reviewer agent, security rule, Security pre-commit checklist, Security response protocol

### Community 33 - "LangGraph 고급 패턴"
Cohesion: 0.12
Nodes (17): Claude API Error Handling (RateLimitError, APIConnectionError, APIError), Node Retry Policies, Graph Advanced Patterns Reference, Command API (state update + routing), Conditional Branching, Input/Output Schemas and Private State, Graph Loops, Parallel Execution (Fan-out/Fan-in) (+9 more)

### Community 34 - "worktree 프로비저닝"
Cohesion: 0.16
Nodes (10): wf-worktree-context Skill, provision.sh (idempotent provisioning script), teardown.sh (sync-back + worktree remove), eval-harness Codex Skill (Eval-Driven Development), [CAPABILITY] Eval (pass@3 >= 0.9), Eval Log Record Format (.claude/evals/<skill>.log), pass^3 Metric, [REGRESSION] Eval (pass^3 = YES) (+2 more)

### Community 35 - "planner·Story 타입"
Cohesion: 0.18
Nodes (16): Plan **Commit** field, Document format single-source spec, .harness/contracts/ (Claude-Codex exchange format contracts), Fixed English section headings and check item names, Mandatory contract read before generate/check, Planner Progress Tracking spec, planner agent, Story Type Classification spec (+8 more)

### Community 36 - "CLAUDE.md·AGENTS.md 구조"
Cohesion: 0.19
Nodes (15): CLAUDE.md structure (@import + harness-rules markers), /flow-init (CLAUDE.md / AGENTS.md project section init/update), .harness/harness-guide.md (single source reference doc), harness-language marker block (docs/commit/comments language), .harness/scripts/lang.js (language resolution), Baseline channel (auto-load via rules/common), architect Language: line handling, build-error-resolver Language: line handling (+7 more)

### Community 37 - "Postgres·DB 리뷰"
Cohesion: 0.15
Nodes (15): database-reviewer agent, stack-postgres skill, Anti-pattern detection queries (unindexed FKs, slow queries, bloat), Composite index order (equality first, then range), Postgres configuration template (limits, timeouts, pg_stat_statements, revoke public), Covering and partial indexes, Cursor pagination, Data type quick reference (bigint, text, timestamptz, numeric, boolean) (+7 more)

### Community 38 - "LangChain 퀵스타트·메모리"
Cohesion: 0.22
Nodes (17): Deep Agents Quickstart, LangChain Quickstart, Short-Term Memory (Thread-based), MemorySaver checkpointer, PostgresSaver (production checkpointer), SqliteSaver checkpointer, Thread history / delete (checkpointer.list, checkpointer.delete), thread_id (configurable) (+9 more)

### Community 39 - "5-tier 스킬 체계"
Cohesion: 0.15
Nodes (14): Command-Skill Boundary - 5-tier Skill System (spec), .claude/rules/common/component-boundaries.md (canonical rule), flow-* Orchestration tier (user-invocable: true), meta-dev-context skill, meta-* Meta tier (direct load), Violation criteria: flow-* defining unit logic directly, meta-skill-creator skill (spec), Anthropic official skill-creator plugin (+6 more)

### Community 40 - "flow-plan 자동 리뷰 루프"
Cohesion: 0.17
Nodes (12): adapter-codex-review message catalog (ko), MANUAL_FALLBACK (interactive Codex review commands), STATE_NOT_SUPPORTED (spec:reviewing / plan:reviewing required), flow-plan skill, flow-plan answer-required check, Plan auto-review loop (config.plan.auto_review, max 3 attempts), Manual fallback when Codex is unavailable, Plan-review re-entry state table (+4 more)

### Community 41 - "장기 메모리·Deep Agent 저장소"
Cohesion: 0.15
Nodes (15): createDeepAgent(), deepagents npm package, Deep Agent interruptOn (bash / write_file approval), Deep Agent custom systemPrompt, LangChain Installation, langchain + @langchain/core + @langchain/langgraph, Provider API key environment variables, @langchain/langgraph-checkpoint-postgres package (+7 more)

### Community 42 - "검증·에이전트 디버그"
Cohesion: 0.16
Nodes (14): wf-agent-debug Skill (Agent Introspection Debugging), Phase 1: Failure Capture, Phase 4: Introspection Report, Self-Debug Output Standard, Phase 2: Root-Cause Diagnosis (pattern table), wf-agent-debug Message Catalog (en), FAILURE_CAPTURE message, RECOVERY_ACTION message (+6 more)

### Community 43 - "커밋 스코프·계약 문서"
Cohesion: 0.18
Nodes (12): commit-scopes.md, Scope parser regex on first table column, Commit scope table (agent, skill, command, rule, hook, script, contract, template, docs, harness), Contract: Review Report, Resolution algorithm (SAVED_SHA, fixed vs deferred), Reviewers table (code-reviewer, security-reviewer, adversarial-review), Adversarial review skip reasons, code-reviewer agent message catalog (en) (+4 more)

### Community 44 - "구현 계획 계약"
Cohesion: 0.17
Nodes (8): planner agent, Planner agent delegation with Language line, Prompt Story Eval Case validation, implementation-plan contract, Acceptance: N/M eval line, Prompt Task Eval Schema (direct / rubric / judge), Story block format (Type, Goal, Tasks, Completion Criteria, Commit), Development workflow /flow-spec -> /flow-done

### Community 45 - "하네스 가이드"
Cohesion: 0.15
Nodes (12): Expected dev-context.json shape, Harness guide (harness-guide.md), Harness agents and models, config.spec.auto_review / config.plan.auto_review keys, Automation hooks (SessionStart, PostToolUse, PreToolUse, Stop), Claude Code vs Codex CLI differences, Codex skills (spec-review, plan-review), 5-tier skill structure (flow-/wf-/adapter-/stack-/meta-) (+4 more)

### Community 46 - "i18n-check 테스트"
Cohesion: 0.18
Nodes (13): catalog(), collectBodies(), componentOf(), countKinds(), expectOnly(), formatCase(), kinds(), pair() (+5 more)

### Community 47 - "에이전트 조율 규칙"
Cohesion: 0.18
Nodes (8): refactor-cleaner agent, tdd-specialist agent, Agent Coordination Rules, Hand analysis findings to planner after Language line, Agent invocation by Story Type (tdd/prompt/refactor/config/infra), Language line for delegations (conversation/docs/commit resolves), Delegation to refactor-cleaner with Language Line, Delegation to refactor-cleaner with Language Line

### Community 48 - "의존성 분석 스킬"
Cohesion: 0.16
Nodes (11): adapter-dependency-analysis skill, stack-dependency-cruiser Skill (Architecture & Dependency Analysis), Architecture Layer Rules (.dependency-cruiser.cjs forbidden rules), Circular Dependency Detection (no-circular), pnpm deps:* Commands (check, graph, report, focus), Orphan Module Detection, Pipeline Stages (PR vs main), stack-knip Skill (Dead Code Analysis) (+3 more)

### Community 49 - "스펙 결정 기록 계약"
Cohesion: 0.26
Nodes (12): Anchor check command (node -e, present/absent), Re-raise item form (reopens R<n>-<k>), Contract: Spec Decisions Record, Early warning line (none | count | lines -> rework | continue | stop), Line counting method, Decision record parsing rules (line scan, fences, structure tokens), Report counting (header Decision, Required Fixes count), Reset section (new lines baseline after rework) (+4 more)

### Community 50 - "DB 마이그레이션"
Cohesion: 0.19
Nodes (9): stack-db-migrations skill, Migration Anti-Patterns, Django Migrations (RunPython, SeparateDatabaseAndState), Drizzle Kit Migration Workflow, golang-migrate Workflow, Kysely Migration Workflow (kysely-ctl, Migrator), Migration Safety Checklist, Prisma Migrate Workflow (+1 more)

### Community 51 - "LLM 프로바이더 통합"
Cohesion: 0.15
Nodes (14): createReactAgent() prebuilt, Anthropic Integration (Claude), Claude model table (sonnet-4 / opus-4 / haiku-4-5), Provider error handling (429 rate limit / 401 invalid key), Extended Thinking (thinking.budgetTokens), AWS Bedrock Integration, AWS profile credentials (fromIni), Bedrock model IDs (Claude 3, Titan, Llama 3) (+6 more)

### Community 52 - "add-language-rules 카탈로그"
Cohesion: 0.20
Nodes (14): add-language-rules command message catalog (en), EXISTING_RULES question: skip or overwrite (en), INVALID_LANGUAGE message (en), LANGUAGE question: which language/framework (rust, go, python, custom) (en), RELATED_SKILL message (en), RELOAD_HINT message: re-run /flow-init (en), add-language-rules command message catalog (ko), EXISTING_RULES question: skip or overwrite (ko) (+6 more)

### Community 53 - "배포 패턴"
Cohesion: 0.22
Nodes (7): ANTHROPIC_API_KEY Environment Variable, stack-deploy Skill (Deployment Patterns), GitHub Actions CI/CD Pipeline (test, build, deploy), Health Check Endpoint, Kubernetes Probes (liveness, readiness, startup), Multi-Stage Dockerfile (Node.js, Go, Python/Django), Rollback Strategy and Checklist

### Community 54 - "Fastify 공통 패턴"
Cohesion: 0.22
Nodes (12): Page Object Model (ItemsPage), Fastify Common Patterns Reference, Content Type Parsers and Multipart Upload, Custom Error Classes (@fastify/error), Express Middleware Compatibility (@fastify/middie), JWT Auth Hook (authPlugin, authenticate), MongoDB Plugin, Repository Pattern (UserRepository) (+4 more)

### Community 55 - "워크플로우 대 에이전트"
Cohesion: 0.22
Nodes (9): Annotation.Root state with reducer, StateGraph (LangGraph), Typed interrupts (interrupts config), interrupt() function, Workflows vs Agents, addConditionalEdges, Best practices: start with workflow, limit agent scope, recursion limits, checkpoints, Control flow shapes: sequential / branching / loop / fan-out-fan-in (+1 more)

### Community 56 - "lang.js 통합 테스트"
Cohesion: 0.19
Nodes (8): block(), doc(), expectRun(), FENCE3, FENCE4, LANG_JS, run(), runWithNodeArgs()

### Community 57 - "Codex 리뷰 상태 전이"
Cohesion: 0.21
Nodes (11): adapter-codex-review skill, Auto-detect entry point from phase:status, Decision parsing via before/after file list diff, meta-codex-bridge skill, config.spec.auto_review / config.plan.auto_review, Preserved format tokens (Decision values, field keys, Acceptance line), Fixed document / commit phrases kept as English templates, dev-context.js CLI (+3 more)

### Community 58 - "딥리서치 어댑터 탐색"
Cohesion: 0.21
Nodes (12): Codex availability gate, skill-registry (capability-based skill discovery), adapter-deep-research skill spec, adapter-deep-research skill, Adapter discovery via [search-adapter] tag, adapter-exa skill, adapter-firecrawl skill, Deep-read with representative adapter priority (+4 more)

### Community 59 - "프롬프트 규칙 강화 채널"
Cohesion: 0.23
Nodes (10): Delegation Pattern: Load <path> and follow its process, Opus 4.7 literal interpretation behavior changes, Seven prompt authoring rules, .harness/contracts/implementation-plan.md contract, prompt-engineer agent, refactor-cleaner agent, Story type -> agent routing (tdd/prompt/refactor/config/infra), tdd-specialist agent (+2 more)

### Community 60 - "Codex 스킬·Eval 스키마"
Cohesion: 0.21
Nodes (12): reference/authoring-patterns.md (PROPOSE lazy-load), reference/diagnostic-patterns.md (REFINE lazy-load, 34 patterns), Eval Case schema + Acceptance N/M, Eval strategies (direct / rubric / judge), stack-prompt skill (direct-load only), plan-review validation rules for prompt type, adapter-codex-review skill, plan:confirmed is owned by Codex plan-review (+4 more)

### Community 62 - "체크포인트·컴팩션"
Cohesion: 0.23
Nodes (10): /flow-checkpoint skill, .claude/checkpoints.log (gitignored local checkpoint log), checkpoint create (validate name, quality check, log, optional commit/stash), checkpoint list / clear (keep last 5), checkpoint verify (git diff against recorded SHA), flow-checkpoint message catalog (en), flow-checkpoint message catalog (ko), wf-compact skill (+2 more)

### Community 63 - "Codex spec-review"
Cohesion: 0.23
Nodes (8): spec-review rules and inputs reference, specReview update responsibility (Codex owns field, Claude owns state), Codex spec-review skill, Same-finding rule for rejected rows, spec-review message catalog (en): SPEC_REVIEW_TARGET, spec-review message catalog (ko): SPEC_REVIEW_TARGET, Spec review state transition responsibility (specReview only), AskUserQuestion question handling rule

### Community 64 - "Docker 패턴"
Cohesion: 0.18
Nodes (9): Docker Best Practices, stack-docker Skill (Docker Patterns), Docker Compose Local Development Stack (app, db, redis, mailpit), Container Security (non-root, cap_drop, read_only), Docker Compose Debugging Commands, Development vs Production Multi-Stage Dockerfile, .dockerignore, Compose Override Files (override.yml, prod.yml) (+1 more)

### Community 65 - "Deep Agent 커스터마이징"
Cohesion: 0.23
Nodes (11): Checkpointer Basics (MemorySaver), Store Long-term Memory (InMemoryStore, PostgresStore), Compile Options (checkpointer, interruptBefore/After), React Agent with Memory and Store, Deep Agent Customization Reference, Interrupt Configuration (interruptOn), Deep Agent Middleware (beforeToolCall), StateBackend (ephemeral in-state filesystem) (+3 more)

### Community 66 - "harness-audit 스크립트"
Cohesion: 0.30
Nodes (11): CATEGORIES, countFiles(), exists(), getChecks(), main(), normalizeScope(), parseArgs(), printText() (+3 more)

### Community 67 - "dev-context.js CLI 코드"
Cohesion: 0.18
Nodes (7): args, coerceConfigValue(), die(), __dirname, FORBIDDEN_CONFIG_SEGMENTS, PROTECTED_FIELDS, VALID_TRANSITIONS

### Community 68 - "커밋 메시지 노출 금지 정책"
Cohesion: 0.18
Nodes (8): Commit/PR Message Content Policy, code-reviewer agent, Four forbidden message categories (a-d), .harness/rules/git-workflow.md (policy single source of truth), Grandfathering of pre-policy Commit fields, [WARNING] Workflow exposure in Commit field output format, Story Type tdd, tdd-specialist agent

### Community 69 - "statusline·크로스 플랫폼"
Cohesion: 0.24
Nodes (10): Cross-platform support spec, .gitattributes *.sh eol=lf policy, macOS merge gate (verification output required in PR body), Platform support matrix (macOS / Windows Git Bash / Linux / WSL), Worktree feature unsupported on Windows, statusline spec, Context usage bar, jq-missing fallback (Python or grep/sed) (+2 more)

### Community 70 - "검증 게이트·빌드 오류"
Cohesion: 0.20
Nodes (9): build-error-resolver agent, Error classification (type / runtime / dependency / lint), Fix principles (incremental, minimal, no any), Coverage Target 80% (100% core logic), Gate 1: Build (pnpm build), Gate 3: Lint, Gate 5: Security Scan (pnpm audit), Gate 4: Tests and Coverage (80%+) (+1 more)

### Community 71 - "Claude API 패턴"
Cohesion: 0.24
Nodes (8): stack-claude-api Skill (Claude API Patterns), Batches API, Extended Thinking (budget_tokens), Messages API (Python and TypeScript SDK), Prompt Caching (cache_control ephemeral), Claude Vision (image input), Complete StateGraph Agent Example, StateGraph Custom Workflow Quick Reference

### Community 72 - "LangChain 레퍼런스 색인"
Cohesion: 0.20
Nodes (11): Claude Streaming Responses, LangChain/LangGraph Reference Index, Topic-Based Document Routing, React Agent Reference, React Agent Streaming, Deep Agents Overview Reference, Deep Agent Built-in Tools (read_file, write_file, edit_file, ls, bash), stack-langchain Skill (LangChain/LangGraph TypeScript) (+3 more)

### Community 73 - "Fastify 퀵 레퍼런스"
Cohesion: 0.18
Nodes (11): Fastify Quick Reference, Fastify Error Codes, Hooks Lifecycle and Hook Signatures, FastifyReply Object, FastifyRequest Object, Route Options, JSON Schema Validation, Server Instance Methods (+3 more)

### Community 74 - "프론트엔드 패턴"
Cohesion: 0.22
Nodes (11): stack-frontend Skill (Frontend Development Patterns), Accessibility (keyboard navigation, focus management), Code Splitting & Lazy Loading, Composition Over Inheritance (Card), Compound Components (Tabs), Context + Reducer State Management (MarketProvider), Custom Hooks (useToggle, useQuery, useDebounce), Framer Motion Animations (+3 more)

### Community 75 - "스펙 문서 계약"
Cohesion: 0.24
Nodes (6): Spec review checklist template (8 checks), Review-required sections, Structure rules (duplicate / mixed-form sections), Contract: Spec Document Format, Spec required sections and optional section 3 by topic type, Spec contract version policy (no frontmatter, state changes in PR body)

### Community 76 - "prompt-engineer 카탈로그"
Cohesion: 0.38
Nodes (11): prompt-engineer agent message catalog (en), Maximum 5 iterations limit, pass_count metric, PE_MAX_ITER message (en), PE_STAGNATION message (en), PE_SUCCESS message (en), PROPOSE→EVAL→REFINE cycle, prompt-engineer agent message catalog (ko) (+3 more)

### Community 77 - "flow-spec·브레인스토밍"
Cohesion: 0.22
Nodes (8): wf-* Unit tier, Step 9.5 Task tool entries -> markdown checkbox sync, Spec Workflow (/flow-spec spec), /flow-spec, .harness/contracts/spec.md, Split recommendation by PR mergeable unit, wf-brainstorming skill (format-agnostic, no file writes), AskUserQuestion rule ((Recommended) first option)

### Community 78 - "배포 스크립트 테스트"
Cohesion: 0.38
Nodes (9): explain_called(), fail(), has_notice(), make_no_block_dir(), make_node_bin(), pass(), rc_of(), run_deploy() (+1 more)

### Community 79 - "아키텍트·모델 선택"
Cohesion: 0.27
Nodes (7): architect agent, ADR format, Architecture Patterns (layered, hexagonal, event-driven), Architecture Review Process, Design Principles (SRP, DI, explicit interfaces, progressive complexity), Design Review Checklist, Performance Optimization rule

### Community 80 - "LangGraph 영속성·내구 실행"
Cohesion: 0.27
Nodes (9): Durable Execution Reference, executeWithRetry Production Pattern, Long-Running Workflows, Timeout Handling, Persistence Reference, Checkpoint Operations (getState, history, updateState, resume), Error Recovery via Checkpoint, Store Namespace Patterns (+1 more)

### Community 81 - "Human-in-the-Loop"
Cohesion: 0.29
Nodes (10): humanInTheLoopMiddleware, Human-in-the-Loop Pattern, Command({ resume }) to continue after interrupt, Decision types: approve / edit / reject, interruptBefore: [tools], Multiple tool-call decisions (actionRequests), Per-tool interruptOn configuration, Streaming with interrupts (__interrupt__ in updates) (+2 more)

### Community 82 - "Next.js·Turbopack"
Cohesion: 0.24
Nodes (9): stack-nextjs Skill, Next.js best practices (recent 16.x, App Router, server components), Experimental Bundle Analyzer (Next.js 16.1+), capabilities: [language-patterns, typescript, nextjs], next dev / next build / next start, ECC origin skill nextjs-turbopack, Turbopack file-system caching (.next), Webpack legacy dev mode (--webpack) (+1 more)

### Community 83 - "harness:learn 카탈로그"
Cohesion: 0.29
Nodes (10): harness:learn command message catalog (en), LEARN_TITLE message (en), NEW_SKILLS_TITLE message (en), SAVE_LOCATION message: .claude/skills/learned/ (en), SKILL_LINE message (en), harness:learn command message catalog (ko), LEARN_TITLE message (ko), NEW_SKILLS_TITLE message (ko) (+2 more)

### Community 84 - "deploy-manifest 헬퍼"
Cohesion: 0.33
Nodes (8): cmdListSrc(), cmdReadFiles(), cmdStripGitignoreBlock(), cmdWrite(), die(), { opts, positional }, SUBCOMMANDS, warn()

### Community 85 - "dev-context 테스트"
Cohesion: 0.25
Nodes (4): __dirname, execFileAsync, runExpectFail(), SCRIPT

### Community 86 - "prettier-format 훅"
Cohesion: 0.33
Nodes (6): buildPrettierInvocation(), hasPrettierConfig(), isSupportedFile(), main(), resolveCwd(), SUPPORTED_EXTENSIONS

### Community 87 - "flow-review 최종 리뷰"
Cohesion: 0.39
Nodes (7): flow-review skill, Issue severity classification (CRITICAL/HIGH/MEDIUM/LOW), code-reviewer + security-reviewer run in parallel, Resolution computation (fixed vs deferred from SAVED_SHA..HEAD), review-report file (review-report-<YYMMDDHHmmss>.md), flow-review message catalog (en), flow-review message catalog (ko)

### Community 88 - "E2E 테스트 패턴"
Cohesion: 0.28
Nodes (7): stack-e2e-testing Skill (Playwright E2E Patterns), Artifact Management (screenshots, traces, video), E2E CI/CD Integration (GitHub Actions), Playwright Configuration (playwright.config.ts), E2E Test File Organization, E2E Test Report Template, Wallet / Web3 Testing (mock window.ethereum)

### Community 89 - "메시지 카탈로그·i18n 검사"
Cohesion: 0.29
Nodes (8): codex exec -s workspace-write invocation, Legacy Korean heading aliases in Codex spec-review, Spec structure judgment rules (duplicate required section fails check 6), i18n-check.js (static catalog / reference / residual checker), ko/en message catalogs, Reference tokens ({{msg:ID}}, {{ask:...}}), .harness/i18n/residual-allow.json (residual Korean allowlist), Codex spec-review skill

### Community 90 - "deploy-manifest 테스트"
Cohesion: 0.32
Nodes (5): __dirname, run(), runExpectFail(), runRaw(), SCRIPT

### Community 91 - "undeploy 스크립트"
Cohesion: 0.50
Nodes (7): backup_file(), die(), info(), make_absolute_path(), resolve_script_dir(), undeploy-harness.sh script, usage()

### Community 92 - "TDD·하네스 감사"
Cohesion: 0.29
Nodes (4): /harness:audit command, wf-tdd skill, Edge Case Checklist, RED-GREEN-REFACTOR Cycle

### Community 93 - "LangChain 도구 정의"
Cohesion: 0.39
Nodes (8): save_preference / get_preference store tools, Tool Definition, Tool best practices: clear descriptions, .describe(), error messages, idempotent, DynamicStructuredTool, tool() with Zod schema, Tool config access (configurable, store), Tool streaming progress (config.writer), Structured output best practices (.describe(), constraints, defaults)

### Community 94 - "LangChain 미들웨어"
Cohesion: 0.36
Nodes (7): Middleware Overview, Built-in middleware: rateLimit / cache / validation, Custom middleware: content filter / metrics / retry / logging, Guardrails middleware pattern (input/output harmful-content checks), Middleware chain execution order, Middleware types: beforeModel / afterModel / beforeToolCall / afterToolCall, Tool permission middleware (beforeToolCall block)

### Community 95 - "suggest-compact 훅"
Cohesion: 0.43
Nodes (5): getCounterFile(), getSessionId(), main(), readCount(), THRESHOLD

### Community 96 - "지속 학습·패턴 추출"
Cohesion: 0.43
Nodes (4): /harness:learn command, wf-continuous-learning skill, Pattern Extraction Process (session log scan), Learned Skill Output Format (skills/learned/)

### Community 97 - "flow-impl 카탈로그"
Cohesion: 0.33
Nodes (7): flow-impl message catalog (ko), BATCH_RESUME question (resume or reset unfinished batch), Batch stop reasons (BATCH_REASON_*), Story commit confirmation (COMMIT_CONFIRM_*, y/n/skip), flow-impl GATE_FAILED (requires plan:confirmed or impl:in-progress), Pre-work Story briefing messages (BRIEFING_*), Unchecked Task gate question (report missing vs not done)

### Community 98 - "React Agent·수퍼바이저"
Cohesion: 0.33
Nodes (6): Claude Agent SDK (multi-step tool loop), Claude Tool Use, createReactAgent Prebuilt Agent, Supervisor Pattern (createSupervisor), Deep Agent Subagents, React Agent Quick Reference (createReactAgent)

### Community 99 - "Fastify 스킬"
Cohesion: 0.29
Nodes (7): Basic Plugin Structure (fp, skip encapsulation), Graceful Shutdown Pattern, stack-fastify Skill (Fastify Backend Implementation Guide), Context7 MCP Documentation Lookup, Fastify Graceful Shutdown, Fastify Plugin Pattern (fastify-plugin), Fastify Testing with inject()

### Community 100 - "컨텍스트 엔지니어링"
Cohesion: 0.33
Nodes (7): Context Engineering Reference, RAG Context (chunk size, reranking), Selective Loading (embedding similarity), Sliding Window, Summarization / trimMessages, Tool Output Management (truncate, summarize), Deep Agent Custom Tools

### Community 101 - "서브그래프 패턴"
Cohesion: 0.29
Nodes (7): Subgraphs Pattern, Nested subgraphs, Shared state keys between parent and subgraph, Subgraph state mapping (parent <-> subgraph), Streaming from subgraphs (subgraphs: true), Subgraph with its own checkpointer, Stream from subgraphs (subgraphs: true)

### Community 102 - "statusline 테스트"
Cohesion: 0.57
Nodes (6): add_python_broken(), add_python_ok(), add_wrapper(), new_bin(), run_case(), status-line.test.sh script

### Community 103 - "산출물 아카이브"
Cohesion: 0.33
Nodes (4): Archive to docs/_local/done without deletion, implementation-plan.md, .harness/contracts/review-report.md, Review reflection procedure (references/review-reflection.md)

### Community 104 - "StateGraph 기초"
Cohesion: 0.33
Nodes (5): State Optimization (selective state, pruning), Graph Basics (StateGraph) Reference, Graph Nodes, Recursion Limit, State Definition (Annotation, Zod, MessagesAnnotation)

### Community 105 - "codex:setup 카탈로그"
Cohesion: 0.47
Nodes (6): codex:setup command message catalog (en), CACHE_UPDATED message: codex status in dev-context.json (en), COMPANION_NOT_FOUND message (en), codex:setup command message catalog (ko), CACHE_UPDATED message: codex status in dev-context.json (ko), COMPANION_NOT_FOUND message (ko)

### Community 106 - "소규모: Global Error Handler"
Cohesion: 0.67
Nodes (3): Global Error Handler, Fastify setErrorHandler, Error Boundary Pattern

### Community 107 - "소규모: Route with Validation (TypeBox"
Cohesion: 0.67
Nodes (3): TypeBox Type Provider Pattern, Route with Validation (TypeBox Type Provider), Controlled Form with Validation

### Community 108 - "소규모: eval-harness Codex skill messa"
Cohesion: 0.67
Nodes (3): eval-harness Codex skill message catalog (ko), Eval baseline.json (lastPass, gitSHA), Eval case file .claude/evals/<skill>.md

## Ambiguous Edges - Review These
- `graphify Stage 1 integration spec` → `Removal of the 5-rule graphify section from CLAUDE.md / AGENTS.md`  [AMBIGUOUS]
  docs/specs/graphify-integration.md · relation: conceptually_related_to
- `Development Workflow rule` → `Command-by-Command Invocation Map`  [AMBIGUOUS]
  src/.claude/skills/meta-dev-context/SKILL.md · relation: conceptually_related_to
- `Single source of truth for codex detection` → `Non-Goals (no internal loop, no auto-edit, only spec-review/plan-review)`  [AMBIGUOUS]
  src/.claude/skills/adapter-codex-review/SKILL.md · relation: conceptually_related_to
- `Background Jobs & Queues (BullMQ)` → `Structured Logging (Logger)`  [AMBIGUOUS]
  src/.claude/skills/stack-backend/SKILL.md · relation: conceptually_related_to
- `eval-harness Codex skill message catalog (ko)` → `plan-review message catalog (en): REVIEW_TARGET_CONFIRM`  [AMBIGUOUS]
  src/.codex/skills/eval-harness/templates/messages.ko.md · relation: semantically_similar_to
- `Component frontmatter version policy` → `Spec contract version policy (no frontmatter, state changes in PR body)`  [AMBIGUOUS]
  src/.harness/contracts/spec.md · relation: conceptually_related_to

## Knowledge Gaps
- **211 isolated node(s):** `docs/notes/ (ephemeral implementation notes)`, `Commit/PR Message Content Policy`, `Grandfathering of pre-policy Commit fields`, `[WARNING] Workflow exposure in Commit field output format`, `.gitattributes *.sh eol=lf policy` (+206 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 363 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Message Catalogs (ko/en user-facing strings)` connect `컴포넌트 경계·메시지 카탈로그` to `i18n-check 정적 검사`, `위임 Language 줄`?**
  _High betweenness centrality (0.182) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `Component Boundaries: 5-tier Skill System` (e.g. with `Answer-required check (grep catalog IDs before asking)` and `adapter-dependency-analysis skill`) actually correct?**
  _`Component Boundaries: 5-tier Skill System` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `docs/notes/ (ephemeral implementation notes)`, `Commit/PR Message Content Policy`, `Grandfathering of pre-policy Commit fields` to the rest of the system?**
  _211 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `프롬프트 작성 규칙·스킬 저작` be split into smaller, more focused modules?**
  _Cohesion score 0.050078247261345854 - nodes in this community are weakly interconnected._
- **Why does `Component Boundaries: 5-tier Skill System` connect `컴포넌트 경계·메시지 카탈로그` to `프롬프트 작성 규칙·스킬 저작`, `worktree 프로비저닝`, `검색 어댑터·딥리서치`, `개발 워크플로우 흐름`, `flow-spec 리뷰 반영`, `flow-plan 자동 리뷰 루프`, `dev-context·Codex 리뷰 어댑터`, `검증·에이전트 디버그`, `의존성 분석 스킬`, `flow-impl Story 실행`, `flow-init 쓰기 단계`, `flow-review 최종 리뷰`, `flow-pr·Git 설정`, `위임 Language 줄`, `체크포인트·컴팩션`?**
  _High betweenness centrality (0.167) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `graphify Stage 1 integration spec` and `Removal of the 5-rule graphify section from CLAUDE.md / AGENTS.md`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `Development Workflow rule` and `Command-by-Command Invocation Map`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._