# DEVNET — DOCUMENTATION & PRODUCT CONTENT SYNCHRONIZATION SKILL

**Version:** 1.0  
**Purpose:** Bring every project document and every user-facing text in DEVNET into alignment with the application that actually exists today.  
**Scope:** README files, technical and operational documentation, architecture descriptions, roadmaps, setup guides, API documentation, environment-variable references, changelogs, contribution guides, in-app copy, onboarding, empty states, errors, settings, labels, tooltips, notifications, legal/product explanations, and release notes.  
**Execution mode:** Repository-aware, evidence-driven, incremental, testable, and resumable.

---

# 0. PRIMARY DIRECTIVE

You are not being asked to write a new attractive README from assumptions. You are being asked to perform a **complete documentation and product-copy reconciliation** for the current DEVNET repository.

The application has changed substantially over time. Some documents, descriptions, screenshots, examples, interface labels, feature explanations, setup instructions, environment-variable lists, and roadmaps may now be outdated, contradictory, incomplete, misleading, or entirely detached from the active implementation.

Your mission is to inspect the **current repository state**, identify every such mismatch, and update the relevant material so that a developer, user, administrator, evaluator, or future AI coding agent can understand and operate the real product without being misled.

You must work from evidence in the codebase and the current configuration. Do not use old README statements, previous audit summaries, old prompts, or your memory as proof that a feature exists today.

**Definition of done:** every in-scope documentation and user-facing copy item has been inventoried, classified, checked against implementation, corrected/archived/removed where appropriate, and validated. No item may be marked complete merely because it was opened or rewritten.

This task is primarily documentation and product-content maintenance. Do not introduce product features or change business logic just to make the documentation appear complete. When documentation reveals a real implementation gap, record it accurately in the implementation backlog and explain what evidence is missing.

---

# 1. COORDINATION WITH THE OTHER DEVNET SKILLS

Before editing anything, read the following project skills in full if they are present:

1. `DEVNET-ULTIMATE-SKILL.md`
2. `DEVNET-NATIVE-CRAFT-UIUX-SKILL.md`
3. `DEVNET-CONTINUOUS-EXECUTION-MASTER-SKILL.md`
4. `DEVNET-TRUST-SAFETY-ULTIMATE-SKILL.md`

This skill complements those documents; it does not supersede them.

- Follow the Continuous Execution skill for persistent progress, checkpoints, task tracking, and resumption after interruption.
- Follow the Engineering skill for repository safety, security, tests, architecture boundaries, and migration safety.
- Follow the Native Craft UI/UX skill when updating interface copy, navigation labels, accessibility labels, and explanatory text.
- Follow the Trust & Safety skill when documenting moderation, reports, sanctions, privacy, appeals, and safety controls.

If one of the files is absent, do not invent its contents. Record it as missing and continue using the other available instructions.

The current repository implementation is the primary evidence for present behavior. Security, legal, privacy, and contest requirements must also be checked against their authoritative source documents where applicable. Never silently overwrite historical or legally significant records with a new interpretation.

---

# 2. NON-NEGOTIABLE RULES

## 2.1 Never invent features

Do not claim that DEVNET supports a feature because:
- it appears in an old README;
- it appears in a roadmap;
- it exists only in a mockup, Figma file, screenshot, comment, TODO, test fixture, or unused component;
- a route exists but is not reachable or wired into the product;
- a button is rendered but has no real action;
- an API exists but is not used by the active application;
- a feature is planned, partially implemented, behind an unavailable provider, or dependent on missing environment variables;
- an AI skill previously asked an agent to implement it.

Only describe a feature as **available** when the active user journey is connected end-to-end and there is adequate implementation evidence. When appropriate, require a test or a direct runtime verification.

Use accurate statuses such as:
- Available
- Available with limitations
- Requires configuration
- Experimental
- Internal / administrator-only
- In development
- Planned
- Deprecated
- Removed
- Not verified

Do not use vague labels such as “fully functional”, “enterprise-grade”, “AI-powered”, “real-time”, “secure”, “native-like”, or “production-ready” unless the claim is specifically supported and can be demonstrated.

## 2.2 Do not conceal defects with documentation

If a guide says an action works but the implementation does not, do not merely rewrite the guide to hide the problem. Record the mismatch, reproduce it if feasible, and classify it as:
- documentation error only;
- user-facing copy error;
- implementation bug;
- missing feature;
- configuration/deployment issue;
- external-provider limitation;
- unverified due to unavailable environment.

Then update the documentation to state the accurate current behavior and create a clearly prioritized remediation item where required.

## 2.3 Do not rewrite history

Never alter historical dates, Git history, authorship, release tags, contest records, legal text, or provenance to make the project look newer or more complete.

Historical documents must be preserved and clearly labeled as historical when they remain relevant. Do not silently change a dated legal policy, signed agreement, contest rule, privacy statement, or external specification. Create a current companion document or obtain appropriate approval instead.

## 2.4 Keep code and product copy separate

You may change user-facing text, labels, tooltips, help text, accessibility names, empty states, and error messages when they are inaccurate, confusing, inconsistent, misspelled, outdated, or no longer match the product.

Do not change authorization rules, API behavior, database semantics, business workflows, or feature functionality as a side effect of changing text. If a copy correction requires a behavioral change to be truthful, create a separate implementation task and make the distinction explicit.

## 2.5 Preserve the actual project identity

- Preserve the DEVNET brand and its currently implemented design system.
- Do not replace the product identity or invent a new slogan without evidence or an explicit product decision.
- Keep naming consistent across UI, README, docs, metadata, PWA manifest, emails, notifications, and support text.
- Use the repository's actual languages and localization conventions.
- Do not introduce generic AI-generated marketing language or exaggerated claims.

## 2.6 Respect repository safety

- Inspect `git status` before modifying files.
- Preserve all pre-existing user changes.
- Never reset, force-push, rebase destructively, or discard uncommitted work.
- Do not run production migrations, alter remote data, rotate production secrets, or change hosting resources as part of this documentation task.
- Never print secret values into generated docs, logs, screenshots, examples, or reports.
- Do not include private user data, tokens, connection strings, internal credentials, or personally identifying production data in documentation.
- Do not modify lockfiles or generated output unless a specific validated requirement exists.

---

# 3. PHASE 0 — ESTABLISH THE REAL REPOSITORY STATE

Before making changes:

1. Inspect the repository root and directory structure.
2. Run `git status --short` and record existing modifications.
3. Record branch, HEAD commit, and current commit date.
4. Inspect `package.json`, lockfile, Node version files, framework configuration, build scripts, test scripts, and CI workflows.
5. Identify the active app entry points, route structure, layout shells, navigation components, feature modules, API routes, database repositories, migrations, providers, and feature flags.
6. Identify the active deployment configuration and distinguish it from examples, local development, preview, demo, and production configuration.
7. Identify localization/i18n setup, supported locales, fallback behavior, and translation files.
8. Identify documentation conventions and existing docs ownership.

Do not rely solely on README or folder names. Trace active imports, route registration, feature wiring, runtime configuration and tests.

Create or update the persistent tracking files described in Section 12 before extensive edits.

---

# 4. PHASE 1 — EXHAUSTIVE DOCUMENT INVENTORY

Search the entire repository for documentation and content-bearing files, including but not limited to:

- `README.md` and nested README files;
- `docs/**`;
- `*.md`, `*.mdx`, `*.rst`, `*.txt` where relevant;
- architecture decision records (ADR);
- roadmap and planning documents;
- setup, installation, deployment and operations guides;
- database schema and migration documentation;
- API references and OpenAPI specifications;
- environment-variable examples and configuration guides;
- contribution, development, testing and release guides;
- security, privacy, moderation and incident response documents;
- support and FAQ content;
- changelog and release notes;
- diagrams, Mermaid graphs and architecture images;
- screenshots and GIFs embedded in documentation;
- PWA installation guides;
- legal and policy pages;
- contest, demo, pitch and product-description materials stored in the repository.

Also search for stale or contradictory product terminology in scripts, comments, package metadata, workflow names and deployment manifests when they influence developer understanding.

For each item, record:

- path;
- purpose and intended audience;
- owner or source of truth if known;
- last meaningful update (Git history where useful);
- product version/commit/date referenced;
- claims made;
- implementation evidence checked;
- status: current / partially stale / stale / contradictory / historical / duplicate / orphaned / generated / externally owned;
- action: update / merge / archive / remove / leave unchanged;
- validation method.

Do not delete a document just because it is old. Determine whether it has historical, legal, operational, audit or compliance value.

---

# 5. PHASE 2 — FIND ALL OUTDATED USER-FACING TEXT IN THE APPLICATION

Documentation is not the only problem. The actual application may contain obsolete copy left behind after features, navigation, layout or workflows changed.

Inspect all active user-facing surfaces, not just the homepage.

## 5.1 Screens and components to inspect

At minimum, inspect all active routes and their shared components, including where present:

- public landing and marketing pages;
- authentication, registration, password recovery and verification;
- onboarding and first-run flows;
- feed and discovery;
- profiles and account settings;
- posts, comments, reactions, reposts and bookmarks;
- search and hashtags;
- groups, channels and communities;
- direct messaging and conversation requests;
- notifications and notification preferences;
- Stories rail, viewer, composer and media editor;
- media upload, attachment and preview flows;
- PWA install, offline, update and permission prompts;
- Trust & Safety and moderation interfaces;
- reports, appeals, restrictions and account status screens;
- admin and operational dashboards;
- billing, plans, limits or external integrations if present;
- help, FAQ, legal, privacy and terms pages;
- loading, empty, error, success and confirmation states.

For each screen, inspect:
- visible title and subtitle;
- body and explanatory copy;
- button labels;
- icon-only control accessible names;
- tooltips and popovers;
- form labels, placeholders and validation messages;
- destructive-action confirmations;
- empty states and suggested actions;
- loading and error states;
- notification/toast copy;
- modal/dialog titles and descriptions;
- keyboard shortcuts and gesture hints;
- screen-reader and accessibility text;
- mobile-specific labels and compact variants.

## 5.2 Find stale terminology and false promises

Search for:
- old product names or former feature names;
- references to removed providers or old database technology;
- buttons referring to screens that no longer exist;
- text claiming a function is automatic when it requires manual action;
- “coming soon” labels for features that are now available;
- feature descriptions for capabilities that were removed or never completed;
- old duration, upload-size, file-format or audience limits;
- outdated privacy descriptions;
- obsolete notification behavior;
- old navigation names;
- placeholder text, lorem ipsum, TODO copy, sample users or fake statistics;
- inconsistent French/English terms;
- spelling, grammar, punctuation, capitalization and tone inconsistencies;
- inaccessible labels such as “click here”, “button”, “icon” or empty `aria-label` values;
- error messages that expose implementation details or secrets;
- copy that promises a successful action before the server confirms it.

Do not perform a blind global find-and-replace. Review every occurrence in context. A term may be intentionally used in a historical document, code example or third-party integration.

## 5.3 Establish a copy style guide

Create or update a concise product voice guide with:

- preferred name for the product and each feature;
- terminology glossary;
- language and locale rules;
- capitalization and punctuation conventions;
- button-label style (short, action-oriented verbs);
- error-message style (what happened, what the user can do next);
- success-message style (only after confirmed success);
- privacy-sensitive language;
- moderation and account-action wording;
- accessibility naming conventions;
- tone: clear, human, direct, respectful and non-generic.

DEVNET must not sound like a generic AI-generated SaaS template. Avoid empty phrases such as “Unlock your potential”, “Experience the future”, “Seamless experience”, “Revolutionary platform”, “Empower your journey”, unless they are genuinely part of an approved brand voice.

Prefer precise, natural French for French UI and idiomatic English where English is intentionally supported. Do not mix languages in one sentence without a product reason.

---

# 6. PHASE 3 — VERIFY EVERY PRODUCT CLAIM AGAINST IMPLEMENTATION

For every documented or visible feature, follow the full implementation path:

1. Find the UI entry point.
2. Confirm the control is reachable in the active application.
3. Trace event handlers and client state.
4. Trace API calls and request validation.
5. Trace authentication and authorization.
6. Trace repositories, database tables and storage providers.
7. Confirm success and error handling.
8. Inspect tests and whether they are actually executed in CI.
9. Confirm required environment variables or external accounts.
10. Check whether the feature works in demo mode and production mode, where both are supported.

Classify each claim accurately.

### Feature-status definitions

**Available:** active user flow, real backend behavior, persistence where required, authorization and meaningful tests are present.

**Available with limitations:** works, but documented constraints exist (format, size, platform, provider, role, locale, etc.). State those constraints.

**Requires configuration:** implementation exists, but an external provider, API key, storage bucket, domain setting or environment variable must be configured.

**Experimental:** connected implementation exists but is not yet reliable or generally enabled. Explain the scope and limitations.

**Internal/admin-only:** feature is real but available only to an authorized internal role.

**In development:** partial implementation exists but the full user journey is not available.

**Planned:** intended future work only. Must not be shown as an available capability.

**Deprecated/removed:** no longer supported or reachable. Explain replacement where relevant.

**Not verified:** implementation or environment could not be inspected sufficiently.

Never change “planned” to “available” because a component or API route has been created.

---

# 7. PHASE 4 — REBUILD THE MAIN README FROM THE REAL PRODUCT

The root README is the principal entry point for developers, contributors, evaluators and future agents. Rebuild or update it only after the inventory and implementation verification are sufficiently complete.

The README should be useful, concise enough to navigate, and accurate. It must not become a marketing brochure or duplicate every detailed guide.

Recommended structure (adapt to the real project):

1. Project name and one-sentence description.
2. Current project status and maturity (accurate, not promotional).
3. What DEVNET does today.
4. Target users and core problem it addresses.
5. Main available features, grouped by user journey.
6. Explicit limitations and provider-dependent capabilities.
7. Screenshots or short demo links that show the current application, not old mockups.
8. Technology stack verified from the current manifest and implementation.
9. High-level architecture diagram matching the current architecture.
10. Repository structure with only meaningful active directories.
11. Prerequisites and supported runtime versions.
12. Local installation instructions that have been tested.
13. Environment-variable reference with safe placeholders and descriptions.
14. Database setup and migration instructions that distinguish local, test, preview and production.
15. Storage, media and external-provider configuration.
16. Development commands copied from actual package scripts.
17. Test commands and what each command really executes.
18. Build and deployment instructions that match current deployment configuration.
19. Security, privacy and Trust & Safety overview, without unsupported guarantees.
20. Known limitations and troubleshooting.
21. Contribution guide link.
22. License and third-party notices.
23. Contact/support links only if verified.

### README requirements

- Do not claim a production deployment unless verified.
- Distinguish the public demo URL from the production URL and preview environments.
- Do not state that a database/provider is active merely because migration scripts exist.
- Never reveal real environment-variable values.
- Do not list commands that do not exist in `package.json` or project tooling.
- Test installation and run commands in a clean, safe local environment where possible.
- Do not promise complete end-to-end tests when only static checks exist.
- Explain setup prerequisites and expected external services.
- Link to detailed docs instead of copying long operational instructions into the README.
- Include the last verification commit/date only when you actually performed the check.

---

# 8. PHASE 5 — RECONCILE ALL TECHNICAL AND OPERATIONAL DOCUMENTATION

Review and update the following categories where they exist.

## 8.1 Architecture documentation

Must match active code:
- application entry points and routing;
- client/server boundaries;
- module boundaries;
- repositories, adapters and ports;
- authentication and authorization;
- session management;
- database provider and failover behavior;
- media storage and upload/download path;
- cache and PWA behavior;
- notifications and realtime behavior;
- Trust & Safety pipeline;
- external integrations;
- background jobs and scheduled tasks.

Diagrams must represent actual flows. Remove or label old designs as historical. Validate Mermaid diagrams where possible.

## 8.2 Database documentation

- Enumerate migrations in actual order.
- Explain current schema from migrations and code, not from an old snapshot.
- Document indexes, constraints, RLS policies and ownership rules where relevant.
- Clearly distinguish local/test/preview/production databases.
- Document how to inspect migration status without applying destructive operations.
- Never include production connection strings or credentials.
- Mark uncertain remote database state as unverified.
- Do not claim that migration count proves production schema state.

## 8.3 API documentation

For each active endpoint document:
- method and path;
- authentication requirement;
- required role/permissions;
- request schema;
- response schema;
- status/error codes;
- rate limits where implemented;
- privacy and data-access rules;
- side effects and persistence;
- idempotency expectations;
- external provider dependencies.

Generate or update OpenAPI only when it can be kept aligned with actual route schemas. Do not generate fake endpoint documentation from route filenames alone.

## 8.4 Environment variables

Inventory every `process.env`, runtime config access and deployment variable. For each variable document:
- exact name;
- required/optional status;
- where it is read;
- which environment uses it;
- safe example value or placeholder;
- behavior when missing;
- whether it contains a secret;
- rotation or security considerations.

Compare the inventory with `.env.example`, `.env.local.example`, deployment settings docs, CI secrets and hosting configuration references. Do not print actual secret values. If the environment cannot be queried safely, say “not verified” rather than guessing.

## 8.5 Deployment and operations

Update only after inspecting the real workflows and config:
- build command;
- start command;
- runtime version;
- platform and region when verified;
- domains and environment separation;
- database connectivity;
- storage configuration;
- cron schedules;
- scheduled cleanup;
- backup and restore procedures;
- rollback procedure;
- incident response;
- monitoring and health checks.

Do not perform production changes during this task.

## 8.6 Testing documentation

List actual test scripts and map each to what it tests. Distinguish:
- static analysis;
- unit tests;
- integration tests;
- API tests;
- database/RLS tests;
- browser tests;
- visual regression tests;
- mobile viewport tests;
- real-device tests;
- manual acceptance tests.

State which tests are run in CI and which are not. Do not represent a viewport emulation as a real iPhone/Safari test.

## 8.7 Security, privacy and Trust & Safety documentation

Reconcile security and safety docs with current implementation:
- authentication and account recovery;
- roles and permissions;
- RLS and API authorization;
- blocking, muting and restrictions;
- content reports;
- moderation queues;
- AI moderation providers, if any;
- human review and appeals;
- data retention and deletion;
- private media access;
- logging and audit trail;
- privacy and PWA cache behavior.

If AI moderation is only planned or a provider is not configured, state that clearly. Do not call a rules-only filter “AI moderation”.

---

# 9. PHASE 6 — UPDATE IN-APP CONTENT WITHOUT BREAKING THE PRODUCT

Create a route-by-route copy audit. Do not update only the most visible pages.

For every active screen, record:
- route;
- main component(s);
- copy currently shown;
- issue found;
- proposed corrected copy;
- reason;
- language/locale;
- accessibility impact;
- test or screenshot used to validate.

### Copy correction rules

**Buttons:** use short verbs and make the action explicit. Examples: “Publier”, “Enregistrer”, “Envoyer”, “Annuler”, “Signaler”. Avoid vague labels such as “OK” when a precise action name is possible.

**Errors:** explain what failed in user language, preserve user input where possible, and offer a safe next step. Do not expose stack traces, SQL errors, internal provider names, file paths, credentials or raw exception messages.

**Success states:** show success only after the server confirms the operation. Do not say “Publié” before publication is persisted.

**Empty states:** explain why the section is empty and offer a relevant next action. Do not use the same generic “Aucun résultat” message everywhere.

**Loading states:** use concise, truthful wording. Avoid fake progress percentages when progress is not measured.

**Moderation states:** explain whether content is pending review, hidden, removed, restricted or appealed. Avoid accusatory language when a decision is not final.

**Privacy copy:** describe actual visibility. Do not promise “private” if content is accessible through public media URLs or cached responses.

**Permissions:** explain why camera, microphone, notifications or location access is being requested, and only request it when the user invokes the relevant feature.

**Accessibility:** every icon-only control needs a clear accessible name; labels must describe the action and not merely the appearance of the icon.

### Localization

If the app supports multiple locales:
- update every locale consistently;
- detect missing translation keys;
- avoid displaying raw translation keys;
- preserve interpolation variables and pluralization;
- do not duplicate a French string into English without translation;
- keep terminology aligned across the glossary.

If only one locale is implemented, do not invent a second localization system as part of this task.

---

# 10. PHASE 7 — SCREENSHOTS, DIAGRAMS AND VISUAL ASSETS

Documentation screenshots can become stale even when prose is correct.

For each screenshot or embedded visual:
1. Identify the route/version it represents.
2. Confirm the screen still exists.
3. Confirm the screenshot is from the current implementation.
4. Check that it contains no real user data, secrets, private messages, tokens or internal hostnames.
5. Replace it with a current sanitized capture if possible.
6. Add a caption and meaningful alternative text.
7. Remove screenshots that no longer describe the product, or move historical images to an archive with an explicit date.

Capture at least the main desktop and mobile journeys where browser tooling is available. Do not fabricate screenshots. If the runtime environment cannot render the app, create a screenshot task and mark the visual validation as not completed.

Do not put generated AI mockups in a README as proof of current functionality.

---

# 11. PHASE 8 — ROADMAP, CHANGELOG AND RELEASE INFORMATION

## Roadmap

A roadmap must represent future work, not act as a stale list of already completed features.

- Compare every roadmap item to current implementation.
- Move completed items to an appropriate changelog/release history with evidence.
- Remove duplicate or abandoned tasks only after preserving relevant history.
- Mark items that are blocked by providers, credentials, legal approval or infrastructure.
- Do not invent dates or promise release timing.
- Keep only approved priorities; distinguish idea, planned, in progress, blocked and completed.

## Changelog

- Use actual commit history and verified release changes.
- Do not fabricate release entries.
- Do not attribute work to people or tools without evidence.
- Separate user-visible changes, developer changes, security fixes and breaking changes.
- If there are no trustworthy historical release notes, start a current changelog from a clearly stated date/commit instead of reconstructing imaginary history.

## Package metadata and PWA metadata

Check and reconcile:
- package name and description;
- version and homepage/repository fields;
- PWA app name, short name and description;
- manifest theme/background colors;
- page titles and descriptions;
- Open Graph and social metadata;
- footer product name and copyright;
- install prompts;
- email sender and notification wording where stored in repository.

Do not alter a legal copyright statement without verifying ownership and project policy.

---

# 12. PERSISTENT TRACKING FILES — REQUIRED

Create or update these files under `docs/maintenance/` (or an established equivalent already used in the repository):

1. `DEVNET-DOCS-INVENTORY.md`
2. `DEVNET-CONTENT-AUDIT.md`
3. `DEVNET-DOCS-CHANGELOG.md`
4. `DEVNET-DOCS-CHECKPOINT.md`

If the Continuous Execution skill already defines compatible tracking files, reuse them instead of duplicating state. Keep one authoritative task ledger.

## 12.1 `DEVNET-DOCS-INVENTORY.md`

Contains every discovered documentation file and its status/action. Include a completion marker for each item.

## 12.2 `DEVNET-CONTENT-AUDIT.md`

Contains route-by-route UI text audit, outdated terminology, inconsistent labels, missing/incorrect accessibility names, and corrected-copy status.

Do not include private user data or credentials.

## 12.3 `DEVNET-DOCS-CHANGELOG.md`

Record each documentation/content change with:
- date;
- commit/hash when available;
- path;
- reason;
- evidence checked;
- validation performed.

## 12.4 `DEVNET-DOCS-CHECKPOINT.md`

Record:
- current branch and HEAD;
- pre-existing dirty files;
- completed phases;
- active phase;
- exact files changed;
- tests/commands run and results;
- unresolved blockers;
- next exact action.

Update checkpoints at the end of each meaningful batch and before stopping for any external dependency or session limit.

---

# 13. AUTOMATED STALENESS CHECKS

Add lightweight checks only where they provide reliable value and fit existing project conventions.

Possible checks:
- detect README commands not present in package scripts;
- compare environment variables referenced in code with documented variables;
- detect missing translation keys;
- detect stale links to removed routes;
- detect unresolved placeholders (`TODO`, `FIXME`, `Lorem ipsum`, sample credentials) in user-facing content;
- detect old provider names in active docs when the provider is no longer used;
- verify internal Markdown links;
- verify referenced screenshot files exist;
- ensure public-facing product claims are backed by a maintained feature-status file.

Do not create a fragile script that flags every intentional historical reference. Support allowlists with comments and scoped paths.

Add an npm script only if the project uses npm scripts and the command is tested. Document exactly what the check can and cannot detect.

A static documentation lint is not proof that documentation is factually correct; human/code evidence review remains required.

---

# 14. VALIDATION REQUIREMENTS

After editing:

1. Verify Markdown links and anchors.
2. Validate Mermaid diagrams where tooling exists.
3. Run spelling/formatting checks available in the repository.
4. Check that all README commands exist.
5. Check environment-variable names against code.
6. Check documented API methods/paths against active routes.
7. Check documented routes against the actual route tree.
8. Check translation key parity when localization exists.
9. Search again for stale provider names, old feature labels and obsolete limits.
10. Search for leftover placeholders and unsupported product claims.
11. Build the application to catch broken imports or syntax caused by copy edits.
12. Run relevant tests, especially routes and UI components whose copy was modified.
13. Run UI/accessibility checks where available.
14. Inspect the final diff for unrelated code changes.
15. Ensure no secrets or private values were added.

For UI copy changes, verify at least:
- the affected screen renders;
- labels fit at narrow mobile widths;
- controls have accessible names;
- translated strings preserve placeholders;
- errors and success messages match actual outcomes;
- copy does not claim unsupported functionality.

If browser execution is available, capture before/after screenshots for affected routes at a narrow mobile viewport and a desktop viewport. If unavailable, state that visual validation was not performed.

---

# 15. ARCHIVE AND DELETION POLICY

Use this order of preference:

1. Update the existing document in place when it is still the right document.
2. Merge duplicate current documents and redirect/link to the canonical one.
3. Move obsolete but historically valuable documents to a clearly named archive path, preserving original dates and context.
4. Delete only clearly generated, redundant, misleading, or abandoned content that has no historical, legal, operational or audit value.

Before deleting any document:
- search for inbound links;
- search for references in CI/scripts;
- verify it is not an official policy, contest rule, legal record, incident record or release artifact;
- preserve necessary history;
- record the deletion and rationale.

Never delete migrations, legal records, incident reports, security evidence or user data as part of this task.

---

# 16. REQUIRED EXECUTION SEQUENCE

Follow this order. Do not start by rewriting README.

## Phase A — State and safety
- inspect Git state;
- read project skills;
- map active product architecture;
- create checkpoints and ledgers.

## Phase B — Inventory
- inventory documents;
- inventory UI routes and copy;
- inventory active feature claims;
- inventory metadata and configuration references.

## Phase C — Evidence verification
- trace features to working implementation;
- verify scripts and environment variables;
- verify APIs, schemas and migrations;
- verify provider dependencies;
- record unverified items.

## Phase D — Canonical product truth
Create or update one canonical current product/feature-status document. For each feature state:
- what it does;
- who can use it;
- where it is reachable;
- dependencies/configuration;
- known limitations;
- evidence/test;
- last verified commit/date.

This document becomes the source for README feature summaries and internal product descriptions. It must not replace implementation evidence.

## Phase E — Technical docs
Update architecture, setup, API, environment, database, operations, test, deployment, security and contribution documentation.

## Phase F — User-facing copy
Audit and correct active application text route by route. Maintain consistent terminology and accessibility.

## Phase G — README and product metadata
Only after the earlier phases, update README, package metadata, PWA manifest, page metadata and other entry points.

## Phase H — Roadmap and historical documents
Reconcile roadmap and changelog; archive or remove stale documents using the deletion policy.

## Phase I — Validation
Run checks, inspect diff, update ledgers and document residual issues.

---

# 17. CONTINUOUS EXECUTION AND STOPPING RULES

Do not stop after the first README rewrite or after updating a few documents.

Maintain a queue of every outstanding item. After completing one task, choose the next unblocked task and continue.

If a session/context/tool limit is approaching:
1. Save all work already completed.
2. Update the checkpoint.
3. Record exact remaining tasks and the next file/command to inspect.
4. Stop only when necessary; do not claim completion.
5. On the next session, read the checkpoint and resume from the first incomplete task.

You cannot override platform session limits, work in the background, or guarantee that an agent will remain active forever. You must instead preserve enough state to resume reliably and avoid pretending that a partial pass is complete.

### Conditions that do NOT justify declaring completion

- README updated but docs untouched.
- Docs updated but UI copy untouched.
- Screenshots updated but links unverified.
- Feature names corrected but feature implementation not checked.
- Only a subset of routes inspected.
- Only Markdown lint passes.
- A build passes but documentation still contradicts code.
- Some docs are inaccessible or generated and the rest is assumed current.
- External provider settings cannot be inspected.

When blocked by access, say exactly what was inaccessible and leave it marked `NOT VERIFIED`.

---

# 18. FINAL ACCEPTANCE CRITERIA

The task is complete only when all applicable conditions are met:

## Repository documentation
- [ ] Every documentation file has an inventory entry.
- [ ] Every active document has been checked against current implementation.
- [ ] Duplicate and contradictory documents are reconciled.
- [ ] Historical/legal/official materials are preserved and clearly distinguished.
- [ ] README accurately reflects the actual product.
- [ ] Setup and run commands have been validated.
- [ ] Environment-variable docs match code without revealing secrets.
- [ ] Architecture diagrams match active flows.
- [ ] API docs match active routes and schemas.
- [ ] Database/deployment docs state what is verified and what is not.
- [ ] Roadmap and changelog do not contain invented history or false statuses.
- [ ] Links and screenshots have been checked.

## User-facing content
- [ ] Every active route has been inspected.
- [ ] Obsolete or misleading text is corrected.
- [ ] Buttons, labels, errors, empty states and confirmations are consistent.
- [ ] Feature descriptions match real behavior and limitations.
- [ ] Accessibility labels are meaningful.
- [ ] Locales/translations are synchronized where applicable.
- [ ] No placeholder or sample text remains in production-facing screens unless intentional.
- [ ] Copy does not expose internal errors or secrets.
- [ ] Copy does not make unsupported security/privacy/AI claims.

## Validation and traceability
- [ ] Build passes, or exact blocker is documented.
- [ ] Relevant tests pass, or failures are documented with evidence.
- [ ] Markdown/link/config validation completed.
- [ ] UI checks completed where tooling exists.
- [ ] Before/after screenshots captured where browser tooling exists.
- [ ] Final diff contains no unrelated changes.
- [ ] Inventory, audit, changelog and checkpoint are updated.
- [ ] Remaining unverified items are explicitly listed.

A project can be reported as complete only if all applicable checkboxes are satisfied. Otherwise report **PARTIALLY COMPLETE** with the exact outstanding list.

---

# 19. REQUIRED FINAL REPORT

At the end, produce a concise but evidence-rich report containing:

1. Repository branch and commit audited.
2. Number of documentation files inventoried.
3. Number updated, merged, archived, removed and left unchanged.
4. Number of active routes inspected.
5. Number of user-facing copy issues found and corrected.
6. Important feature claims corrected because they were unsupported or outdated.
7. README sections changed.
8. Technical documents changed.
9. Screenshots/diagrams refreshed.
10. Commands and tests executed, with results.
11. Files that could not be checked and why.
12. Remaining implementation defects discovered during documentation review.
13. Remaining external/provider/legal blockers.
14. Exact location of the persistent inventory and checkpoint.

Do not claim “all documentation is up to date” when any document or route remains uninspected. Use quantified, truthful language.

---

# 20. EXECUTION PROMPT — START NOW

Read this entire skill and the other DEVNET skills first.

Then inspect the current repository state. Do not rely on previous audit summaries as current truth.

Start with Git status and a full documentation/UI-copy inventory. Create the persistent tracking files before making broad changes.

Work phase by phase. Verify every statement against the code and configuration that currently run. Update the README only after the implementation map is clear. Update every affected technical document and every outdated text in the active application. Preserve historical and legal documents appropriately. Do not fabricate feature status, screenshots, dates, metrics, provider configuration, deployment facts or test results.

Do not stop after the first batch. Continue through the outstanding queue, validate the changes, inspect the final diff, and maintain checkpoints so interrupted work can resume exactly where it stopped.

**Your objective is not to make DEVNET's documentation sound impressive. Your objective is to make every description of DEVNET truthful, current, coherent, complete enough to use, and consistent with the product users can actually access.**
