# Graph Report - yoshi-saddle  (2026-12-01)

## Corpus Check
- 281 files · ~199,722 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 4, .log 2)

## Summary
- 1898 nodes · 3701 edges · 121 communities (111 shown, 10 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 451 edges (avg confidence: 0.86)
- Token cost: 359,643 input · 0 output

## Community Hubs (Navigation)
- lang.js 언어 결정 코어
- Harness Guide (src/.harness/harn
- 검색 어댑터·딥리서치
- i18n-check 정적 검사
- deploy-harness 배포 스크립트
- 개발 워크플로우 흐름
- Python·코딩 표준 스킬
- 훅 스크립트·Codex 감지
- 검증 게이트·빌드 오류
- dev-context 전역 설정
- flow-init·lang.js 서브커맨드
- lang.js 테스트 픽스처
- CLAUDE.md·AGENTS.md 구조
- 컴포넌트 경계·메시지 카탈로그
- dev-context·Codex 리뷰 어댑터
- 훅 인프라·경로 검증
- planner·Story 타입
- Eval 주도 프롬프트 사이클
- 훅 테스트·경로 검증
- 배포 패리티 검증
- LangChain v1 마이그레이션
- 백엔드·코딩 스타일 패턴
- adapter-codex-review skill
- flow 커맨드 파이프라인
- LangChain 모델 통합
- Codex plan-review
- 어댑터 계약·skill-registry
- flow-spec 리뷰 반영
- flow-pr·Git 설정
- Task 추적·진행 가시성
- Story 커밋·자동 리뷰
- 에이전트 조율 규칙
- LangGraph 고급 패턴
- worktree 프로비저닝
- Git 워크플로우·테스트 규칙
- Postgres·DB 리뷰
- LangChain 퀵스타트·메모리
- 검증·에이전트 디버그
- Review Reflection procedure (NOT
- 장기 메모리·Deep Agent 저장소
- 메시지 카탈로그·i18n 검사
- 5-tier 스킬 체계
- flow-spec·브레인스토밍
- stack-backend skill (Backend Dev
- i18n-check 테스트
- DB 마이그레이션
- 스펙 문서 계약
- Fastify 공통 패턴
- LLM 프로바이더 통합
- add-language-rules 카탈로그
- statusline·크로스 플랫폼
- 산출물 아카이브
- flow-plan 자동 리뷰 루프
- 워크플로우 대 에이전트
- lang.js 통합 테스트
- 구현 계획 계약
- 프롬프트 작성 규칙·스킬 저작
- 배포 패턴
- Deep Agent 커스터마이징
- Claude / Claude Code Routing Rul
- TypeScript Patterns rules
- harness-audit 스크립트
- dev-context.js CLI 코드
- 토픽 라이프사이클 스펙
- Prompt Authoring rule (Opus 4.7)
- Claude API 패턴
- LangChain 레퍼런스 색인
- Docker 패턴
- Fastify 퀵 레퍼런스
- 프론트엔드 패턴
- Codex spec-review
- 스펙 결정 기록 계약
- testing rule
- 딥리서치 어댑터 탐색
- 배포 스크립트 테스트
- E2E 테스트 패턴
- LangGraph 영속성·내구 실행
- Human-in-the-Loop
- Next.js·Turbopack
- Authoring Patterns (stack-prompt
- PROPOSE -> EVAL -> REFINE cycle
- harness:learn 카탈로그
- deploy-manifest 헬퍼
- Codex 스킬·Eval 스키마
- dev-context 테스트
- prettier-format 훅
- flow-docs skill
- 체크포인트·컴팩션
- Fastify 스킬
- 커밋 스코프·계약 문서
- deploy-manifest 테스트
- undeploy 스크립트
- LangChain 도구 정의
- LangChain 미들웨어
- wf-brainstorming skill
- .harness/ README (shared Claude 
- suggest-compact 훅
- meta-skill-creator skill
- flow-impl 카탈로그
- React Agent·수퍼바이저
- 컨텍스트 엔지니어링
- 서브그래프 패턴
- Diagnostic Patterns (stack-promp
- prompt-engineer 카탈로그
- statusline 테스트
- docs/README.md (docs directory g
- StateGraph 기초
- flow-worktree Teardown subcomman
- Spec review checklist template (
- Global Error Handler
- eval-harness Codex skill message
- Prompt Story Eval Case validatio
- git-push-review.js
- harness-optimizer agent message 
- harness-optimizer agent message 
- .claude/scripts/package.json
- .harness/scripts/package.json
- flow-impl Story 실행
- TaskUpdate Trigger Points (in_pr
- Story block format (Type, Goal, 

## God Nodes (most connected - your core abstractions)
1. `Component Boundaries: 5-tier Skill System` - 47 edges
2. `flow-spec skill` - 44 edges
3. `flow-plan skill` - 39 edges
4. `Harness Guide (src/.harness/harness-guide.md)` - 38 edges
5. `flow-impl skill` - 35 edges
6. `lang.js (language resolver CLI)` - 33 edges
7. `flow-init skill` - 33 edges
8. `dev-context.js (topic lifecycle state CLI)` - 33 edges
9. `flow-pr skill` - 26 edges
10. `flow-review skill` - 26 edges

## Surprising Connections (you probably didn't know these)
- `eval-harness Codex skill message catalog (ko)` --semantically_similar_to--> `plan-review message catalog (en): REVIEW_TARGET_CONFIRM`  [AMBIGUOUS] [semantically similar]
  src/.codex/skills/eval-harness/templates/messages.ko.md → src/.codex/skills/plan-review/templates/messages.en.md
- `Post-fix verification (tsc, lint, test, build)` --semantically_similar_to--> `wf-verification skill`  [INFERRED] [semantically similar]
  src/.claude/agents/build-error-resolver.md → docs/specs/meta/command-skill-boundary.md
- `src/ → root self-sync via deploy-harness.sh without arguments` --semantically_similar_to--> `Root .claude/.harness/.codex as self-synced copies of src/`  [INFERRED] [semantically similar]
  docs/specs/graphify-integration.md → README.md
- `Component role table with update triggers` --references--> `scripts/deploy-harness.sh (deploy / self-sync script)`  [EXTRACTED]
  docs/specs/harness-knowledge-index.md → CLAUDE.md
- `Step 5 docs.sourceFilter auto-detect and set` --shares_data_with--> `config.docs.sourceFilter (/flow-docs diff path filter)`  [INFERRED]
  src/.claude/skills/flow-init/SKILL.md → docs/specs/dev-context-config.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Agents implementing the Language line protocol** — src__claude_agents_code_reviewer, src__claude_agents_database_reviewer, src__claude_agents_doc_updater, src__claude_agents_harness_optimizer, src__claude_agents_planner, src__claude_agents_prompt_engineer, src__claude_agents_refactor_cleaner, src__claude_agents_security_reviewer, src__claude_agents_tdd_specialist, src__claude_rules_common_agents_language_line_on_delegation [EXTRACTED 1.00]
- **Codex review bridge flow (detect, gate, validate, invoke, parse)** — src__claude_skills_adapter_codex_review_skill_auto_detect_entry_point, src__claude_skills_adapter_codex_review_skill_availability_gate, src__claude_skills_adapter_codex_review_skill_path_validation, src__claude_skills_adapter_codex_review_skill_invocation_pattern, src__claude_skills_adapter_codex_review_skill_parsing_the_decision, src__claude_skills_adapter_codex_review_skill_failure_handling [EXTRACTED 1.00]
- **Flow skills forming the spec -> done development pipeline** — docs_specs_workflows_spec_flow_spec, docs_specs_workflows_plan_flow_plan, docs_specs_workflows_impl_flow_impl, docs_specs_workflows_review_flow_review, docs_specs_meta_command_skill_boundary_flow_verify, docs_specs_workflows_docs_flow_docs, docs_specs_workflows_pr_flow_pr, docs_specs_workflows_done_flow_done [EXTRACTED 1.00]
- **flow-impl per-Story execution pipeline** — src__claude_skills_flow_impl_skill_gate_transition, src__claude_skills_flow_impl_skill_pre_work_briefing, src__claude_skills_flow_impl_skill_taskcreate_batch, src__claude_skills_flow_impl_skill_agent_by_story_type, src__claude_skills_flow_impl_skill_code_review_and_simplify, src__claude_skills_flow_impl_skill_criteria_verification, src__claude_skills_flow_impl_skill_execute_commit, src__claude_skills_flow_impl_skill_sync_checkboxes_from_tasks, src__claude_skills_flow_impl_skill_batch_loop_decision, src__claude_skills_flow_impl_skill_terminal_briefing [EXTRACTED 1.00]
- **flow-init guarded write pipeline (snapshot → check → recheck → change detection → backup/write)** — src__claude_skills_flow_init_skill_snapshot_read, src__claude_skills_flow_init_skill_lang_check, src__claude_skills_flow_init_skill_recheck, src__claude_skills_flow_init_skill_change_detection, src__claude_skills_flow_init_skill_backup_and_write [EXTRACTED 1.00]
- **/flow-* workflow pipeline stages** — docs_specs_topic_lifecycle_flow_spec, docs_specs_topic_lifecycle_flow_plan, docs_specs_topic_lifecycle_flow_impl, docs_specs_topic_lifecycle_flow_review, docs_specs_topic_lifecycle_flow_docs, docs_specs_topic_lifecycle_flow_pr, docs_specs_topic_lifecycle_flow_done [EXTRACTED 1.00]
- **flow-worktree teardown safety flow (done gate, merge check, sync-back, dev-context reconciliation)** — src__claude_skills_flow_worktree_skill_teardown, src__claude_skills_flow_worktree_skill_completion_gate, src__claude_skills_flow_worktree_skill_branch_merge_check, src__claude_skills_flow_worktree_skill_main_dev_context_reconciliation, src__claude_skills_flow_worktree_skill_operating_rule [EXTRACTED 1.00]
- **graphify On-demand Build Policy** — src__harness_harness_guide_graphify_positioning, src_agents_graphify_targets, src__harness_harness_guide_graphify_invocation, src__harness_harness_guide_graphify_gitignore_policy, src__harness_harness_guide_graphify_update, src__harness_harness_guide_graphify_fallback [EXTRACTED 1.00]
- **Harness Producer-Consumer contract set** — src__harness_contracts_plan_review, src__harness_contracts_review_report, src__harness_contracts_spec_decisions, src__harness_contracts_spec_review, src__harness_contracts_spec [EXTRACTED 1.00]
- **JS/TS Dependency Analysis Toolchain feeding refactor-cleaner** — src__claude_skills_stack_knip_skill, src__claude_skills_stack_dependency_cruiser_skill, src__claude_skills_stack_knip_skill_refactor_cleaner_delegation, src__claude_skills_stack_dependency_cruiser_skill_refactor_cleaner_delegation [EXTRACTED 1.00]
- **Skills implementing the standard message-catalog load step and missing-message diagnostics** — src__claude_skills_adapter_deep_research_skill, src__claude_skills_adapter_exa_skill, src__claude_skills_adapter_firecrawl_skill, src__claude_skills_flow_checkpoint_skill, src__claude_skills_flow_docs_skill, src__claude_skills_flow_done_skill, src__claude_skills_flow_impl_skill [EXTRACTED 1.00]
- **Skills sharing the standard message-catalog load step (lang.js resolve + ko/en catalogs + Failure Policy)** — src__claude_skills_flow_worktree_skill, src__claude_skills_meta_dev_context_skill, src__claude_skills_skill_registry_skill [EXTRACTED 1.00]
- **Meta components that explicitly load prompt-authoring.md** — docs_specs_prompt_authoring_guide_prompt_authoring_md, docs_specs_meta_skill_creator_meta_skill_creator, docs_specs_workflows_plan_planner_agent, docs_specs_prompt_eval_workflow_prompt_engineer_agent [EXTRACTED 1.00]
- **Prompt eval strategies feeding pass_count and termination signals** — src__claude_skills_stack_prompt_skill_direct_strategy, src__claude_skills_stack_prompt_skill_rubric_strategy, src__claude_skills_stack_prompt_skill_judge_strategy, src__claude_skills_stack_prompt_skill_pass_count, src__claude_skills_stack_prompt_skill_stagnation_signal, src__claude_skills_stack_prompt_skill_termination_signals [EXTRACTED 1.00]
- **Review reflection flow: early warning, classify, approve rejections, record (W2), reflect (W3)** — src__claude_skills_flow_spec_references_review_reflection_early_warning, src__claude_skills_flow_spec_references_review_reflection_classify_fixes, src__claude_skills_flow_spec_references_review_reflection_reject_approval, src__claude_skills_flow_spec_references_review_reflection_w2_record, src__claude_skills_flow_spec_references_review_reflection_w3_reflect [EXTRACTED 1.00]
- **Search-adapter contract and its implementers/consumers** — docs_specs_meta_skill_registry_search_adapter_contract, docs_specs_meta_skill_registry_skill_registry, docs_specs_search_adapters_exa_adapter_exa, docs_specs_search_adapters_firecrawl_adapter_firecrawl, docs_specs_workflows_spec_adapter_deep_research [EXTRACTED 1.00]
- **Spec Review Decision Record Reading Flow** — src__codex_skills_spec_review_references_rules_and_inputs_decision_record, src__codex_skills_spec_review_references_rules_and_inputs_previous_report_decision, src__codex_skills_spec_review_references_rules_and_inputs_decision_id, src__codex_skills_spec_review_references_rules_and_inputs_anchor_check, src__codex_skills_spec_review_references_rules_and_inputs_report_path [EXTRACTED 1.00]
- **Sequential Verification Gate Pipeline** — src__claude_skills_wf_verification_skill_gate_build, src__claude_skills_wf_verification_skill_gate_type_check, src__claude_skills_wf_verification_skill_gate_lint, src__claude_skills_wf_verification_skill_gate_test, src__claude_skills_wf_verification_skill_gate_security [EXTRACTED 1.00]
- **Zero-Downtime Release Practices (deploy strategy + backward-compatible migrations)** — src__claude_skills_stack_deploy_skill_rolling_deployment, src__claude_skills_stack_deploy_skill_blue_green_deployment, src__claude_skills_stack_deploy_skill_canary_deployment, src__claude_skills_stack_deploy_skill_rollback_strategy, src__claude_skills_stack_db_migrations_skill_expand_contract_pattern, src__claude_skills_stack_db_migrations_skill_create_index_concurrently [INFERRED 0.75]
- **Agents consuming the delegation Language line (conversation/docs/commit)** — src__claude_agents_doc_updater_language_line, src__claude_agents_planner_language_line, src__claude_agents_prompt_engineer_language_and_catalog_load, src__claude_commands_harness_audit_harness_optimizer_delegation [INFERRED 0.85]
- **Validation of external input at boundaries** — src__harness_rules_coding_style_input_validation, src__harness_rules_coding_style_environment_variables, src__harness_rules_typescript_patterns_zod_schema_patterns, src__harness_rules_typescript_patterns_type_guards, src__harness_rules_security_pre_commit_checklist [INFERRED 0.85]
- **Chat model provider integrations sharing invoke/stream/bindTools interface** — src__claude_skills_stack_langchain_references_integrations_anthropic_chatanthropic, src__claude_skills_stack_langchain_references_integrations_openai_chatopenai, src__claude_skills_stack_langchain_references_integrations_azure_azurechatopenai, src__claude_skills_stack_langchain_references_integrations_bedrock_chatbedrock, src__claude_skills_stack_langchain_references_integrations_google_chatgooglegenerativeai [INFERRED 0.85]
- **Commit and PR message hygiene** — src__harness_rules_git_workflow_commit_message_format, src__harness_rules_git_workflow_workflow_exposure_policy, src__harness_i18n_ko_agents_code_reviewer_commit_exposure_warning, src__harness_templates_pr_body_no_workflow_tools_note, src__harness_rules_security_shell_injection_defense [INFERRED 0.85]
- **v0 hooks to v1 middleware migration** — src__claude_skills_stack_langchain_references_getting_started_quickstart_createreactagent, src__claude_skills_stack_langchain_references_migration_langchain_v1_createagent, src__claude_skills_stack_langchain_references_migration_langchain_v1_pre_model_hook, src__claude_skills_stack_langchain_references_migration_langchain_v1_post_model_hook, src__claude_skills_stack_langchain_references_migration_langchain_v1_createmiddleware, src__claude_skills_stack_langchain_references_middleware_overview_middleware_types, src__claude_skills_stack_langchain_references_migration_langgraph_v1_createreactagent_deprecation [INFERRED 0.85]
- **flow-init Boundary-guarded Context File Write** — src__claude_skills_flow_init_templates_messages_en_boundary_questions, src__claude_skills_flow_init_templates_messages_en_write_stop_messages, src__claude_skills_flow_init_templates_messages_en_result_status_labels [INFERRED 0.85]
- **Flow workflow pipeline: spec, plan, review, PR gated by dev-context phase:status** — src__claude_skills_flow_spec_skill, src__claude_skills_flow_plan_skill, src__claude_skills_flow_review_skill, src__claude_skills_flow_pr_skill, src__claude_skills_flow_topic_skill [INFERRED 0.85]
- **LangGraph Checkpoint-Based Persistence and Recovery** — src__claude_skills_stack_langchain_references_advanced_persistence_checkpointer_basics, src__claude_skills_stack_langchain_references_advanced_persistence_checkpoint_operations, src__claude_skills_stack_langchain_references_advanced_durable_execution_automatic_recovery, src__claude_skills_stack_langchain_references_advanced_durable_execution_executewithretry, src__claude_skills_stack_langchain_references_agents_graph_basics_compile_options, src__claude_skills_stack_langchain_references_agents_react_agent_with_memory [INFERRED 0.85]
- **Language resolution and message localization stack** — docs_specs_language_resolution_lang_js, docs_specs_language_resolution_language_block, docs_specs_flow_init_language_block_flow_init, docs_specs_message_catalogs_message_catalog, docs_specs_message_catalogs_language_line_delegation, docs_specs_message_catalogs_i18n_check_js [INFERRED 0.85]
- **Opus 4.7 Literal-Interpretation Prompt Guidance** — src__claude_skills_stack_prompt_reference_authoring_patterns_literal_interpretation, src__claude_skills_stack_prompt_reference_authoring_patterns_hedge_removal, src__claude_skills_stack_prompt_reference_authoring_patterns_anti_laziness_scaffolding, src__claude_skills_stack_prompt_reference_authoring_patterns_template_m, src__claude_skills_stack_prompt_reference_diagnostic_patterns_vague_first_turn_on_opus_4_7 [INFERRED 0.85]
- **Spec review convergence: decision record, Anchor check, re-raise form** — src__codex_skills_spec_review_skill_apply_decision_record, src__codex_skills_spec_review_references_rules_and_inputs_anchor_check, src__harness_contracts_spec_decisions_anchor_block, src__harness_contracts_spec_decisions_round, src__harness_contracts_spec_review_required_fixes_item_format, src__harness_contracts_spec_review_blocking_criteria [INFERRED 0.85]
- **Task tool progress tracking across planner and implementation agents** — docs_specs_planner_progress_tracking_task_tool, docs_specs_planner_progress_tracking_milestones_p1_p5, docs_specs_wf_task_tracking_wf_task_tracking, docs_specs_wf_task_tracking_step_9_5_sync, docs_specs_topic_lifecycle_flow_impl [INFERRED 0.85]
- **TypeScript test discipline (TDD, Vitest, 80% coverage)** — src__harness_rules_testing_tdd, src__harness_rules_testing_minimum_coverage_80, src__harness_rules_testing_vitest_basic_pattern, src__harness_rules_testing_mock_principles, src__harness_rules_typescript_testing_coverage_configuration, src__harness_rules_typescript_testing_test_isolation [INFERRED 0.85]
- **Components using the standard catalog load step and failure policy** — src__claude_commands_add_language_rules, src__claude_commands_codex_setup, src__claude_commands_harness_learn, src__claude_skills_adapter_codex_review_skill, src__claude_agents_code_reviewer, src__claude_agents_harness_optimizer, src__claude_agents_prompt_engineer, src__claude_rules_common_component_boundaries_standard_load_step, src__claude_rules_common_component_boundaries_failure_policy [INFERRED 0.95]
- **Skills Implementing the Message Catalog Load Step** — src__claude_skills_wf_agent_debug_skill, src__claude_skills_wf_brainstorming_skill, src__claude_skills_wf_verification_skill, src__codex_skills_eval_harness_skill [INFERRED 0.95]
- **READY / READY WITH NOTE / NOT READY decision rule shared by reviews** — src__codex_skills_plan_review_skill_decision_rule, src__harness_contracts_plan_review_decision_rules, src__harness_contracts_spec_review_decision_rules [INFERRED 0.95]
- **search-adapter contract: discovery, adapters, and standard result schema** — src__claude_skills_adapter_deep_research_skill_adapter_discovery, src__claude_skills_adapter_exa_skill, src__claude_skills_adapter_firecrawl_skill, src__claude_skills_adapter_exa_skill_standard_schema, src__claude_skills_adapter_firecrawl_skill_response_format, src__claude_skills_adapter_deep_research_skill_result_merge_dedup [INFERRED 0.95]

## Communities (121 total, 10 thin omitted)

### Community 0 - "lang.js 언어 결정 코어"
Cohesion: 0.06
Nodes (70): /codex:setup message catalog load, Message catalog load + answer-required check, codex:setup command message catalog (en), CACHE_UPDATED message: codex status in dev-context.json (en), COMPANION_NOT_FOUND message (en), codex:setup command message catalog (ko), CACHE_UPDATED message: codex status in dev-context.json (ko), COMPANION_NOT_FOUND message (ko) (+62 more)

### Community 1 - "Harness Guide (src/.harness/harn"
Cohesion: 0.05
Nodes (63): Collect changed files (three git diff sources, deduplicated), flow-init skill, Step 4 AGENTS.md write (embed harness-guide body between guide markers), AGENTS.md mode decision (new / update / boundary-undetectable), Applied language report via lang.js explain + mismatch warning, D/E. Backup (test + cp -n) and write with version bump, Backup path fixed at question time (<file>.bak.<timestamp>), C. Change detection (SHA-256, version line excluded for CLAUDE.md) (+55 more)

### Community 2 - "검색 어댑터·딥리서치"
Cohesion: 0.05
Nodes (47): EVAL: adapter-exa, EVAL: adapter-firecrawl, adapter-deep-research skill, Output Contract (report template, citation format, file-save policy), Result merge and URL deduplication, adapter-deep-research message catalog (en), adapter-deep-research message catalog (ko), adapter-dependency-analysis skill (+39 more)

### Community 3 - "i18n-check 정적 검사"
Cohesion: 0.08
Nodes (56): ALLOW_FIELDS, arrayElementLines(), catalogPath(), check(), checkCatalogPairs(), checkCommonUnused(), checkIdSets(), checkOwnRefs() (+48 more)

### Community 4 - "deploy-harness 배포 스크립트"
Cohesion: 0.06
Nodes (43): graphify Stage 1 integration spec, graphify-out/ gitignore policy (only GRAPH_REPORT.md and cost.json tracked), src/ → root self-sync via deploy-harness.sh without arguments, graphify Stage 1 trial build (one-off manual evaluation), Stage 2 handoff to harness-knowledge-index, graphify three-layer call flow (CLI / user-level skill / Claude Code subagent), graphify v0.7.11 CLI caveat (direct path invocation fails), .venv/ ignore for uv-based graphify install (+35 more)

### Community 5 - "개발 워크플로우 흐름"
Cohesion: 0.08
Nodes (26): Development workflow (/flow-spec → /flow-done), flow-done skill, Remove topic from dev-context.json (remove-topic), flow-done message catalog (en), flow-done message catalog (ko), flow-impl skill, Batch failure conditions (batch_failed -> Step 11 terminal), Step 10.5: Batch Loop Decision (persisted state recovery) (+18 more)

### Community 6 - "Python·코딩 표준 스킬"
Cohesion: 0.06
Nodes (27): stack-python Skill (Python Development Patterns), Python Anti-Patterns to Avoid, Context Managers for Resource Management, Custom Exception Hierarchy and Chaining, Data Classes and Named Tuples, Decorators (function, parameterized, class-based), Memory and Performance (__slots__, generators, join), Python Tooling (black, ruff, mypy, pytest, bandit) (+19 more)

### Community 7 - "훅 스크립트·Codex 감지"
Cohesion: 0.09
Nodes (24): /codex:setup command (harness wrapper), Harness-local command shadowing the plugin /codex:setup, Run codex companion setup (codex-companion.mjs setup --json), Codex detection logic single source of truth (detect-and-cache.js), args, detectAndCacheCodex(), devContextScript, findCompanionPath() (+16 more)

### Community 8 - "검증 게이트·빌드 오류"
Cohesion: 0.08
Nodes (20): build-error-resolver agent, Error classification (type / runtime / dependency / lint), Fix principles (incremental, minimal, no any), code-reviewer agent, harness-optimizer agent, security-reviewer agent, /harness:audit command, Delegation to harness-optimizer when score is below 80% (+12 more)

### Community 9 - "dev-context 전역 설정"
Cohesion: 0.11
Nodes (29): adapter-codex-review skill, Codex availability gate, Decision parsing via before/after file list diff, meta-codex-bridge skill, config.codex.* (Codex CLI detection cache, system-owned), config.dev_impl.* (auto_start, auto_commit, batch mode state), config.docs.sourceFilter (/flow-docs diff path filter), config.git.* (pushRemote, pullRemote, baseBranch, branchPattern) (+21 more)

### Community 10 - "flow-init·lang.js 서브커맨드"
Cohesion: 0.12
Nodes (28): CLAUDE.md (project instructions), scripts/deploy-harness.sh (deploy / self-sync script), .harness/harness-guide.md (harness guide), Claude Code development harness (project template), config.graphify.targets (graphify analysis directories), Per-file status labels (new / updated / unchanged / write aborted), /flow-init skill, Language questions for docs, commit, comments (+20 more)

### Community 11 - "lang.js 테스트 픽스처"
Cohesion: 0.13
Nodes (17): assembled(), checkArgs(), expectCheck(), GOOD_INNER, VALID, expectExplain(), KO_DEFAULT_NULL, legacy() (+9 more)

### Community 12 - "CLAUDE.md·AGENTS.md 구조"
Cohesion: 0.13
Nodes (24): CLAUDE.md structure (@import + harness-rules markers), /flow-init (CLAUDE.md / AGENTS.md project section init/update), .harness/harness-guide.md (single source reference doc), harness-language marker block (docs/commit/comments language), .harness/scripts/lang.js (language resolution), Baseline channel (auto-load via rules/common), architect agent, ADR format (+16 more)

### Community 13 - "컴포넌트 경계·메시지 카탈로그"
Cohesion: 0.12
Nodes (9): /add-language-rules command, /harness:learn command, Component Boundaries: 5-tier Skill System, Learned Skill: ask-user-question-final-review, wf-verification skill, Verification Results Output Format, wf-verification Message Catalog (en), wf-verification Message Catalog (ko) (+1 more)

### Community 14 - "dev-context·Codex 리뷰 어댑터"
Cohesion: 0.12
Nodes (15): Development Workflow rule, cmux session launch without focus steal (S4-S5, manual fallback), Main dev-context reconciliation (T6), flow-worktree Start (S1-S6: provision + session launch), Learned Skill: state-table-before-branch, meta-dev-context skill (dev-context.json access contract), dev-context.js CLI Reference (register-topic, update-state, set-field, remove-topic, read), Gate Validation Pattern (phase:status pair) (+7 more)

### Community 15 - "훅 인프라·경로 검증"
Cohesion: 0.12
Nodes (22): Auto-detect entry point from phase:status, resolveSafePath(repoRoot, rawPath), validate-path.js (path validation and normalization), session-start.js SessionStart hook, console-log-audit.js Stop hook, Entry-point detection via realpath comparison of argv[1], prettier-format.js hook, config.<namespace>.<key> dot-path read/set-field (depth 2 fixed) (+14 more)

### Community 16 - "planner·Story 타입"
Cohesion: 0.12
Nodes (20): codex exec -s workspace-write invocation, Commit/PR Message Content Policy, code-reviewer agent, Plan **Commit** field, Four forbidden message categories (a-d), .harness/rules/git-workflow.md (policy single source of truth), Grandfathering of pre-policy Commit fields, [WARNING] Workflow exposure in Commit field output format (+12 more)

### Community 17 - "Eval 주도 프롬프트 사이클"
Cohesion: 0.09
Nodes (20): eval-harness (spec), .claude/evals/baseline.json baseline snapshot, [CAPABILITY] / [REGRESSION] tags and thresholds, Codex CLI runtime, eval-harness Codex skill (Eval-Driven Development), pass@3 / pass^3 metrics, Eval loop concept (with-skill vs baseline comparison), Prompt Eval Workflow (spec) (+12 more)

### Community 18 - "훅 테스트·경로 검증"
Cohesion: 0.15
Nodes (9): commitInitial(), git(), HOOK, ISOLATED_ENV, HOOK, __dirname, main(), parseArgs() (+1 more)

### Community 19 - "배포 패리티 검증"
Cohesion: 0.26
Nodes (22): compare_modes(), expect_absent(), expect_content(), expect_present(), expect_same_as_src(), fail(), main(), make_shim() (+14 more)

### Community 20 - "LangChain v1 마이그레이션"
Cohesion: 0.15
Nodes (23): Minimum requirements: Node.js 20+, TypeScript 5.0+, LangChain v1 Migration Guide, createAgent() (LangChain v1), createMiddleware() (stateSchema, wrapModelCall, wrapToolCall), Custom state via middleware stateSchema (Zod only), Dropped Node 18 support (Node.js 20+), Dynamic model selection via wrapModelCall, dynamicSystemPromptMiddleware (dynamic prompts) (+15 more)

### Community 21 - "백엔드·코딩 스타일 패턴"
Cohesion: 0.14
Nodes (9): Rules to Load (coding-style, security, development-workflow), coding-style rule, Code Quality Checklist, Commit message format <type>(<scope>): <description>, security rule, Security pre-commit checklist, Security response protocol, Module structure (domain, application, infrastructure, presentation) (+1 more)

### Community 22 - "adapter-codex-review skill"
Cohesion: 0.12
Nodes (12): Target path trust boundary check, adapter-codex-review skill, adapter-codex-review message catalog (en), CODEX_UNAVAILABLE message, MANUAL_FALLBACK message, STATE_NOT_SUPPORTED message, adapter-codex-review message catalog (ko), MANUAL_FALLBACK (interactive Codex review commands) (+4 more)

### Community 23 - "flow 커맨드 파이프라인"
Cohesion: 0.15
Nodes (19): /flow-verify, wf-verification skill, Reference Docs Workflow (/flow-docs spec), docs:generated state, docs/specs/ reference documents (git-tracked), /flow-docs, Spec-implementation reconciliation via git diff, Partial edit vs full rewrite heuristics (+11 more)

### Community 24 - "LangChain 모델 통합"
Cohesion: 0.17
Nodes (21): Provider integration packages (@langchain/anthropic, openai, google-genai, aws), ChatAnthropic, Azure OpenAI Integration, AzureChatOpenAI, Azure Managed Identity (DefaultAzureCredential / azureADTokenProvider), ChatBedrock, ChatGoogleGenerativeAI, OpenAI Integration (GPT) (+13 more)

### Community 25 - "Codex plan-review"
Cohesion: 0.14
Nodes (14): Plan review checklist template (8 checks), Codex plan-review skill, Plan review decision (READY / READY WITH NOTE / NOT READY), plan:confirmed / plan:ready state transition + planReview field, plan-review message catalog (en): REVIEW_TARGET_CONFIRM, plan-review message catalog (ko): REVIEW_TARGET_CONFIRM, Plan key constraints (independent, verifiable, ordered, in-scope Stories), Contract: Plan Review Report (+6 more)

### Community 26 - "어댑터 계약·skill-registry"
Cohesion: 0.14
Nodes (19): .claude/evals/<skill>.md eval case file, Eval trust model (no secrets in shell, env -i isolation), Harness skill conventions (path, frontmatter, English), skill-registry skill (spec), capabilities taxonomy (6 group tags), search-adapter adapter pattern contract, adapter-exa skill (spec), adapter-exa skill (Exa REST via curl) (+11 more)

### Community 27 - "flow-spec 리뷰 반영"
Cohesion: 0.16
Nodes (13): Gate: spec:confirmed required before planning, flow-spec skill, Spec auto-review loop (config.spec.auto_review, max 3 attempts), Step 6 confirm spec (spec:confirmed), Step 5 reflect review (manual re-entry), Resume table by phase:status (spec:drafting/reviewing/confirmed), flow-spec message catalog (en), flow-spec message catalog (ko) (+5 more)

### Community 28 - "flow-pr·Git 설정"
Cohesion: 0.18
Nodes (15): flow-pr skill, PR body draft from pr-body.md template placeholders, Gate: clean working tree and branch pattern check, Entry mode table (docs:generated first-run / pr:created re-entry / stop), Push branch (first-run only), PR title draft from plan Commit fields (Conventional Commits), flow-pr message catalog (en), flow-pr message catalog (ko) (+7 more)

### Community 29 - "Task 추적·진행 가시성"
Cohesion: 0.12
Nodes (17): codex-companion.mjs (plugin companion), /codex:setup harness wrapper, detect-and-cache.js (shared detection script), One-hour TTL cache, ID space separation from wf-task-tracking, P-label to integer Task ID mapping, Planner milestones P1-P5 surfaced via Task tool, Claude Code Task tool (TaskCreate / TaskUpdate) (+9 more)

### Community 30 - "Story 커밋·자동 리뷰"
Cohesion: 0.13
Nodes (15): advisor() built-in tool with availability fallback, Batch mode (--all / config.dev_impl.batch_mode), /flow-impl, refactor-cleaner agent, simplify external plugin skill (tdd only), Story type -> agent routing (tdd/prompt/refactor/config/infra), Step 9.5 Task tool entries -> markdown checkbox sync, tdd-specialist agent (+7 more)

### Community 31 - "에이전트 조율 규칙"
Cohesion: 0.17
Nodes (8): refactor-cleaner agent, tdd-specialist agent, Agent Coordination Rules, Agent invocation by Story Type (tdd/prompt/refactor/config/infra), Language line for delegations (conversation/docs/commit resolves), Delegation to refactor-cleaner with Language Line, Delegation to refactor-cleaner with Language Line, lang.js (language resolver CLI)

### Community 32 - "LangGraph 고급 패턴"
Cohesion: 0.12
Nodes (17): Claude API Error Handling (RateLimitError, APIConnectionError, APIError), Node Retry Policies, Graph Advanced Patterns Reference, Command API (state update + routing), Conditional Branching, Input/Output Schemas and Private State, Graph Loops, Parallel Execution (Fan-out/Fan-in) (+9 more)

### Community 33 - "worktree 프로비저닝"
Cohesion: 0.16
Nodes (10): wf-worktree-context Skill, provision.sh (idempotent provisioning script), teardown.sh (sync-back + worktree remove), eval-harness Codex Skill (Eval-Driven Development), [CAPABILITY] Eval (pass@3 >= 0.9), Eval Log Record Format (.claude/evals/<skill>.log), pass^3 Metric, [REGRESSION] Eval (pass^3 = YES) (+2 more)

### Community 34 - "Git 워크플로우·테스트 규칙"
Cohesion: 0.18
Nodes (14): code-reviewer agent message catalog (ko), COMMIT_EXPOSURE_WARNING message (ko), git-workflow rule, Branch strategy (main, develop, feature/fix/chore), Commit timing: task completion (config.dev_impl.auto_commit), Forbidden categories (slash command, workflow narrative, internal state, procedural via), git config: remote settings (config.git.*), Plan **Commit** field (+6 more)

### Community 35 - "Postgres·DB 리뷰"
Cohesion: 0.15
Nodes (15): database-reviewer agent, stack-postgres skill, Anti-pattern detection queries (unindexed FKs, slow queries, bloat), Composite index order (equality first, then range), Postgres configuration template (limits, timeouts, pg_stat_statements, revoke public), Covering and partial indexes, Cursor pagination, Data type quick reference (bigint, text, timestamptz, numeric, boolean) (+7 more)

### Community 36 - "LangChain 퀵스타트·메모리"
Cohesion: 0.22
Nodes (17): Deep Agents Quickstart, LangChain Quickstart, Short-Term Memory (Thread-based), MemorySaver checkpointer, PostgresSaver (production checkpointer), SqliteSaver checkpointer, Thread history / delete (checkpointer.list, checkpointer.delete), thread_id (configurable) (+9 more)

### Community 37 - "검증·에이전트 디버그"
Cohesion: 0.15
Nodes (13): wf-agent-debug Skill (Agent Introspection Debugging), Phase 1: Failure Capture, Phase 4: Introspection Report, Self-Debug Output Standard, Phase 2: Root-Cause Diagnosis (pattern table), wf-agent-debug Message Catalog (en), FAILURE_CAPTURE message, RECOVERY_ACTION message (+5 more)

### Community 38 - "Review Reflection procedure (NOT"
Cohesion: 0.26
Nodes (11): Review Reflection procedure (NOT READY), Step 2 decide what to process (rows a, r, c, e, g, f), Rejection approval question (REJECT_FIX), Reset section (baseline reset after rework), Return values reflected / nothing / stopped, State command (key=value summary of spec-decisions.md and reports), W2 record Round block (table rows and Anchor blocks), W3 apply accepted rows to spec.md (idempotent re-run) (+3 more)

### Community 39 - "장기 메모리·Deep Agent 저장소"
Cohesion: 0.15
Nodes (15): createDeepAgent(), deepagents npm package, Deep Agent interruptOn (bash / write_file approval), Deep Agent custom systemPrompt, LangChain Installation, langchain + @langchain/core + @langchain/langgraph, Provider API key environment variables, @langchain/langgraph-checkpoint-postgres package (+7 more)

### Community 40 - "메시지 카탈로그·i18n 검사"
Cohesion: 0.14
Nodes (14): Document format single-source spec, .harness/contracts/ (Claude-Codex exchange format contracts), Fixed English section headings and check item names, Legacy Korean heading aliases in Codex spec-review, Mandatory contract read before generate/check, Spec structure judgment rules (duplicate required section fails check 6), Answer-required questions stop on missing IDs, Catalog load step before first user-facing message (+6 more)

### Community 41 - "5-tier 스킬 체계"
Cohesion: 0.17
Nodes (13): Command-Skill Boundary - 5-tier Skill System (spec), .claude/rules/common/component-boundaries.md (canonical rule), Delegation Pattern: Load <path> and follow its process, meta-skill-creator skill (spec), Anthropic official skill-creator plugin, /harness:learn, meta-skill-creator skill, Progressive Disclosure (3-level skill loading) (+5 more)

### Community 42 - "flow-spec·브레인스토밍"
Cohesion: 0.15
Nodes (14): adapter-* Adapter tier (availability gate + fallback), flow-* Orchestration tier (user-invocable: true), meta-dev-context skill, meta-* Meta tier (direct load), stack-* Stack tier (capabilities discovery), Violation criteria: flow-* defining unit logic directly, wf-* Unit tier, Discovery procedure (Glob -> Read -> AND filter -> return) (+6 more)

### Community 43 - "stack-backend skill (Backend Dev"
Cohesion: 0.20
Nodes (16): stack-backend skill (Backend Development Patterns), Custom Error Classes (AppError, NotFoundError, ConflictError, ValidationError), Fastify Plugin Pattern (authPlugin), Background Jobs & Queues (BullMQ), BaseRepository (MongoDB repository pattern), CacheableBaseRepository (Redis read-through cache), Fastify Error Handler (errorHandler), JWT with Fastify (jwtPlugin) (+8 more)

### Community 44 - "i18n-check 테스트"
Cohesion: 0.18
Nodes (13): catalog(), collectBodies(), componentOf(), countKinds(), expectOnly(), formatCase(), kinds(), pair() (+5 more)

### Community 45 - "DB 마이그레이션"
Cohesion: 0.18
Nodes (8): stack-db-migrations skill, Migration Anti-Patterns, Django Migrations (RunPython, SeparateDatabaseAndState), Drizzle Kit Migration Workflow, golang-migrate Workflow, Kysely Migration Workflow (kysely-ctl, Migrator), Prisma Migrate Workflow, Rollback Strategy and Checklist

### Community 46 - "스펙 문서 계약"
Cohesion: 0.18
Nodes (9): Codex spec-review skill, Answer-required check (spec-review), Re-raise item form (reopens R<n>-<k>), Same-finding rule for rejected rows, spec-review message catalog (en): SPEC_REVIEW_TARGET, spec-review message catalog (ko): SPEC_REVIEW_TARGET, Contract: Spec Document Format, Table cell encoding (escape pipe, single line) (+1 more)

### Community 47 - "Fastify 공통 패턴"
Cohesion: 0.20
Nodes (13): Page Object Model (ItemsPage), Fastify Common Patterns Reference, Content Type Parsers and Multipart Upload, Custom Error Classes (@fastify/error), Express Middleware Compatibility (@fastify/middie), JWT Auth Hook (authPlugin, authenticate), MongoDB Plugin, Repository Pattern (UserRepository) (+5 more)

### Community 48 - "LLM 프로바이더 통합"
Cohesion: 0.15
Nodes (14): createReactAgent() prebuilt, Anthropic Integration (Claude), Claude model table (sonnet-4 / opus-4 / haiku-4-5), Provider error handling (429 rate limit / 401 invalid key), Extended Thinking (thinking.budgetTokens), AWS Bedrock Integration, AWS profile credentials (fromIni), Bedrock model IDs (Claude 3, Titan, Llama 3) (+6 more)

### Community 49 - "add-language-rules 카탈로그"
Cohesion: 0.20
Nodes (14): add-language-rules command message catalog (en), EXISTING_RULES question: skip or overwrite (en), INVALID_LANGUAGE message (en), LANGUAGE question: which language/framework (rust, go, python, custom) (en), RELATED_SKILL message (en), RELOAD_HINT message: re-run /flow-init (en), add-language-rules command message catalog (ko), EXISTING_RULES question: skip or overwrite (ko) (+6 more)

### Community 50 - "statusline·크로스 플랫폼"
Cohesion: 0.19
Nodes (12): Cross-platform support spec, deploy cp fallback path when rsync is absent, .gitattributes *.sh eol=lf policy, macOS merge gate (verification output required in PR body), Platform support matrix (macOS / Windows Git Bash / Linux / WSL), scripts/verify-deploy-parity.sh (rsync vs cp parity check), Worktree feature unsupported on Windows, statusline spec (+4 more)

### Community 51 - "산출물 아카이브"
Cohesion: 0.17
Nodes (12): Archive to docs/_local/done without deletion, code-reviewer agent, Story commit contract (plan Commit field, no amend, no git add -A), .harness/commit-scopes.md, .harness/rules/git-workflow.md (message content policy), implementation-plan.md, Review Adversarial Workflow (/flow-review spec), /flow-review (+4 more)

### Community 52 - "flow-plan 자동 리뷰 루프"
Cohesion: 0.24
Nodes (9): flow-plan skill, flow-plan answer-required check, Plan auto-review loop (config.plan.auto_review, max 3 attempts), Manual fallback when Codex is unavailable, Planner agent delegation with Language line, Plan-review re-entry state table, flow-plan message catalog (en), flow-plan message catalog (ko) (+1 more)

### Community 53 - "워크플로우 대 에이전트"
Cohesion: 0.22
Nodes (9): Annotation.Root state with reducer, StateGraph (LangGraph), Typed interrupts (interrupts config), interrupt() function, Workflows vs Agents, addConditionalEdges, Best practices: start with workflow, limit agent scope, recursion limits, checkpoints, Control flow shapes: sequential / branching / loop / fan-out-fan-in (+1 more)

### Community 54 - "lang.js 통합 테스트"
Cohesion: 0.19
Nodes (8): block(), doc(), expectRun(), FENCE3, FENCE4, LANG_JS, run(), runWithNodeArgs()

### Community 55 - "구현 계획 계약"
Cohesion: 0.23
Nodes (12): doc-updater Language line handling (conversation/docs/commit), planner agent, Per-Story commit message design (Conventional Commits), Component Authoring — load prompt-authoring rule, Known Repository Paths and path discipline, planner Language line handling (conversation/docs/commit), Plan Output Format (harness contract mode vs general planning mode), Planning Process (spec check → requirements → architecture → decomposition → order) (+4 more)

### Community 56 - "프롬프트 작성 규칙·스킬 저작"
Cohesion: 0.18
Nodes (11): `prompt` type Story guidelines (Eval Cases + Acceptance line), prompt-engineer agent, prompt-engineer Language line + message catalog load, Loop control signals (SUCCESS / STAGNATION / MAX_ITER), PROPOSE→EVAL→REFINE cycle (delegated to stack-prompt), Reporting messages (PE_SUCCESS / PE_STAGNATION / PE_MAX_ITER), Calling agent (prompt-engineer) owns loop control and persistence, prompt-engineer Agent Message Catalog (Korean) (+3 more)

### Community 57 - "배포 패턴"
Cohesion: 0.23
Nodes (8): ANTHROPIC_API_KEY Environment Variable, Migration Safety Checklist, stack-deploy Skill (Deployment Patterns), Health Check Endpoint, Kubernetes Probes (liveness, readiness, startup), Multi-Stage Dockerfile (Node.js, Go, Python/Django), Production Readiness Checklist, Development vs Production Multi-Stage Dockerfile

### Community 58 - "Deep Agent 커스터마이징"
Cohesion: 0.23
Nodes (11): Checkpointer Basics (MemorySaver), Store Long-term Memory (InMemoryStore, PostgresStore), Compile Options (checkpointer, interruptBefore/After), React Agent with Memory and Store, Deep Agent Customization Reference, Interrupt Configuration (interruptOn), Deep Agent Middleware (beforeToolCall), StateBackend (ephemeral in-state filesystem) (+3 more)

### Community 59 - "Claude / Claude Code Routing Rul"
Cohesion: 0.21
Nodes (6): Agentic Category Patterns (7), #37 Context Rot on Long Sessions, #35 No Human Review Trigger, #22 No Stop Condition for Agents, Scope Category Patterns (6), #36 Vague First Turn on Opus 4.7

### Community 60 - "TypeScript Patterns rules"
Cohesion: 0.24
Nodes (10): Vitest basic pattern (Arrange-Act-Assert), TypeScript Patterns rules, Type guards, Zod schema patterns (runtime validation + type inference), TypeScript Testing Patterns rules, Async tests (rejects.toThrow), Test isolation (beforeEach / afterEach clearAllMocks), Type-safe mocks (vi.fn, vi.mocked) (+2 more)

### Community 61 - "harness-audit 스크립트"
Cohesion: 0.30
Nodes (11): CATEGORIES, countFiles(), exists(), getChecks(), main(), normalizeScope(), parseArgs(), printText() (+3 more)

### Community 62 - "dev-context.js CLI 코드"
Cohesion: 0.18
Nodes (7): args, coerceConfigValue(), die(), __dirname, FORBIDDEN_CONFIG_SEGMENTS, PROTECTED_FIELDS, VALID_TRANSITIONS

### Community 63 - "토픽 라이프사이클 스펙"
Cohesion: 0.31
Nodes (11): adapter-codex-review skill spec, Codex session detection spec, dev-context global config section spec, /flow-init language block generation and write safeguards spec, Hook Command Paths spec, Language resolution (lang.js) spec, Message catalogs spec, docs/specs index (+3 more)

### Community 65 - "Claude API 패턴"
Cohesion: 0.24
Nodes (8): stack-claude-api Skill (Claude API Patterns), Batches API, Extended Thinking (budget_tokens), Messages API (Python and TypeScript SDK), Prompt Caching (cache_control ephemeral), Claude Vision (image input), Complete StateGraph Agent Example, StateGraph Custom Workflow Quick Reference

### Community 66 - "LangChain 레퍼런스 색인"
Cohesion: 0.20
Nodes (11): Claude Streaming Responses, LangChain/LangGraph Reference Index, Topic-Based Document Routing, React Agent Reference, React Agent Streaming, Deep Agents Overview Reference, Deep Agent Built-in Tools (read_file, write_file, edit_file, ls, bash), stack-langchain Skill (LangChain/LangGraph TypeScript) (+3 more)

### Community 67 - "Docker 패턴"
Cohesion: 0.20
Nodes (8): Docker Best Practices, stack-docker Skill (Docker Patterns), Docker Compose Local Development Stack (app, db, redis, mailpit), Container Security (non-root, cap_drop, read_only), Docker Compose Debugging Commands, .dockerignore, Compose Override Files (override.yml, prod.yml), Production Checkpointers (PostgresSaver, SqliteSaver)

### Community 68 - "Fastify 퀵 레퍼런스"
Cohesion: 0.18
Nodes (11): Fastify Quick Reference, Fastify Error Codes, Hooks Lifecycle and Hook Signatures, FastifyReply Object, FastifyRequest Object, Route Options, JSON Schema Validation, Server Instance Methods (+3 more)

### Community 69 - "프론트엔드 패턴"
Cohesion: 0.22
Nodes (11): stack-frontend Skill (Frontend Development Patterns), Accessibility (keyboard navigation, focus management), Code Splitting & Lazy Loading, Composition Over Inheritance (Card), Compound Components (Tabs), Context + Reducer State Management (MarketProvider), Custom Hooks (useToggle, useQuery, useDebounce), Framer Motion Animations (+3 more)

### Community 70 - "Codex spec-review"
Cohesion: 0.31
Nodes (8): spec-review References: Rules and Inputs, Anchor Check Command (node -e scan of ### Anchor R<n>-<k> blocks), Decision ID R<n>-<k>, Decision Record (spec-decisions.md) and Previous Report, Expected dev-context.json Topic Shape, Suggested Evidence Sources, Spec Review Report Path (spec-review-<yymmddhhmmss>.md), Spec Path Resolution Priority (explicit argument > dev-context auto-resolution > user prompt)

### Community 71 - "스펙 결정 기록 계약"
Cohesion: 0.35
Nodes (9): Contract: Spec Decisions Record, Early warning line (none | count | lines -> rework | continue | stop), Line counting method, Decision record parsing rules (line scan, fences, structure tokens), Report counting (header Decision, Required Fixes count), Reset section (new lines baseline after rework), Round (one NOT READY report, decision rows R<n>-<k>), Contract: Spec Review Report (+1 more)

### Community 72 - "testing rule"
Cohesion: 0.27
Nodes (8): Feature implementation workflow, testing rule, Minimum coverage 80%, Required test types (unit, integration, E2E), Test failure troubleshooting, Test file patterns (co-located unit, tests/integration, tests/e2e), Coverage configuration (v8, 80% thresholds), External module mock (vi.mock)

### Community 73 - "딥리서치 어댑터 탐색"
Cohesion: 0.27
Nodes (10): skill-registry (capability-based skill discovery), adapter-deep-research skill spec, adapter-deep-research skill, Adapter discovery via [search-adapter] tag, adapter-exa skill, adapter-firecrawl skill, Deep-read with representative adapter priority, ECC original deep-research skill (MCP-based) (+2 more)

### Community 74 - "배포 스크립트 테스트"
Cohesion: 0.38
Nodes (9): explain_called(), fail(), has_notice(), make_no_block_dir(), make_node_bin(), pass(), rc_of(), run_deploy() (+1 more)

### Community 75 - "E2E 테스트 패턴"
Cohesion: 0.24
Nodes (8): GitHub Actions CI/CD Pipeline (test, build, deploy), stack-e2e-testing Skill (Playwright E2E Patterns), Artifact Management (screenshots, traces, video), E2E CI/CD Integration (GitHub Actions), Playwright Configuration (playwright.config.ts), E2E Test File Organization, E2E Test Report Template, Wallet / Web3 Testing (mock window.ethereum)

### Community 76 - "LangGraph 영속성·내구 실행"
Cohesion: 0.27
Nodes (9): Durable Execution Reference, executeWithRetry Production Pattern, Long-Running Workflows, Timeout Handling, Persistence Reference, Checkpoint Operations (getState, history, updateState, resume), Error Recovery via Checkpoint, Store Namespace Patterns (+1 more)

### Community 77 - "Human-in-the-Loop"
Cohesion: 0.29
Nodes (10): humanInTheLoopMiddleware, Human-in-the-Loop Pattern, Command({ resume }) to continue after interrupt, Decision types: approve / edit / reject, interruptBefore: [tools], Multiple tool-call decisions (actionRequests), Per-tool interruptOn configuration, Streaming with interrupts (__interrupt__ in updates) (+2 more)

### Community 78 - "Next.js·Turbopack"
Cohesion: 0.24
Nodes (9): stack-nextjs Skill, Next.js best practices (recent 16.x, App Router, server components), Experimental Bundle Analyzer (Next.js 16.1+), capabilities: [language-patterns, typescript, nextjs], next dev / next build / next start, ECC origin skill nextjs-turbopack, Turbopack file-system caching (.next), Webpack legacy dev mode (--webpack) (+1 more)

### Community 79 - "Authoring Patterns (stack-prompt"
Cohesion: 0.24
Nodes (6): Authoring Patterns (stack-prompt PROPOSE guide), Research Insights 2025-2026 (5 items), stack-prompt Reference Sources (attribution), prompt-master v1.6.0 (MIT, nidhinjs), Research Report: enhance prompt eval from prompt-master (2026-04-29), PROPOSE: prompt draft authoring procedure

### Community 80 - "PROPOSE -> EVAL -> REFINE cycle"
Cohesion: 0.36
Nodes (8): direct eval strategy (Expected match), Eval Case reading and pass thresholds, judge eval strategy (Claude-as-judge VERDICT ACCEPT/REJECT), pass_count metric, rubric eval strategy (CoT before verdict, SCORE: N), Stagnation signal (2 consecutive iterations without pass_count increase), Success report format, Termination signals: SUCCESS / MAX_ITER / STAGNATION

### Community 81 - "harness:learn 카탈로그"
Cohesion: 0.29
Nodes (10): harness:learn command message catalog (en), LEARN_TITLE message (en), NEW_SKILLS_TITLE message (en), SAVE_LOCATION message: .claude/skills/learned/ (en), SKILL_LINE message (en), harness:learn command message catalog (ko), LEARN_TITLE message (ko), NEW_SKILLS_TITLE message (ko) (+2 more)

### Community 82 - "deploy-manifest 헬퍼"
Cohesion: 0.33
Nodes (8): cmdListSrc(), cmdReadFiles(), cmdStripGitignoreBlock(), cmdWrite(), die(), { opts, positional }, SUBCOMMANDS, warn()

### Community 83 - "Codex 스킬·Eval 스키마"
Cohesion: 0.31
Nodes (9): Eval Case schema + Acceptance N/M, .harness/contracts/implementation-plan.md contract, plan-review validation rules for prompt type, adapter-codex-review skill, plan:confirmed is owned by Codex plan-review, Codex plan-review skill, spec-review blocking criteria B1-B5, Codex spec-review skill (+1 more)

### Community 84 - "dev-context 테스트"
Cohesion: 0.25
Nodes (4): __dirname, execFileAsync, runExpectFail(), SCRIPT

### Community 85 - "prettier-format 훅"
Cohesion: 0.33
Nodes (6): buildPrettierInvocation(), hasPrettierConfig(), isSupportedFile(), main(), resolveCwd(), SUPPORTED_EXTENSIONS

### Community 86 - "flow-docs skill"
Cohesion: 0.31
Nodes (7): doc-updater agent, doc-updater invocation from /flow-docs (full-rewrite path), Documentation writing principles (concise, accurate, practical, current), flow-docs skill, Identify docs/specs/ update candidates (mixed report+question block), flow-docs message catalog (en), flow-docs message catalog (ko)

### Community 87 - "체크포인트·컴팩션"
Cohesion: 0.33
Nodes (7): /flow-checkpoint skill, .claude/checkpoints.log (gitignored local checkpoint log), checkpoint create (validate name, quality check, log, optional commit/stash), checkpoint list / clear (keep last 5), checkpoint verify (git diff against recorded SHA), flow-checkpoint message catalog (en), flow-checkpoint message catalog (ko)

### Community 88 - "Fastify 스킬"
Cohesion: 0.22
Nodes (9): Basic Plugin Structure (fp, skip encapsulation), Graceful Shutdown Pattern, TypeBox Type Provider Pattern, stack-fastify Skill (Fastify Backend Implementation Guide), Context7 MCP Documentation Lookup, Fastify Graceful Shutdown, Fastify Plugin Pattern (fastify-plugin), Route with Validation (TypeBox Type Provider) (+1 more)

### Community 89 - "커밋 스코프·계약 문서"
Cohesion: 0.28
Nodes (7): Scope parser regex on first table column, Contract: Review Report, Resolution algorithm (SAVED_SHA, fixed vs deferred), Reviewers table (code-reviewer, security-reviewer, adversarial-review), Adversarial review skip reasons, code-reviewer agent message catalog (en), COMMIT_EXPOSURE_WARNING (workflow exposure in Commit field)

### Community 90 - "deploy-manifest 테스트"
Cohesion: 0.32
Nodes (5): __dirname, run(), runExpectFail(), runRaw(), SCRIPT

### Community 91 - "undeploy 스크립트"
Cohesion: 0.50
Nodes (7): backup_file(), die(), info(), make_absolute_path(), resolve_script_dir(), undeploy-harness.sh script, usage()

### Community 92 - "LangChain 도구 정의"
Cohesion: 0.39
Nodes (8): save_preference / get_preference store tools, Tool Definition, Tool best practices: clear descriptions, .describe(), error messages, idempotent, DynamicStructuredTool, tool() with Zod schema, Tool config access (configurable, store), Tool streaming progress (config.writer), Structured output best practices (.describe(), constraints, defaults)

### Community 93 - "LangChain 미들웨어"
Cohesion: 0.36
Nodes (7): Middleware Overview, Built-in middleware: rateLimit / cache / validation, Custom middleware: content filter / metrics / retry / logging, Guardrails middleware pattern (input/output harmful-content checks), Middleware chain execution order, Middleware types: beforeModel / afterModel / beforeToolCall / afterToolCall, Tool permission middleware (beforeToolCall block)

### Community 94 - "wf-brainstorming skill"
Cohesion: 0.32
Nodes (6): wf-brainstorming skill, Completion Signal (caller saves file), Incremental Section Validation (200-300 words), wf-brainstorming Message Catalog (en), BRAINSTORM_DONE message, wf-brainstorming Message Catalog (ko)

### Community 95 - ".harness/ README (shared Claude "
Cohesion: 0.36
Nodes (5): Commit scope table (agent, skill, command, rule, hook, script, contract, template, docs, harness), .harness/ README (shared Claude + Codex infrastructure), lang.js language resolution CLI (conversation/docs/commit), pr-body.md PR body template, templates/ placeholder-instantiated documents

### Community 96 - "suggest-compact 훅"
Cohesion: 0.43
Nodes (5): getCounterFile(), getSessionId(), main(), readCount(), THRESHOLD

### Community 97 - "meta-skill-creator skill"
Cohesion: 0.48
Nodes (5): meta-skill-creator skill, Anthropic official skill-creator plugin, Eval Loop Concept (with-skill vs baseline, triggering accuracy), Skill Creation Process (6 steps), Writing Effective Descriptions (triggering mechanism)

### Community 98 - "flow-impl 카탈로그"
Cohesion: 0.33
Nodes (7): flow-impl message catalog (ko), BATCH_RESUME question (resume or reset unfinished batch), Batch stop reasons (BATCH_REASON_*), Story commit confirmation (COMMIT_CONFIRM_*, y/n/skip), flow-impl GATE_FAILED (requires plan:confirmed or impl:in-progress), Pre-work Story briefing messages (BRIEFING_*), Unchecked Task gate question (report missing vs not done)

### Community 99 - "React Agent·수퍼바이저"
Cohesion: 0.33
Nodes (6): Claude Agent SDK (multi-step tool loop), Claude Tool Use, createReactAgent Prebuilt Agent, Supervisor Pattern (createSupervisor), Deep Agent Subagents, React Agent Quick Reference (createReactAgent)

### Community 100 - "컨텍스트 엔지니어링"
Cohesion: 0.33
Nodes (7): Context Engineering Reference, RAG Context (chunk size, reranking), Selective Loading (embedding similarity), Sliding Window, Summarization / trimMessages, Tool Output Management (truncate, summarize), Deep Agent Custom Tools

### Community 101 - "서브그래프 패턴"
Cohesion: 0.29
Nodes (7): Subgraphs Pattern, Nested subgraphs, Shared state keys between parent and subgraph, Subgraph state mapping (parent <-> subgraph), Streaming from subgraphs (subgraphs: true), Subgraph with its own checkpointer, Stream from subgraphs (subgraphs: true)

### Community 102 - "Diagnostic Patterns (stack-promp"
Cohesion: 0.33
Nodes (7): Diagnostic Patterns (stack-prompt REFINE catalog), Context Category Patterns (6), Format Category Patterns (4), Memory Block (restated prior decisions/stack), Reasoning Category Patterns (5), Task Category Patterns (6), REFINE: failure pattern classification and fix strategies

### Community 103 - "prompt-engineer 카탈로그"
Cohesion: 0.62
Nodes (7): prompt-engineer agent message catalog (en), Maximum 5 iterations limit, pass_count metric, PE_MAX_ITER message (en), PE_STAGNATION message (en), PE_SUCCESS message (en), PROPOSE→EVAL→REFINE cycle

### Community 104 - "statusline 테스트"
Cohesion: 0.57
Nodes (6): add_python_broken(), add_python_ok(), add_wrapper(), new_bin(), run_case(), status-line.test.sh script

### Community 105 - "docs/README.md (docs directory g"
Cohesion: 0.47
Nodes (6): docs/README.md (docs directory guide), docs/_local — git-ignored per-topic work artifacts (backlog/active/done), docs/notes — temporary issue/idea memos (expiring), docs/research — external reference analysis (expiring), docs/specs — permanent design contracts and behavior specs, Handling by document type (specs/, CLAUDE.md, README.md)

### Community 106 - "StateGraph 기초"
Cohesion: 0.33
Nodes (5): State Optimization (selective state, pruning), Graph Basics (StateGraph) Reference, Graph Nodes, Recursion Limit, State Definition (Annotation, Zod, MessagesAnnotation)

### Community 107 - "flow-worktree Teardown subcomman"
Cohesion: 0.40
Nodes (4): Branch merge check and safe branch deletion (T3, T5), Teardown completion gate (done archive check, T2), flow-worktree Teardown subcommand (T1-T8), teardown.sh script

### Community 108 - "Spec review checklist template ("
Cohesion: 0.60
Nodes (4): Spec review checklist template (8 checks), Review-required sections, Structure rules (duplicate / mixed-form sections), Spec required sections and optional section 3 by topic type

### Community 109 - "Global Error Handler"
Cohesion: 0.67
Nodes (3): Global Error Handler, Fastify setErrorHandler, Error Boundary Pattern

### Community 110 - "eval-harness Codex skill message"
Cohesion: 0.67
Nodes (3): eval-harness Codex skill message catalog (ko), Eval baseline.json (lastPass, gitSHA), Eval case file .claude/evals/<skill>.md

### Community 111 - "Prompt Story Eval Case validatio"
Cohesion: 1.00
Nodes (3): Prompt Story Eval Case validation, Acceptance: N/M eval line, Prompt Task Eval Schema (direct / rubric / judge)

## Ambiguous Edges - Review These
- `Background Jobs & Queues (BullMQ)` → `Structured Logging (Logger)`  [AMBIGUOUS]
  src/.claude/skills/stack-backend/SKILL.md · relation: conceptually_related_to
- `eval-harness Codex skill message catalog (ko)` → `plan-review message catalog (en): REVIEW_TARGET_CONFIRM`  [AMBIGUOUS]
  src/.codex/skills/eval-harness/templates/messages.ko.md · relation: semantically_similar_to
- `Command-by-Command Invocation Map` → `Development Workflow rule`  [AMBIGUOUS]
  src/.claude/skills/meta-dev-context/SKILL.md · relation: conceptually_related_to
- `Non-Goals (no internal loop, no auto-edit, only spec-review/plan-review)` → `Codex detection logic single source of truth (detect-and-cache.js)`  [AMBIGUOUS]
  src/.claude/skills/adapter-codex-review/SKILL.md · relation: conceptually_related_to

## Knowledge Gaps
- **227 isolated node(s):** `Removal of the 5-rule graphify section from CLAUDE.md / AGENTS.md`, `.claude/evals/baseline.json baseline snapshot`, `Eval trust model (no secrets in shell, env -i isolation)`, `eval-harness (spec)`, `Format Category Patterns (4)` (+222 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 378 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Component Boundaries: 5-tier Skill System` connect `컴포넌트 경계·메시지 카탈로그` to `lang.js 언어 결정 코어`, `meta-skill-creator skill`, `검색 어댑터·딥리서치`, `Harness Guide (src/.harness/harn`, `worktree 프로비저닝`, `개발 워크플로우 흐름`, `검증·에이전트 디버그`, `dev-context·Codex 리뷰 어댑터`, `flow-plan 자동 리뷰 루프`, `adapter-codex-review skill`, `체크포인트·컴팩션`, `프롬프트 작성 규칙·스킬 저작`, `flow-docs skill`, `flow-spec 리뷰 반영`, `flow-pr·Git 설정`, `wf-brainstorming skill`, `에이전트 조율 규칙`?**
  _High betweenness centrality (0.172) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `Component Boundaries: 5-tier Skill System` (e.g. with `Answer-required check (grep catalog IDs before asking)` and `adapter-dependency-analysis skill`) actually correct?**
  _`Component Boundaries: 5-tier Skill System` has 7 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Removal of the 5-rule graphify section from CLAUDE.md / AGENTS.md`, `.claude/evals/baseline.json baseline snapshot`, `Eval trust model (no secrets in shell, env -i isolation)` to the rest of the system?**
  _227 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lang.js 언어 결정 코어` be split into smaller, more focused modules?**
  _Cohesion score 0.06 - nodes in this community are weakly interconnected._
- **Why does `stack-postgres skill` connect `Postgres·DB 리뷰` to `검색 어댑터·딥리서치`, `LangChain 퀵스타트·메모리`, `stack-backend skill (Backend Dev`, `DB 마이그레이션`, `컴포넌트 경계·메시지 카탈로그`, `Next.js·Turbopack`?**
  _High betweenness centrality (0.143) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `Background Jobs & Queues (BullMQ)` and `Structured Logging (Logger)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `eval-harness Codex skill message catalog (ko)` and `plan-review message catalog (en): REVIEW_TARGET_CONFIRM`?**
  _Edge tagged AMBIGUOUS (relation: semantically_similar_to) - confidence is low._