# Graph Report - yoshi-saddle  (2026-12-01)

## Corpus Check
- 299 files · ~238,481 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 4, .log 2)

## Summary
- 2291 nodes · 4769 edges · 126 communities (115 shown, 11 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 591 edges (avg confidence: 0.88)
- Token cost: 755,031 input · 0 output

## Community Hubs (Navigation)
- lang.js 언어 결정 코어
- review-guard-fixture.js
- 검색 어댑터·딥리서치
- i18n-check 정적 검사
- 훅 스크립트·Codex 감지
- Diagnostic Patterns (stack-promp
- deploy-harness 배포 스크립트
- planner·Story 타입
- review-guard-lib.js
- Run Review steps R1–R10
- review-guard.js
- 훅 테스트·경로 검증
- 개발 워크플로우 흐름
- flow-spec 리뷰 반영
- adapter-review-cli skill (one re
- detect-and-cache.js (shared dete
- flow-impl skill
- LangChain 레퍼런스 색인
- 5-tier 스킬 체계
- Postgres·DB 리뷰
- lang.js 테스트 픽스처
- flow-init·lang.js 서브커맨드
- flow 커맨드 파이프라인
- Story 커밋·자동 리뷰
- /flow-spec
- 메시지 카탈로그·i18n 검사
- spec-review skill (review engine
- 배포 패리티 검증
- 컴포넌트 경계·메시지 카탈로그
- LangChain v1 마이그레이션
- .harness/contracts/ (Claude-Code
- 검증 게이트·빌드 오류
- Prompt Authoring rule (Opus 4.7)
- flow-plan 자동 리뷰 루프
- Docker 패턴
- LangChain 모델 통합
- CLAUDE.md·AGENTS.md 구조
- Eval 주도 프롬프트 사이클
- 프롬프트 작성 규칙·스킬 저작
- review-guard-git.js
- snapshot()
- dev-context·Codex 리뷰 어댑터
- Git 워크플로우·테스트 규칙
- LangChain 퀵스타트·메모리
- testing rule
- docs/specs index
- 구현 계획 계약
- Harness Guide (src/.harness/harn
- Review Reflection procedure (NOT
- DB 마이그레이션
- 장기 메모리·Deep Agent 저장소
- flow-init Message Catalog (Korea
- 어댑터 계약·skill-registry
- dev-context 테스트
- Plan Review Checklist Template
- flow-init skill
- 커밋 스코프·계약 문서
- stack-backend skill (Backend Dev
- i18n-check 테스트
- plan-review SKILL.md (review eng
- Contract: Spec Review Report
- 백엔드·코딩 스타일 패턴
- tryOr()
- GuardError
- scripts/deploy-harness.sh deploy
- security-reviewer agent
- Component Boundaries: 5-tier Ski
- 체크포인트·컴팩션
- worktree 프로비저닝
- Fastify 공통 패턴
- LLM 프로바이더 통합
- deploy-manifest.js helper (list-
- 에이전트 조율 규칙
- Python·코딩 표준 스킬
- flow-init Message Catalog (Engli
- 워크플로우 대 에이전트
- lang.js 통합 테스트
- 배포 스크립트 테스트
- flow-pr·Git 설정
- Deep Agent 커스터마이징
- .harness/ README (shared Claude 
- add-language-rules 카탈로그
- harness-audit 스크립트
- detect-and-cache.test.js
- dev-context.js CLI 코드
- 딥리서치 어댑터 탐색
- 스펙 문서 계약
- Claude API 패턴
- LangGraph 고급 패턴
- Fastify 퀵 레퍼런스
- 프론트엔드 패턴
- stack-python-test Skill (Python 
- 스펙 결정 기록 계약
- docs/README.md (docs directory g
- E2E 테스트 패턴
- LangGraph 영속성·내구 실행
- Human-in-the-Loop
- stack-python Skill (Python Devel
- harness:learn 카탈로그
- deploy-manifest 헬퍼
- 훅 인프라·경로 검증
- eval-harness SKILL.md (review en
- Fastify 스킬
- 컨텍스트 엔지니어링
- wf-coding-standards Skill (Basel
- graphify Usage Guide
- undeploy 스크립트
- LangChain 도구 정의
- LangChain 미들웨어
- flow-impl 카탈로그
- 서브그래프 패턴
- statusline 테스트
- readVerifiedRecord()
- 검증·에이전트 디버그
- codex:setup command message cata
- Step 5 docs.sourceFilter auto-de
- Harness audit 7 scoring categori
- Global Error Handler
- git-push-review.js
- harness-optimizer agent message 
- harness-optimizer agent message 
- .claude/scripts/package.json
- .harness/scripts/package.json
- flow-impl Story 실행
- TaskUpdate Trigger Points (in_pr

## God Nodes (most connected - your core abstractions)
1. `flow-spec skill` - 43 edges
2. `dev-context.js (topic lifecycle state CLI)` - 40 edges
3. `flow-plan skill` - 40 edges
4. `lang.js (language resolver CLI)` - 37 edges
5. `Component Boundaries: 5-tier Skill System` - 35 edges
6. `flow-impl skill` - 35 edges
7. `GuardError` - 27 edges
8. `flow-review skill` - 27 edges
9. `flow-pr skill` - 26 edges
10. `flow-docs skill` - 24 edges

## Surprising Connections (you probably didn't know these)
- `src/ → root self-sync via deploy-harness.sh without arguments` --semantically_similar_to--> `Root .claude/.harness/.agents as self-synced copies of src/`  [INFERRED] [semantically similar]
  docs/specs/graphify-integration.md → README.md
- `Deploying the harness to a new project` --semantically_similar_to--> `deploy-harness external mode (src -> target project)`  [INFERRED] [semantically similar]
  README.md → docs/specs/infrastructure/src-layout.md
- `Report naming rule (reserved timestamps + 1 second)` --semantically_similar_to--> `Report naming (reserved-name rule, timestamp + 1 second)`  [INFERRED] [semantically similar]
  docs/specs/review-engine.md → src/.agents/skills/plan-review/SKILL.md
- `Guarantee scope and residual risks of automatic review` --semantically_similar_to--> `Automatic review guarantee scope (measured boundaries, residual risks)`  [INFERRED] [semantically similar]
  docs/specs/review-engine.md → src/AGENTS.md
- `baseline.json update rule (atomic jq tmp + mv)` --semantically_similar_to--> `Atomic write (tmp then rename)`  [INFERRED] [semantically similar]
  src/.agents/skills/eval-harness/SKILL.md → docs/specs/topic-lifecycle.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Gated /flow-* command chain over the topic state machine** — docs_specs_workflows_spec_flow_spec, docs_specs_workflows_plan_flow_plan, docs_specs_workflows_impl_flow_impl, docs_specs_workflows_review_flow_review, docs_specs_workflows_docs_flow_docs, docs_specs_workflows_pr_flow_pr, docs_specs_workflows_done_flow_done, docs_specs_topic_lifecycle_command_gates [EXTRACTED 1.00]
- **flow-impl per-Story execution pipeline** — src__claude_skills_flow_impl_skill_gate_transition, src__claude_skills_flow_impl_skill_pre_work_briefing, src__claude_skills_flow_impl_skill_taskcreate_batch, src__claude_skills_flow_impl_skill_agent_by_story_type, src__claude_skills_flow_impl_skill_code_review_and_simplify, src__claude_skills_flow_impl_skill_criteria_verification, src__claude_skills_flow_impl_skill_execute_commit, src__claude_skills_flow_impl_skill_sync_checkboxes_from_tasks, src__claude_skills_flow_impl_skill_batch_loop_decision, src__claude_skills_flow_impl_skill_terminal_briefing [EXTRACTED 1.00]
- **flow-worktree teardown safety flow (done gate, merge check, sync-back, dev-context reconciliation)** — src__claude_skills_flow_worktree_skill_teardown, src__claude_skills_flow_worktree_skill_completion_gate, src__claude_skills_flow_worktree_skill_branch_merge_check, src__claude_skills_flow_worktree_skill_main_dev_context_reconciliation, src__claude_skills_flow_worktree_skill_operating_rule [EXTRACTED 1.00]
- **Harness Producer-Consumer contract set** — src__harness_contracts_plan_review, src__harness_contracts_review_report, src__harness_contracts_spec_decisions, src__harness_contracts_spec_review, src__harness_contracts_spec [EXTRACTED 1.00]
- **JS/TS Dependency Analysis Toolchain feeding refactor-cleaner** — src__claude_skills_stack_knip_skill, src__claude_skills_stack_dependency_cruiser_skill, src__claude_skills_stack_knip_skill_refactor_cleaner_delegation, src__claude_skills_stack_dependency_cruiser_skill_refactor_cleaner_delegation [EXTRACTED 1.00]
- **Skills implementing the standard message-catalog load step and missing-message diagnostics** — src__claude_skills_adapter_deep_research_skill, src__claude_skills_adapter_exa_skill, src__claude_skills_adapter_firecrawl_skill, src__claude_skills_flow_checkpoint_skill, src__claude_skills_flow_docs_skill, src__claude_skills_flow_done_skill, src__claude_skills_flow_impl_skill [EXTRACTED 1.00]
- **Skills sharing the standard message-catalog load step (lang.js resolve + ko/en catalogs + Failure Policy)** — src__claude_skills_flow_worktree_skill, src__claude_skills_meta_dev_context_skill, src__claude_skills_skill_registry_skill [EXTRACTED 1.00]
- **Meta components that explicitly load prompt-authoring.md** — docs_specs_prompt_authoring_guide_prompt_authoring_md, docs_specs_meta_skill_creator_meta_skill_creator, docs_specs_planner_progress_tracking_planner_agent, docs_specs_prompt_eval_workflow_prompt_engineer_agent [EXTRACTED 1.00]
- **Prompt eval strategies feeding pass_count and termination signals** — src__claude_skills_stack_prompt_skill_direct_strategy, src__claude_skills_stack_prompt_skill_rubric_strategy, src__claude_skills_stack_prompt_skill_judge_strategy, src__claude_skills_stack_prompt_skill_pass_count, src__claude_skills_stack_prompt_skill_stagnation_signal, src__claude_skills_stack_prompt_skill_termination_signals [EXTRACTED 1.00]
- **Verified review run pipeline (snapshot → engine → verify → publish/reject → select)** — docs_specs_review_engine_adapter_review_cli, docs_specs_review_engine_snapshot, docs_specs_review_engine_run_record, docs_specs_review_engine_verify, docs_specs_review_engine_publish, docs_specs_review_engine_reject_recover, docs_specs_review_engine_select [EXTRACTED 1.00]
- **Search-adapter contract and its implementers/consumers** — docs_specs_meta_skill_registry_search_adapter_contract, docs_specs_meta_skill_registry_skill_registry, docs_specs_search_adapters_exa_adapter_exa, docs_specs_search_adapters_firecrawl_adapter_firecrawl, docs_specs_workflows_spec_adapter_deep_research [EXTRACTED 1.00]
- **NOT READY spec review reflection flow (early warning, classify, approve, record, reflect)** — src__claude_skills_flow_spec_references_review_reflection_process_decision_table, src__claude_skills_flow_spec_references_review_reflection_early_warning, src__claude_skills_flow_spec_references_review_reflection_classify_fixes, src__claude_skills_flow_spec_references_review_reflection_reject_approval, src__claude_skills_flow_spec_references_review_reflection_w2_record, src__claude_skills_flow_spec_references_review_reflection_w3_reflect, src__claude_skills_flow_spec_references_review_reflection_state_command [EXTRACTED 1.00]
- **Sequential Verification Gate Pipeline** — src__claude_skills_wf_verification_skill_gate_build, src__claude_skills_wf_verification_skill_gate_type_check, src__claude_skills_wf_verification_skill_gate_lint, src__claude_skills_wf_verification_skill_gate_test, src__claude_skills_wf_verification_skill_gate_security [EXTRACTED 1.00]
- **Zero-Downtime Release Practices (deploy strategy + backward-compatible migrations)** — src__claude_skills_stack_deploy_skill_rolling_deployment, src__claude_skills_stack_deploy_skill_blue_green_deployment, src__claude_skills_stack_deploy_skill_canary_deployment, src__claude_skills_stack_deploy_skill_rollback_strategy, src__claude_skills_stack_db_migrations_skill_expand_contract_pattern, src__claude_skills_stack_db_migrations_skill_create_index_concurrently [INFERRED 0.75]
- **Validation of external input at boundaries** — src__harness_rules_coding_style_input_validation, src__harness_rules_coding_style_environment_variables, src__harness_rules_typescript_patterns_zod_schema_patterns, src__harness_rules_typescript_patterns_type_guards, src__harness_rules_security_pre_commit_checklist [INFERRED 0.85]
- **Chat model provider integrations sharing invoke/stream/bindTools interface** — src__claude_skills_stack_langchain_references_integrations_anthropic_chatanthropic, src__claude_skills_stack_langchain_references_integrations_openai_chatopenai, src__claude_skills_stack_langchain_references_integrations_azure_azurechatopenai, src__claude_skills_stack_langchain_references_integrations_bedrock_chatbedrock, src__claude_skills_stack_langchain_references_integrations_google_chatgooglegenerativeai [INFERRED 0.85]
- **Commit and PR message hygiene** — src__harness_rules_git_workflow_commit_message_format, src__harness_rules_git_workflow_workflow_exposure_policy, src__harness_i18n_ko_agents_code_reviewer_commit_exposure_warning, src__harness_templates_pr_body_no_workflow_tools_note, src__harness_rules_security_shell_injection_defense [INFERRED 0.85]
- **v0 hooks to v1 middleware migration** — src__claude_skills_stack_langchain_references_getting_started_quickstart_createreactagent, src__claude_skills_stack_langchain_references_migration_langchain_v1_createagent, src__claude_skills_stack_langchain_references_migration_langchain_v1_pre_model_hook, src__claude_skills_stack_langchain_references_migration_langchain_v1_post_model_hook, src__claude_skills_stack_langchain_references_migration_langchain_v1_createmiddleware, src__claude_skills_stack_langchain_references_middleware_overview_middleware_types, src__claude_skills_stack_langchain_references_migration_langgraph_v1_createreactagent_deprecation [INFERRED 0.85]
- **LangGraph Checkpoint-Based Persistence and Recovery** — src__claude_skills_stack_langchain_references_advanced_persistence_checkpointer_basics, src__claude_skills_stack_langchain_references_advanced_persistence_checkpoint_operations, src__claude_skills_stack_langchain_references_advanced_durable_execution_automatic_recovery, src__claude_skills_stack_langchain_references_advanced_durable_execution_executewithretry, src__claude_skills_stack_langchain_references_agents_graph_basics_compile_options, src__claude_skills_stack_langchain_references_agents_react_agent_with_memory [INFERRED 0.85]
- **Language resolution and message localization stack** — docs_specs_language_resolution_lang_js, docs_specs_language_resolution_language_block, docs_specs_flow_init_language_block_flow_init, docs_specs_message_catalogs_message_catalog, docs_specs_message_catalogs_language_line_delegation, docs_specs_message_catalogs_i18n_check_js [INFERRED 0.85]
- **Trust boundaries on LLM-generated and external content** — src__claude_skills_flow_plan_skill_trust_boundary, src__claude_skills_flow_spec_skill_trust_boundary, src__claude_skills_flow_spec_references_review_reflection_trust_boundary [INFERRED 0.85]
- **Opus 4.7 Literal-Interpretation Prompt Guidance** — src__claude_skills_stack_prompt_reference_authoring_patterns_literal_interpretation, src__claude_skills_stack_prompt_reference_authoring_patterns_hedge_removal, src__claude_skills_stack_prompt_reference_authoring_patterns_anti_laziness_scaffolding, src__claude_skills_stack_prompt_reference_authoring_patterns_template_m, src__claude_skills_stack_prompt_reference_diagnostic_patterns_vague_first_turn_on_opus_4_7 [INFERRED 0.85]
- **Verified review round pipeline (adapter → engine/doc-reviewer → review skill → guard verify/publish)** — src__claude_skills_adapter_review_cli_skill_run_review, src__claude_skills_adapter_review_cli_skill_r4_snapshot, src__claude_skills_adapter_review_cli_skill_r6_engine_call, src__claude_skills_adapter_review_cli_skill_claude_engine_delegation, src__claude_agents_doc_reviewer, src__agents_skills_spec_review_skill, src__agents_skills_spec_review_skill_run_mode, src__claude_skills_adapter_review_cli_skill_r8_verify, src__claude_skills_adapter_review_cli_skill_r9_publish_or_reject [INFERRED 0.85]
- **Review round protocol (new round, one report per round, decision reflection)** — src__claude_skills_flow_spec_skill_new_round_actions, src__claude_skills_flow_spec_skill_one_report_per_round, src__claude_skills_flow_spec_skill_auto_review_loop, src__claude_skills_flow_plan_skill_new_round_actions, src__claude_skills_flow_plan_skill_one_report_per_round, src__claude_skills_flow_plan_skill_auto_review_loop, src__claude_skills_flow_plan_skill_reentry_table, src__harness_contracts_plan_review_timestamp_rule, src__harness_contracts_spec_review_timestamp_rule [INFERRED 0.85]
- **Caller-record contract shared by adapter, review skill, and guard** — docs_specs_review_engine_caller_record_mode, docs_specs_review_engine_prompt_template, src__agents_skills_plan_review_skill_run_mode, src__agents_skills_plan_review_skill_report_naming, docs_specs_review_engine_report_naming_rule, docs_specs_workflows_plan_plan_confirmed_codex_owned [INFERRED 0.85]
- **Spec review convergence (blocking codes B1–B5 + decision record + Anchor check)** — src__agents_skills_spec_review_references_checklist_template_blocking_criteria, src__agents_skills_spec_review_skill_apply_decision_record, src__agents_skills_spec_review_references_rules_and_inputs_anchor_check, src__agents_skills_spec_review_skill_required_fixes_item_format, src__agents_skills_spec_review_references_rules_and_inputs_decision_record_and_previous_report [INFERRED 0.85]
- **Task tool progress tracking across planner and implementation agents** — docs_specs_planner_progress_tracking_task_tool, docs_specs_planner_progress_tracking_milestones_p1_p5, docs_specs_wf_task_tracking_wf_task_tracking, docs_specs_wf_task_tracking_step_9_5_sync, docs_specs_workflows_impl_flow_impl [INFERRED 0.85]
- **TypeScript test discipline (TDD, Vitest, 80% coverage)** — src__harness_rules_testing_tdd, src__harness_rules_testing_minimum_coverage_80, src__harness_rules_testing_vitest_basic_pattern, src__harness_rules_testing_mock_principles, src__harness_rules_typescript_testing_coverage_configuration, src__harness_rules_typescript_testing_test_isolation [INFERRED 0.85]
- **Skills Implementing the Message Catalog Load Step** — src__claude_skills_wf_agent_debug_skill, src__claude_skills_wf_brainstorming_skill, src__claude_skills_wf_verification_skill [INFERRED 0.95]
- **Components implementing the standard catalog load step and answer-required check** — src__claude_rules_common_component_boundaries_standard_load_step, src__agents_skills_spec_review_skill_language_and_messages, src__claude_commands_codex_setup_language_and_messages, src__claude_skills_adapter_review_cli_skill_language_and_messages, src__claude_skills_flow_init_skill_catalog_load_and_answer_required_check, src__claude_agents_doc_reviewer_language [INFERRED 0.95]
- **search-adapter contract: discovery, adapters, and standard result schema** — src__claude_skills_adapter_deep_research_skill_adapter_discovery, src__claude_skills_adapter_exa_skill, src__claude_skills_adapter_firecrawl_skill, src__claude_skills_adapter_exa_skill_standard_schema, src__claude_skills_adapter_firecrawl_skill_response_format, src__claude_skills_adapter_deep_research_skill_result_merge_dedup [INFERRED 0.95]

## Communities (126 total, 11 thin omitted)

### Community 0 - "lang.js 언어 결정 코어"
Cohesion: 0.07
Nodes (62): BLOCK_FILES, CANONICAL_VALUES, checkAssembly(), countLines(), expectedPosition(), FLAG_NAMES, inspectLine(), linesInRange() (+54 more)

### Community 1 - "review-guard-fixture.js"
Cohesion: 0.08
Nodes (50): exitCodeFor(), armFilter(), buildReport(), CONTEXT_PATH, defaultHeader(), evilGitDir(), git(), makeGitRepo() (+42 more)

### Community 2 - "검색 어댑터·딥리서치"
Cohesion: 0.06
Nodes (42): EVAL: adapter-exa, EVAL: adapter-firecrawl, adapter-deep-research skill, Output Contract (report template, citation format, file-save policy), Result merge and URL deduplication, adapter-deep-research message catalog (en), adapter-deep-research message catalog (ko), adapter-dependency-analysis skill (+34 more)

### Community 3 - "i18n-check 정적 검사"
Cohesion: 0.07
Nodes (57): residual-allow.json, ALLOW_FIELDS, arrayElementLines(), catalogPath(), check(), checkCatalogPairs(), checkCommonUnused(), checkIdSets() (+49 more)

### Community 4 - "훅 스크립트·Codex 감지"
Cohesion: 0.06
Nodes (39): /codex:setup command (harness wrapper), checkConsoleLog(), getModifiedFiles(), main(), contextPath, buildPrettierInvocation(), hasPrettierConfig(), isSupportedFile() (+31 more)

### Community 5 - "Diagnostic Patterns (stack-promp"
Cohesion: 0.05
Nodes (38): Authoring Patterns (stack-prompt PROPOSE guide), Research Insights 2025-2026 (5 items), Diagnostic Patterns (stack-prompt REFINE catalog), Agentic Category Patterns (7), Context Category Patterns (6), #37 Context Rot on Long Sessions, Format Category Patterns (4), Memory Block (restated prior decisions/stack) (+30 more)

### Community 6 - "deploy-harness 배포 스크립트"
Cohesion: 0.07
Nodes (44): scripts/deploy-harness.sh (deploy / self-sync script), Claude Code development harness (project template), Cross-platform support spec, deploy cp fallback path when rsync is absent, .gitattributes *.sh eol=lf policy, macOS merge gate (verification output required in PR body), Platform support matrix (macOS / Windows Git Bash / Linux / WSL), scripts/verify-deploy-parity.sh (rsync vs cp parity check) (+36 more)

### Community 7 - "planner·Story 타입"
Cohesion: 0.06
Nodes (35): Commit/PR Message Content Policy, code-reviewer agent, Plan **Commit** field, Four forbidden message categories (a-d), .harness/rules/git-workflow.md (policy single source of truth), Grandfathering of pre-policy Commit fields, [WARNING] Workflow exposure in Commit field output format, .harness/templates/pr-body.md (PR body template) (+27 more)

### Community 8 - "review-guard-lib.js"
Cohesion: 0.09
Nodes (38): acceptReport(), assertKind(), baselineTimestamp(), buildRecoverCommand(), CHECK_MARKS, checkChecklist(), checkChecklistItem(), checkDecisionConsistency() (+30 more)

### Community 9 - "Run Review steps R1–R10"
Cohesion: 0.08
Nodes (35): codex exec -s workspace-write invocation, DEV_CONTEXT_PATH working copy for the reviewer, Codex manual review commands, gtimeout / timeout 120s wrapper and --timed-out handling, Topic field reviewBaseline (review round boundary), .harness/review/antigravity-settings.json session profile, Review skill caller-record mode vs manual mode, Failure classes: tamper / switchable / other (+27 more)

### Community 10 - "review-guard.js"
Cohesion: 0.11
Nodes (36): acceptPending(), antigravityStatus(), assertRecordMatches(), cleanupReviewDir(), ENGINES, ensureBaseline(), EXIT_ON_NOT_OK, finishPublish() (+28 more)

### Community 11 - "훅 테스트·경로 검증"
Cohesion: 0.10
Nodes (15): commitInitial(), git(), HOOK, ISOLATED_ENV, HOOK, HOOK, __dirname, run() (+7 more)

### Community 12 - "개발 워크플로우 흐름"
Cohesion: 0.11
Nodes (17): Development Workflow rule, flow-docs skill, Identify docs/specs/ update candidates (mixed report+question block), flow-docs message catalog (en), flow-docs message catalog (ko), flow-done skill, Remove topic from dev-context.json (remove-topic), flow-done message catalog (en) (+9 more)

### Community 13 - "flow-spec 리뷰 반영"
Cohesion: 0.10
Nodes (18): flow-spec skill, spec-decisions.md decision record, flow-topic skill, Current topic status view (active topics + backlog scan), Topic switch (active topics only; backlog needs /flow-plan), flow-topic message catalog (en), flow-topic message catalog (ko), DEPRECATED message: topic registration via /flow-topic <name> (+10 more)

### Community 14 - "adapter-review-cli skill (one re"
Cohesion: 0.10
Nodes (17): adapter-review-cli skill (one review round by config.review.engine, verified publish), adapter-review-cli Message Catalog (English), Engine switch question (ENGINE_SWITCH_Q / HEADER / STOP / CLAUDE) (English), Entry and engine messages (ENTRY_INVALID / ENGINE_INVALID / CLAUDE_MANUAL_MODE / REVIEW_MANUAL_COMMAND) (English), Failure report messages (REVIEW_FAILED_* / GATE_UNAVAILABLE_REASON / CODE_HASH_CHANGED_REASON / DOC_REVIEWER_*) (English), Path check messages (REVIEW_PATH_INVALID / PATH_REASON_*) (English), Publish messages (REVIEW_PUBLISHED / PUBLISH_FAILED / PUBLISH_COLLISION* / PUBLISH_STATE_PENDING / REVIEW_LEFTOVER_RENAMED) (English), Recovery messages (RECOVER_REQUIRED / REJECT_RENAME_FAILED) (English) (+9 more)

### Community 15 - "detect-and-cache.js (shared dete"
Cohesion: 0.11
Nodes (30): Codex review engine spec, adapter-review-cli (codex column of the engine table), Codex availability gate, Review engine session detection spec, Review adapter R3 gate as detection consumer, Antigravity detection (agy --version >= 1.5.18, agy models), config.codex / config.antigravity cache schema (available, authenticated, version, checked_at), codex-companion.mjs (plugin companion) (+22 more)

### Community 16 - "flow-impl skill"
Cohesion: 0.11
Nodes (16): code-reviewer agent, flow-impl skill, Batch failure conditions (batch_failed -> Step 11 terminal), Step 10.5: Batch Loop Decision (persisted state recovery), Pre-work briefing and approval (auto_start), Step 11: terminal briefing and batch state reset, flow-impl message catalog (en), flow-review skill (+8 more)

### Community 17 - "LangChain 레퍼런스 색인"
Cohesion: 0.10
Nodes (26): Claude Agent SDK (multi-step tool loop), Claude Streaming Responses, Claude Tool Use, LangChain/LangGraph Reference Index, Topic-Based Document Routing, Conditional Branching, Graph Basics (StateGraph) Reference, Graph Edges (normal, conditional) (+18 more)

### Community 18 - "5-tier 스킬 체계"
Cohesion: 0.08
Nodes (26): Command-Skill Boundary - 5-tier Skill System (spec), adapter-review-cli (adapter tier example), adapter-* Adapter tier (availability gate + fallback), Delegation Pattern: Load <path> and follow its process, 5-tier skill system (flow / wf / adapter / stack / meta), flow-* Orchestration tier (user-invocable: true), /flow-verify, meta-dev-context skill (+18 more)

### Community 19 - "Postgres·DB 리뷰"
Cohesion: 0.09
Nodes (24): database-reviewer agent, stack-nextjs Skill, Next.js best practices (recent 16.x, App Router, server components), Experimental Bundle Analyzer (Next.js 16.1+), capabilities: [language-patterns, typescript, nextjs], next dev / next build / next start, ECC origin skill nextjs-turbopack, Turbopack file-system caching (.next) (+16 more)

### Community 20 - "lang.js 테스트 픽스처"
Cohesion: 0.13
Nodes (17): assembled(), checkArgs(), expectCheck(), GOOD_INNER, VALID, expectExplain(), KO_DEFAULT_NULL, legacy() (+9 more)

### Community 21 - "flow-init·lang.js 서브커맨드"
Cohesion: 0.13
Nodes (24): CLAUDE.md (project instructions), .harness/harness-guide.md (harness guide), config.<namespace>.<key> dot-path read/set-field (depth 2 fixed), Per-file status labels (new / updated / unchanged / write aborted), /flow-init skill, Language questions for docs, commit, comments, Mode determination (new / update / one-time migration / boundary undetectable), Result report with applied language values (+16 more)

### Community 22 - "flow 커맨드 파이프라인"
Cohesion: 0.11
Nodes (24): Codex write boundary (measured, codex-cli 0.172.0), config.git.* (pushRemote, pullRemote, baseBranch, branchPattern), Engine sandbox write boundary (measured), Command entry gates, Reference Docs Workflow (/flow-docs spec), docs:generated state, docs/specs/ reference documents (git-tracked), /flow-docs (+16 more)

### Community 23 - "Story 커밋·자동 리뷰"
Cohesion: 0.10
Nodes (24): Prompt Eval Workflow (spec), reference/authoring-patterns.md (PROPOSE lazy-load), reference/diagnostic-patterns.md (REFINE lazy-load, 34 patterns), Eval strategies (direct / rubric / judge), pass_count metric, Prediction-based evaluation limitation (self-judgment bias), prompt-engineer agent, stack-prompt skill (direct-load only) (+16 more)

### Community 24 - "/flow-spec"
Cohesion: 0.10
Nodes (20): Single execution unit (loop owned by calling command), Legacy Korean heading aliases in Codex spec-review, Review-required spec sections (Goals, Architecture, Decisions, Non-goals, Open Questions), Spec structure judgment rules (duplicate required section fails check 6), .harness/i18n/residual-allow.json (residual Korean allowlist), Archive to docs/_local/done without deletion, Auto-review loop (max 3 attempts, manual fallback), .harness/contracts/review-report.md (+12 more)

### Community 25 - "메시지 카탈로그·i18n 검사"
Cohesion: 0.12
Nodes (23): /flow-init language block generation and write safeguards spec, Language resolution (lang.js) spec, Message catalogs spec, Answer-required questions stop on missing IDs, Catalog load step before first user-facing message, Fixed document / commit phrases kept as English templates, i18n-check.js (static catalog / reference / residual checker), lang.js resolve (conversation / docs / commit language) (+15 more)

### Community 26 - "spec-review skill (review engine"
Cohesion: 0.14
Nodes (6): spec-review Rules and Inputs, spec-review skill (review engine, 8-point quality gate), spec-review Message Catalog (English), SPEC_REVIEW_TARGET — reviewed spec path differs from registered path (English), spec-review Message Catalog (Korean), SPEC_REVIEW_TARGET — reviewed spec path differs from registered path (Korean)

### Community 27 - "배포 패리티 검증"
Cohesion: 0.26
Nodes (22): compare_modes(), expect_absent(), expect_content(), expect_present(), expect_same_as_src(), fail(), main(), make_shim() (+14 more)

### Community 28 - "컴포넌트 경계·메시지 카탈로그"
Cohesion: 0.16
Nodes (4): harness-optimizer agent, /add-language-rules command, /harness:learn command, lang.js (language resolver CLI)

### Community 29 - "LangChain v1 마이그레이션"
Cohesion: 0.15
Nodes (23): Minimum requirements: Node.js 20+, TypeScript 5.0+, LangChain v1 Migration Guide, createAgent() (LangChain v1), createMiddleware() (stateSchema, wrapModelCall, wrapToolCall), Custom state via middleware stateSchema (Zod only), Dropped Node 18 support (Node.js 20+), Dynamic model selection via wrapModelCall, dynamicSystemPromptMiddleware (dynamic prompts) (+15 more)

### Community 30 - ".harness/contracts/ (Claude-Code"
Cohesion: 0.13
Nodes (22): .harness/contracts/ (Claude-Codex exchange format contracts), Fixed English section headings and check item names, Mandatory contract read before generate/check, Preserved format tokens (Decision values, field keys, Acceptance line), Eval Case schema + Acceptance N/M, .harness/contracts/implementation-plan.md contract, Codex plan-review skill, Codex spec-review skill (+14 more)

### Community 31 - "검증 게이트·빌드 오류"
Cohesion: 0.13
Nodes (17): .harness/scripts/lang.js (language resolution), architect agent, ADR format, Architecture Patterns (layered, hexagonal, event-driven), Architecture Review Process, Design Principles (SRP, DI, explicit interfaces, progressive complexity), Design Review Checklist, architect Language: line handling (+9 more)

### Community 32 - "Prompt Authoring rule (Opus 4.7)"
Cohesion: 0.16
Nodes (10): Prompt Authoring rule (Opus 4.7), meta-skill-creator skill, Anatomy of a Skill (SKILL.md + scripts/references/assets), Anthropic official skill-creator plugin, Eval Loop Concept (with-skill vs baseline, triggering accuracy), Harness Conventions for skills (path, frontmatter, version), Progressive Disclosure (three-level loading), Skill Creation Process (6 steps) (+2 more)

### Community 33 - "flow-plan 자동 리뷰 루프"
Cohesion: 0.17
Nodes (10): flow-plan skill, flow-plan message catalog (en), flow-plan message catalog (ko), config.plan.auto_review, Common message catalog (en), COMMAND_FAILED message, INVALID_TOPIC_NAME message, Common message catalog (ko) (+2 more)

### Community 34 - "Docker 패턴"
Cohesion: 0.13
Nodes (14): ANTHROPIC_API_KEY Environment Variable, stack-deploy Skill (Deployment Patterns), Docker Best Practices, Health Check Endpoint, Kubernetes Probes (liveness, readiness, startup), Multi-Stage Dockerfile (Node.js, Go, Python/Django), stack-docker Skill (Docker Patterns), Docker Compose Local Development Stack (app, db, redis, mailpit) (+6 more)

### Community 35 - "LangChain 모델 통합"
Cohesion: 0.17
Nodes (21): Provider integration packages (@langchain/anthropic, openai, google-genai, aws), ChatAnthropic, Azure OpenAI Integration, AzureChatOpenAI, Azure Managed Identity (DefaultAzureCredential / azureADTokenProvider), ChatBedrock, ChatGoogleGenerativeAI, OpenAI Integration (GPT) (+13 more)

### Community 36 - "CLAUDE.md·AGENTS.md 구조"
Cohesion: 0.15
Nodes (20): config.docs.sourceFilter (/flow-docs diff path filter), Four-way preservation branch contract for targets, AGENTS.md structure (embedded harness-guide marker block), CLAUDE.md structure (@import + harness-rules markers), /flow-init (CLAUDE.md / AGENTS.md project section init/update), .harness/harness-guide.md (single source reference doc), harness-language marker block (docs/commit/comments language), harness-rules begin/end marker block (+12 more)

### Community 37 - "Eval 주도 프롬프트 사이클"
Cohesion: 0.14
Nodes (18): eval-harness (spec), .claude/evals/baseline.json baseline snapshot, [CAPABILITY] / [REGRESSION] tags and thresholds, Code-based grader (Bash exit code 0 = PASS), Codex CLI runtime, .claude/evals/<skill>.md eval case file, eval-harness Codex skill (Eval-Driven Development), pass@3 / pass^3 metrics (+10 more)

### Community 38 - "프롬프트 작성 규칙·스킬 저작"
Cohesion: 0.15
Nodes (18): prompt-engineer agent, prompt-engineer Language line + message catalog load, Loop control signals (SUCCESS / STAGNATION / MAX_ITER), PROPOSE→EVAL→REFINE cycle (delegated to stack-prompt), Reporting messages (PE_SUCCESS / PE_STAGNATION / PE_MAX_ITER), Target path trust boundary check, Delegation to harness-optimizer when score is below 80%, prompt-engineer agent message catalog (en) (+10 more)

### Community 39 - "review-guard-git.js"
Cohesion: 0.19
Nodes (18): GIT_SAFE_CONFIG, GIT_SAFE_ENV, gitEnv(), gitlinkEntries(), gitMetaEntries(), gitMetaReasons(), gitMetaSnapshot(), gitMetaTargets() (+10 more)

### Community 40 - "snapshot()"
Cohesion: 0.17
Nodes (20): contextCheck(), devContextPath(), getTopic(), isPlainObject(), jsonDiff(), loadTopic(), readDevContext(), readTopicForRestore() (+12 more)

### Community 41 - "dev-context·Codex 리뷰 어댑터"
Cohesion: 0.16
Nodes (15): cmux session launch without focus steal (S4-S5, manual fallback), Main dev-context reconciliation (T6), flow-worktree Start (S1-S6: provision + session launch), Learned Skill: state-table-before-branch, meta-dev-context skill (dev-context.json access contract), dev-context.js CLI Reference (register-topic, update-state, set-field, remove-topic, read), Command-by-Command Invocation Map, Gate Validation Pattern (phase:status pair) (+7 more)

### Community 42 - "Git 워크플로우·테스트 규칙"
Cohesion: 0.18
Nodes (14): code-reviewer agent message catalog (ko), COMMIT_EXPOSURE_WARNING message (ko), git-workflow rule, Branch strategy (main, develop, feature/fix/chore), Commit timing: task completion (config.dev_impl.auto_commit), Forbidden categories (slash command, workflow narrative, internal state, procedural via), git config: remote settings (config.git.*), Plan **Commit** field (+6 more)

### Community 43 - "LangChain 퀵스타트·메모리"
Cohesion: 0.22
Nodes (17): Deep Agents Quickstart, LangChain Quickstart, Short-Term Memory (Thread-based), MemorySaver checkpointer, PostgresSaver (production checkpointer), SqliteSaver checkpointer, Thread history / delete (checkpointer.list, checkpointer.delete), thread_id (configurable) (+9 more)

### Community 44 - "testing rule"
Cohesion: 0.18
Nodes (14): Feature implementation workflow, testing rule, Minimum coverage 80%, Required test types (unit, integration, E2E), Test failure troubleshooting, Test file patterns (co-located unit, tests/integration, tests/e2e), Vitest basic pattern (Arrange-Act-Assert), TypeScript Testing Patterns rules (+6 more)

### Community 45 - "docs/specs index"
Cohesion: 0.18
Nodes (17): dev-context global config section spec, Document format single-source spec, Deploy Harness Manifest (spec), .harness/.deploy-manifest.json (manifest_version=1), Harness src/ Layout (spec), docs/specs index, Spec document relationship tree (topic-lifecycle as central reference), /flow-* workflow pipeline (spec to done) (+9 more)

### Community 47 - "Harness Guide (src/.harness/harn"
Cohesion: 0.15
Nodes (7): Language Recommendation Notes (LANG_NOTE_* / LANG_MALFORMED_FILE), Harness Guide (src/.harness/harness-guide.md), Automation Hooks (SessionStart / PostToolUse / PreToolUse / Stop), .claude/ Directory Structure, Differences from Codex CLI, How to Add Components (agent / skill / shared rule / Claude rule), references/ Directory (read-only external references)

### Community 48 - "Review Reflection procedure (NOT"
Cohesion: 0.23
Nodes (4): Review Reflection procedure (NOT READY), State command (key=value summary of spec-decisions.md and reports), flow-spec message catalog (en), flow-spec message catalog (ko)

### Community 49 - "DB 마이그레이션"
Cohesion: 0.15
Nodes (10): stack-db-migrations skill, Migration Anti-Patterns, Django Migrations (RunPython, SeparateDatabaseAndState), Drizzle Kit Migration Workflow, golang-migrate Workflow, Kysely Migration Workflow (kysely-ctl, Migrator), Migration Safety Checklist, Prisma Migrate Workflow (+2 more)

### Community 50 - "장기 메모리·Deep Agent 저장소"
Cohesion: 0.15
Nodes (15): createDeepAgent(), deepagents npm package, Deep Agent interruptOn (bash / write_file approval), Deep Agent custom systemPrompt, LangChain Installation, langchain + @langchain/core + @langchain/langgraph, Provider API key environment variables, @langchain/langgraph-checkpoint-postgres package (+7 more)

### Community 51 - "flow-init Message Catalog (Korea"
Cohesion: 0.17
Nodes (16): /flow-init Step 6 (recommend and confirm config.graphify.targets), flow-init Message Catalog (Korean), Harness Boundary Questions (CLAUDE_BOUNDARY / AGENTS_BOUNDARY) [ko], Conversation Language Note (CONVERSATION_LANG_NOTE) [ko], Graphify Targets Status Messages (GRAPHIFY_DETECTED / KEPT / UNSET_KEPT / DETECT_FAILED) [ko], Graphify Targets Questions (GRAPHIFY_RESET / GRAPHIFY_TARGETS) [ko], Applied Languages Report (LANG_APPLIED_* / LANG_MISMATCH_WARNING / LANG_CAUSE_*) [ko], Language Recommendation Notes (LANG_NOTE_* / LANG_MALFORMED_FILE) [ko] (+8 more)

### Community 52 - "어댑터 계약·skill-registry"
Cohesion: 0.17
Nodes (15): Harness skill conventions (path, frontmatter, English), skill-registry skill (spec), capabilities taxonomy (6 group tags), search-adapter adapter pattern contract, adapter-exa skill (spec), adapter-exa skill (Exa REST via curl), /answer endpoint (Answer schema, outside search-adapter contract), Exa error handling policy (429 backoff, 401/403 stop) (+7 more)

### Community 53 - "dev-context 테스트"
Cohesion: 0.16
Nodes (9): getCounterFile(), getSessionId(), main(), readCount(), THRESHOLD, __dirname, execFileAsync, runExpectFail() (+1 more)

### Community 55 - "flow-init skill"
Cohesion: 0.19
Nodes (4): Collect changed files (three git diff sources, deduplicated), flow-init skill, Harness Boundary Questions (CLAUDE_BOUNDARY / AGENTS_BOUNDARY), Write Stop Diagnostics (WRITE_STOP_* / CAUSE_* / FENCE_* / MARKER_* / REGION_* / FIX_*)

### Community 56 - "커밋 스코프·계약 문서"
Cohesion: 0.22
Nodes (7): Commit Scopes (.harness/commit-scopes.md), Commit scope table (agent, skill, command, rule, hook, script, contract, template, docs, harness), Contract: Implementation Plan Document, Story block format (Type, Goal, Tasks, Completion Criteria, Commit), Plan review checklist definitions (8 items), code-reviewer agent message catalog (en), COMMIT_EXPOSURE_WARNING (workflow exposure in Commit field)

### Community 57 - "stack-backend skill (Backend Dev"
Cohesion: 0.20
Nodes (16): stack-backend skill (Backend Development Patterns), Custom Error Classes (AppError, NotFoundError, ConflictError, ValidationError), Fastify Plugin Pattern (authPlugin), Background Jobs & Queues (BullMQ), BaseRepository (MongoDB repository pattern), CacheableBaseRepository (Redis read-through cache), Fastify Error Handler (errorHandler), JWT with Fastify (jwtPlugin) (+8 more)

### Community 58 - "i18n-check 테스트"
Cohesion: 0.18
Nodes (13): catalog(), collectBodies(), componentOf(), countKinds(), expectOnly(), formatCase(), kinds(), pair() (+5 more)

### Community 59 - "plan-review SKILL.md (review eng"
Cohesion: 0.17
Nodes (10): plan-review SKILL.md (review engine skill), Spec path resolution (always separate from plan), plan-review Message Catalog (English), REVIEW_TARGET_CONFIRM — plan file differs from registered topic (English), plan-review Message Catalog (Korean), REVIEW_TARGET_CONFIRM — plan file differs from registered topic (Korean), doc-reviewer agent (read-only reviewer for the claude review engine), doc-reviewer agent message catalog (en) (+2 more)

### Community 60 - "Contract: Spec Review Report"
Cohesion: 0.21
Nodes (4): Contract: Plan Review Report, Contract: Spec Review Report, .harness/ Shared Infrastructure Directory, QUESTION_BRANCH message (review stopped: skill reached a user question)

### Community 61 - "백엔드·코딩 스타일 패턴"
Cohesion: 0.22
Nodes (8): coding-style rule, Code Quality Checklist, TypeScript Patterns rules, Module structure (domain, application, infrastructure, presentation), Result type pattern for async error handling, Type guards, Zod schema patterns (runtime validation + type inference), Type tests (expectTypeOf)

### Community 62 - "tryOr()"
Cohesion: 0.21
Nodes (15): failCollision(), failUnpublished(), isEntryPoint(), isDecisionLine(), moveError(), moveNoClobber(), pathExists(), rejectFile() (+7 more)

### Community 63 - "GuardError"
Cohesion: 0.36
Nodes (15): assertRecordPath(), GuardError, inputHashes(), isSafeRelPath(), ownString(), parseReviewPairs(), reviewDirFor(), validateTopicName() (+7 more)

### Community 64 - "scripts/deploy-harness.sh deploy"
Cohesion: 0.19
Nodes (12): Hook Command Paths spec, backup_existing (.harness-backups nested-path backup), rsync / cp copy tool fallback with staged excludes, scripts/deploy-harness.sh deploy flow, scripts/verify-deploy-parity.sh (S1-S5 scenarios), deploy-harness external mode (src -> target project), Per-file preservation policy (skip-if-exists for CLAUDE.md/AGENTS.md/commit-scopes.md), 5-tier skill system in src/.claude (commands/dev removed) (+4 more)

### Community 65 - "security-reviewer agent"
Cohesion: 0.19
Nodes (5): security-reviewer agent, Commit message format <type>(<scope>): <description>, security rule, Security pre-commit checklist, Security response protocol

### Community 66 - "Component Boundaries: 5-tier Ski"
Cohesion: 0.22
Nodes (8): Component Boundaries: 5-tier Skill System, flow-worktree skill (/flow-worktree), flow-worktree message catalog (en), flow-worktree message catalog (ko), wf-verification skill, Verification Results Output Format, wf-verification Message Catalog (en), wf-verification Message Catalog (ko)

### Community 67 - "체크포인트·컴팩션"
Cohesion: 0.19
Nodes (10): /flow-checkpoint skill, .claude/checkpoints.log (gitignored local checkpoint log), checkpoint create (validate name, quality check, log, optional commit/stash), checkpoint list / clear (keep last 5), checkpoint verify (git diff against recorded SHA), flow-checkpoint message catalog (en), flow-checkpoint message catalog (ko), wf-compact skill (+2 more)

### Community 68 - "worktree 프로비저닝"
Cohesion: 0.20
Nodes (7): Branch merge check and safe branch deletion (T3, T5), Teardown completion gate (done archive check, T2), flow-worktree Teardown subcommand (T1-T8), wf-worktree-context Skill, provision.sh (idempotent provisioning script), teardown.sh (sync-back + worktree remove), teardown.sh script

### Community 69 - "Fastify 공통 패턴"
Cohesion: 0.20
Nodes (13): Page Object Model (ItemsPage), Fastify Common Patterns Reference, Content Type Parsers and Multipart Upload, Custom Error Classes (@fastify/error), Express Middleware Compatibility (@fastify/middie), JWT Auth Hook (authPlugin, authenticate), MongoDB Plugin, Repository Pattern (UserRepository) (+5 more)

### Community 70 - "LLM 프로바이더 통합"
Cohesion: 0.15
Nodes (14): createReactAgent() prebuilt, Anthropic Integration (Claude), Claude model table (sonnet-4 / opus-4 / haiku-4-5), Provider error handling (429 rate limit / 401 invalid key), Extended Thinking (thinking.budgetTokens), AWS Bedrock Integration, AWS profile credentials (fromIni), Bedrock model IDs (Claude 3, Titan, Llama 3) (+6 more)

### Community 71 - "deploy-manifest.js helper (list-"
Cohesion: 0.17
Nodes (11): session-start.js SessionStart hook, deploy-manifest.js helper (list-src / read-files / write / strip-gitignore-block), Cross-platform path separator normalization (always /), Harness Scripts ESM Compatibility (spec), Adopter custom CJS scripts break after upgrade, ESM script authoring convention (keep .js extension), harness-audit.js (exports removed), Node nearest-package.json module resolution rule (+3 more)

### Community 72 - "에이전트 조율 규칙"
Cohesion: 0.18
Nodes (7): refactor-cleaner agent, Agent Coordination Rules, Hand analysis findings to planner after Language line, Agent invocation by Story Type (tdd/prompt/refactor/config/infra), Language line for delegations (conversation/docs/commit resolves), Delegation to refactor-cleaner with Language Line, Delegation to refactor-cleaner with Language Line

### Community 73 - "Python·코딩 표준 스킬"
Cohesion: 0.18
Nodes (6): tdd-specialist agent, TDD Cycle (pytest RED-GREEN-REFACTOR), AAA Test Structure (Arrange-Act-Assert), wf-tdd skill, Edge Case Checklist, RED-GREEN-REFACTOR Cycle

### Community 74 - "flow-init Message Catalog (Engli"
Cohesion: 0.23
Nodes (8): flow-init Message Catalog (English), Conversation Language Note (CONVERSATION_LANG_NOTE), Graphify Targets Status Messages (GRAPHIFY_DETECTED / KEPT / UNSET_KEPT / DETECT_FAILED), Graphify Targets Questions (GRAPHIFY_RESET / GRAPHIFY_TARGETS), Applied Languages Report (LANG_APPLIED_* / LANG_MISMATCH_WARNING / LANG_CAUSE_*), Language Selection Questions (LANG_DOCS / LANG_COMMIT / LANG_COMMENTS), Project Section Questions (PROJECT_NAME / PROJECT_DESC / TECH_STACK), Result Status Labels (RESULT_TITLE / STATUS_*)

### Community 75 - "워크플로우 대 에이전트"
Cohesion: 0.22
Nodes (9): Annotation.Root state with reducer, StateGraph (LangGraph), Typed interrupts (interrupts config), interrupt() function, Workflows vs Agents, addConditionalEdges, Best practices: start with workflow, limit agent scope, recursion limits, checkpoints, Control flow shapes: sequential / branching / loop / fan-out-fan-in (+1 more)

### Community 76 - "lang.js 통합 테스트"
Cohesion: 0.19
Nodes (8): block(), doc(), expectRun(), FENCE3, FENCE4, LANG_JS, run(), runWithNodeArgs()

### Community 77 - "배포 스크립트 테스트"
Cohesion: 0.32
Nodes (11): explain_called(), fail(), has_notice(), make_no_block_dir(), make_node_bin(), make_reserved_target(), pass(), rc_of() (+3 more)

### Community 78 - "flow-pr·Git 설정"
Cohesion: 0.29
Nodes (8): Gate: clean working tree and branch pattern check, /flow-setup skill, baseBranch detection (cached ref, then network, else main), config.git.* fields (pushRemote, pullRemote, baseBranch, branchPattern), Present-and-confirm loop with field=value edits, Overwrite protection for existing config.git values, flow-setup message catalog (en), flow-setup message catalog (ko)

### Community 79 - "Deep Agent 커스터마이징"
Cohesion: 0.23
Nodes (11): Checkpointer Basics (MemorySaver), Store Long-term Memory (InMemoryStore, PostgresStore), Compile Options (checkpointer, interruptBefore/After), React Agent with Memory and Store, Deep Agent Customization Reference, Interrupt Configuration (interruptOn), Deep Agent Middleware (beforeToolCall), StateBackend (ephemeral in-state filesystem) (+3 more)

### Community 80 - ".harness/ README (shared Claude "
Cohesion: 0.23
Nodes (9): Contract: Review Report, Resolution algorithm (SAVED_SHA, fixed vs deferred), Reviewers table (code-reviewer, security-reviewer, adversarial-review), Adversarial review skip reasons, .harness/ README (shared Claude + Codex infrastructure), dev-context.js state CLI, lang.js language resolution CLI (conversation/docs/commit), pr-body.md PR body template (+1 more)

### Community 81 - "add-language-rules 카탈로그"
Cohesion: 0.24
Nodes (12): add-language-rules command message catalog (en), EXISTING_RULES question: skip or overwrite (en), INVALID_LANGUAGE message (en), LANGUAGE question: which language/framework (rust, go, python, custom) (en), RELATED_SKILL message (en), RELOAD_HINT message: re-run /flow-init (en), add-language-rules command message catalog (ko), EXISTING_RULES question: skip or overwrite (ko) (+4 more)

### Community 82 - "harness-audit 스크립트"
Cohesion: 0.30
Nodes (11): CATEGORIES, countFiles(), exists(), getChecks(), main(), normalizeScope(), parseArgs(), printText() (+3 more)

### Community 83 - "detect-and-cache.test.js"
Cohesion: 0.17
Nodes (4): DEV_CONTEXT_SRC, HERE, READY_AGY, SCRIPT

### Community 84 - "dev-context.js CLI 코드"
Cohesion: 0.18
Nodes (7): args, coerceConfigValue(), die(), __dirname, FORBIDDEN_CONFIG_SEGMENTS, PROTECTED_FIELDS, VALID_TRANSITIONS

### Community 85 - "딥리서치 어댑터 탐색"
Cohesion: 0.24
Nodes (11): stack-* Stack tier (capabilities discovery), skill-registry (capability-based skill discovery), adapter-deep-research skill spec, adapter-deep-research skill, Adapter discovery via [search-adapter] tag, adapter-exa skill, adapter-firecrawl skill, Deep-read with representative adapter priority (+3 more)

### Community 86 - "스펙 문서 계약"
Cohesion: 0.24
Nodes (6): Learned Skill: spec-review-pending-pr-dependency, Codex spec-review skill, Review Engine Skills (.agents/skills, auto-discovered by Codex and Antigravity CLI), plan-review Skill (8 quality gates), Review Decision Values (READY / READY WITH NOTE / NOT READY), spec-review Skill (8 quality gates)

### Community 87 - "Claude API 패턴"
Cohesion: 0.24
Nodes (8): stack-claude-api Skill (Claude API Patterns), Batches API, Extended Thinking (budget_tokens), Messages API (Python and TypeScript SDK), Prompt Caching (cache_control ephemeral), Claude Vision (image input), Complete StateGraph Agent Example, StateGraph Custom Workflow Quick Reference

### Community 88 - "LangGraph 고급 패턴"
Cohesion: 0.18
Nodes (11): Claude API Error Handling (RateLimitError, APIConnectionError, APIError), Node Retry Policies, Graph Advanced Patterns Reference, Command API (state update + routing), Input/Output Schemas and Private State, Graph Loops, Parallel Execution (Fan-out/Fan-in), Retry Policy (+3 more)

### Community 89 - "Fastify 퀵 레퍼런스"
Cohesion: 0.18
Nodes (11): Fastify Quick Reference, Fastify Error Codes, Hooks Lifecycle and Hook Signatures, FastifyReply Object, FastifyRequest Object, Route Options, JSON Schema Validation, Server Instance Methods (+3 more)

### Community 90 - "프론트엔드 패턴"
Cohesion: 0.22
Nodes (11): stack-frontend Skill (Frontend Development Patterns), Accessibility (keyboard navigation, focus management), Code Splitting & Lazy Loading, Composition Over Inheritance (Card), Compound Components (Tabs), Context + Reducer State Management (MarketProvider), Custom Hooks (useToggle, useQuery, useDebounce), Framer Motion Animations (+3 more)

### Community 91 - "stack-python-test Skill (Python "
Cohesion: 0.18
Nodes (11): Python Tooling (black, ruff, mypy, pytest, bandit), stack-python-test Skill (Python Testing Patterns), Async Tests with pytest-asyncio, Coverage Requirements (80%+, 100% critical paths), pytest Fixtures (scopes, autouse, conftest), Markers and Test Selection, Mocking and Patching (unittest.mock), pytest Parametrization (+3 more)

### Community 92 - "스펙 결정 기록 계약"
Cohesion: 0.31
Nodes (8): Contract: Spec Decisions Record, Early warning line (none | count | lines -> rework | continue | stop), Line counting method, Decision record parsing rules (line scan, fences, structure tokens), Report counting (header Decision, Required Fixes count), Reset section (new lines baseline after rework), Round (one NOT READY report, decision rows R<n>-<k>), Table cell encoding (escape pipe, single line)

### Community 93 - "docs/README.md (docs directory g"
Cohesion: 0.24
Nodes (9): docs/README.md (docs directory guide), docs/_local — git-ignored per-topic work artifacts (backlog/active/done), docs/notes — temporary issue/idea memos (expiring), docs/research — external reference analysis (expiring), docs/specs — permanent design contracts and behavior specs, doc-updater agent, Handling by document type (specs/, CLAUDE.md, README.md), doc-updater Language line handling (conversation/docs/commit) (+1 more)

### Community 94 - "E2E 테스트 패턴"
Cohesion: 0.24
Nodes (8): GitHub Actions CI/CD Pipeline (test, build, deploy), stack-e2e-testing Skill (Playwright E2E Patterns), Artifact Management (screenshots, traces, video), E2E CI/CD Integration (GitHub Actions), Playwright Configuration (playwright.config.ts), E2E Test File Organization, E2E Test Report Template, Wallet / Web3 Testing (mock window.ethereum)

### Community 95 - "LangGraph 영속성·내구 실행"
Cohesion: 0.27
Nodes (9): Durable Execution Reference, executeWithRetry Production Pattern, Long-Running Workflows, Timeout Handling, Persistence Reference, Checkpoint Operations (getState, history, updateState, resume), Error Recovery via Checkpoint, Store Namespace Patterns (+1 more)

### Community 96 - "Human-in-the-Loop"
Cohesion: 0.29
Nodes (10): humanInTheLoopMiddleware, Human-in-the-Loop Pattern, Command({ resume }) to continue after interrupt, Decision types: approve / edit / reject, interruptBefore: [tools], Multiple tool-call decisions (actionRequests), Per-tool interruptOn configuration, Streaming with interrupts (__interrupt__ in updates) (+2 more)

### Community 97 - "stack-python Skill (Python Devel"
Cohesion: 0.20
Nodes (8): stack-python Skill (Python Development Patterns), Python Anti-Patterns to Avoid, Context Managers for Resource Management, Custom Exception Hierarchy and Chaining, Data Classes and Named Tuples, Decorators (function, parameterized, class-based), Memory and Performance (__slots__, generators, join), Type Hints (annotations, TypeVar, Protocol)

### Community 98 - "harness:learn 카탈로그"
Cohesion: 0.29
Nodes (10): harness:learn command message catalog (en), LEARN_TITLE message (en), NEW_SKILLS_TITLE message (en), SAVE_LOCATION message: .claude/skills/learned/ (en), SKILL_LINE message (en), harness:learn command message catalog (ko), LEARN_TITLE message (ko), NEW_SKILLS_TITLE message (ko) (+2 more)

### Community 99 - "deploy-manifest 헬퍼"
Cohesion: 0.33
Nodes (8): cmdListSrc(), cmdReadFiles(), cmdStripGitignoreBlock(), cmdWrite(), die(), { opts, positional }, SUBCOMMANDS, warn()

### Community 100 - "훅 인프라·경로 검증"
Cohesion: 0.25
Nodes (8): console-log-audit.js Stop hook, Entry-point detection via realpath comparison of argv[1], prettier-format.js hook, /flow-setup git (auto-detect and save config.git.*), Fork / non-fork remote classification via upstream remote, config-path type inference (boolean / number / JSON array / string), Remote / branch / branchPattern validation rules, Harness hook scripts (.claude/scripts/hooks/, 8 scripts)

### Community 101 - "eval-harness SKILL.md (review en"
Cohesion: 0.22
Nodes (9): Manifest path traversal guard, Review skill warnings (legacy .codex/skills, reserved names, AGENTS.md legacy path), deploy-harness.sh TARGET_DIR safety checks, eval-harness SKILL.md (review engine skill), E2E verification result 2026-04-24 (Codex workspace-write), Skill name validation (path traversal block), Version source priority (eval case field, then SKILL.md frontmatter), SKILL_NAME_REQUIRED message (+1 more)

### Community 102 - "Fastify 스킬"
Cohesion: 0.22
Nodes (9): Basic Plugin Structure (fp, skip encapsulation), Graceful Shutdown Pattern, TypeBox Type Provider Pattern, stack-fastify Skill (Fastify Backend Implementation Guide), Context7 MCP Documentation Lookup, Fastify Graceful Shutdown, Fastify Plugin Pattern (fastify-plugin), Route with Validation (TypeBox Type Provider) (+1 more)

### Community 103 - "컨텍스트 엔지니어링"
Cohesion: 0.25
Nodes (9): Context Engineering Reference, RAG Context (chunk size, reranking), Selective Loading (embedding similarity), Sliding Window, State Optimization (selective state, pruning), Summarization / trimMessages, Tool Output Management (truncate, summarize), State Definition (Annotation, Zod, MessagesAnnotation) (+1 more)

### Community 104 - "wf-coding-standards Skill (Basel"
Cohesion: 0.22
Nodes (3): wf-coding-standards Skill (Baseline Coding Conventions), API Design Standards (REST, response format, Zod validation), Code Smell Detection (long functions, deep nesting, magic numbers)

### Community 105 - "graphify Usage Guide"
Cohesion: 0.33
Nodes (3): graphify Usage Guide, graphify-out/ Output Artifacts (GRAPH_REPORT.md, cost.json, graph.json, manifest.json), graphify User-level Prerequisites (graphifyy install via pip/uv)

### Community 106 - "undeploy 스크립트"
Cohesion: 0.50
Nodes (7): backup_file(), die(), info(), make_absolute_path(), resolve_script_dir(), undeploy-harness.sh script, usage()

### Community 107 - "LangChain 도구 정의"
Cohesion: 0.39
Nodes (8): save_preference / get_preference store tools, Tool Definition, Tool best practices: clear descriptions, .describe(), error messages, idempotent, DynamicStructuredTool, tool() with Zod schema, Tool config access (configurable, store), Tool streaming progress (config.writer), Structured output best practices (.describe(), constraints, defaults)

### Community 108 - "LangChain 미들웨어"
Cohesion: 0.36
Nodes (7): Middleware Overview, Built-in middleware: rateLimit / cache / validation, Custom middleware: content filter / metrics / retry / logging, Guardrails middleware pattern (input/output harmful-content checks), Middleware chain execution order, Middleware types: beforeModel / afterModel / beforeToolCall / afterToolCall, Tool permission middleware (beforeToolCall block)

### Community 109 - "flow-impl 카탈로그"
Cohesion: 0.33
Nodes (7): flow-impl message catalog (ko), BATCH_RESUME question (resume or reset unfinished batch), Batch stop reasons (BATCH_REASON_*), Story commit confirmation (COMMIT_CONFIRM_*, y/n/skip), flow-impl GATE_FAILED (requires plan:confirmed or impl:in-progress), Pre-work Story briefing messages (BRIEFING_*), Unchecked Task gate question (report missing vs not done)

### Community 110 - "서브그래프 패턴"
Cohesion: 0.29
Nodes (7): Subgraphs Pattern, Nested subgraphs, Shared state keys between parent and subgraph, Subgraph state mapping (parent <-> subgraph), Streaming from subgraphs (subgraphs: true), Subgraph with its own checkpointer, Stream from subgraphs (subgraphs: true)

### Community 111 - "statusline 테스트"
Cohesion: 0.57
Nodes (6): add_python_broken(), add_python_ok(), add_wrapper(), new_bin(), run_case(), status-line.test.sh script

### Community 112 - "readVerifiedRecord()"
Cohesion: 0.29
Nodes (7): hashTree(), listFilesRecursive(), readRecordJson(), readVerifiedRecord(), recordHash(), reviewDirEntries(), reviewDirReasons()

### Community 113 - "검증·에이전트 디버그"
Cohesion: 0.47
Nodes (3): wf-continuous-learning skill, Pattern Extraction Process (session log scan), Learned Skill Output Format (skills/learned/)

### Community 114 - "codex:setup command message cata"
Cohesion: 0.47
Nodes (6): codex:setup command message catalog (en), CACHE_UPDATED message: codex status in dev-context.json (en), COMPANION_NOT_FOUND message (en), codex:setup command message catalog (ko), CACHE_UPDATED message: codex status in dev-context.json (ko), COMPANION_NOT_FOUND message (ko)

### Community 116 - "Harness audit 7 scoring categori"
Cohesion: 1.00
Nodes (3): /harness:audit command, Harness audit 7 scoring categories (70 pts total), Deterministic audit via harness-audit.js

### Community 117 - "Global Error Handler"
Cohesion: 0.67
Nodes (3): Global Error Handler, Fastify setErrorHandler, Error Boundary Pattern

## Ambiguous Edges - Review These
- `/add-language-rules command` → `Step 5 docs.sourceFilter auto-detect and set`  [AMBIGUOUS]
  src/.claude/skills/flow-init/SKILL.md · relation: references
- `Background Jobs & Queues (BullMQ)` → `Structured Logging (Logger)`  [AMBIGUOUS]
  src/.claude/skills/stack-backend/SKILL.md · relation: conceptually_related_to
- `Command-by-Command Invocation Map` → `Development Workflow rule`  [AMBIGUOUS]
  src/.claude/skills/meta-dev-context/SKILL.md · relation: conceptually_related_to

## Knowledge Gaps
- **223 isolated node(s):** `Removal of the 5-rule graphify section from CLAUDE.md / AGENTS.md`, `Learned Skill: spec-review-pending-pr-dependency`, `Per-file status labels (new / updated / unchanged / write aborted)`, `Legacy language-rule section extraction`, `Language value normalization to ko / en` (+218 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 444 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `plan-review SKILL.md (review engine skill)` connect `plan-review SKILL.md (review eng` to `eval-harness SKILL.md (review en`, `Run Review steps R1–R10`, `개발 워크플로우 흐름`, `Plan Review Checklist Template`, `메시지 카탈로그·i18n 검사`, `spec-review skill (review engine`, `컴포넌트 경계·메시지 카탈로그`, `.harness/contracts/ (Claude-Code`?**
  _High betweenness centrality (0.211) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `dev-context.js (topic lifecycle state CLI)` (e.g. with `Learned: two-layer prototype pollution defense for dynamic-key CLIs` and `Learned: test guard precedence (satisfy all preceding guards)`) actually correct?**
  _`dev-context.js (topic lifecycle state CLI)` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Removal of the 5-rule graphify section from CLAUDE.md / AGENTS.md`, `Learned Skill: spec-review-pending-pr-dependency`, `Per-file status labels (new / updated / unchanged / write aborted)` to the rest of the system?**
  _223 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lang.js 언어 결정 코어` be split into smaller, more focused modules?**
  _Cohesion score 0.07023705004389816 - nodes in this community are weakly interconnected._
- **Why does `Component Boundaries: 5-tier Skill System` connect `Component Boundaries: 5-tier Ski` to `Prompt Authoring rule (Opus 4.7)`, `flow-plan 자동 리뷰 루프`, `검색 어댑터·딥리서치`, `체크포인트·컴팩션`, `Diagnostic Patterns (stack-promp`, `프롬프트 작성 규칙·스킬 저작`, `dev-context·Codex 리뷰 어댑터`, `개발 워크플로우 흐름`, `flow-spec 리뷰 반영`, `flow-pr·Git 설정`, `Harness Guide (src/.harness/harn`, `flow-impl skill`, `spec-review skill (review engine`, `컴포넌트 경계·메시지 카탈로그`?**
  _High betweenness centrality (0.110) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `/add-language-rules command` and `Step 5 docs.sourceFilter auto-detect and set`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **What is the exact relationship between `Background Jobs & Queues (BullMQ)` and `Structured Logging (Logger)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._