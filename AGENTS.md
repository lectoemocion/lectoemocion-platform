# LectoEmoción Agent Contract

This is an **agentic-first repository**. Structure it so a capable agent can
locate ownership, understand invariants, make a bounded change, and verify that
change without reconstructing hidden context.

Optimize for strict types, small explicit interfaces, deterministic scripts,
fast feedback, searchable names, durable decisions, and tests at real
boundaries. Avoid ceremony documentation that duplicates code.

Claude Code and Codex read this file directly. Keep one shared instruction source.

Scoped contracts exist for the areas with their own rules — read the one for
where you are working rather than only this file:

- [`packages/AGENTS.md`](packages/AGENTS.md) — shared contracts
- [`apps/player-web/AGENTS.md`](apps/player-web/AGENTS.md) — the player
- [`apps/mobile/AGENTS.md`](apps/mobile/AGENTS.md) — the native shell
- [`scripts/AGENTS.md`](scripts/AGENTS.md) — guardrails

## Product

LectoEmoción is a personalised early-literacy world for Spanish children aged
3–5, sold to schools and directly to families. A framing story unlocks
minigames from a map hub.

Every template ships with product-authored default content and is playable with
no uploads. Adults may upload a child's first name, recognisable photo,
pronunciation recording, and verified initial letter/sound, which **overrides**
those defaults slot by slot. Personalisation is an enhancement, never a
prerequisite. There is no AI-generated content.

**One template is the declared exception**: `name-book` — *El libro de los
nombres* — whose content is the group's roster itself, a letter to a page. It
has no defaults because a book of default names would be a book of invented
children. With no roster its chapter is shown locked with an adult-facing
reason rather than opened onto nothing. Do not read this as licence for a
second such template: `TEMPLATES_NEEDING_ROSTER` in
`packages/template-sdk/src/templateDefinition.ts` is total over every template
and is where that decision is made, once, in the open. See
[ADR 0010](docs/decisions/0010-one-template-may-require-a-roster.md).

Tenancy is Account → Group → child records, where a group is a class or a
family. No layer may assume a group is a school class.

The institutional market comes first, piloted with default content and no child
data at all. Personalisation is enabled per deployment only after that
deployment's privacy artefacts are complete.

One web player runtime serves every surface: the panel's browser on classroom
displays, and an embedded player inside a native Expo shell on phones and
tablets. A template is implemented exactly once. See
[ADR 0003](docs/decisions/0003-runtime-and-animation.md).

Read first:

- `docs/product/platform-design.md`
- `docs/decisions/0001-platform-foundations.md`
- `docs/decisions/0002-firebase-backend.md`
- `docs/privacy/spain-eu-baseline.md`
- the relevant plan under `docs/plans/`

## Repository health

Every change must leave the repository easier to navigate and modify.

- Keep one source of truth for every domain shape and invariant.
- Prefer deletion over compatibility shims or dead code.
- Fix stale documentation in the same change.
- Do not hide known debt in comments. Fix it or record a scoped plan.
- Do not perform unrelated refactors inside a feature or bug fix.
- Use explicit failures; never catch-and-default a broken invariant.

## Planned architecture

```text
apps/mobile/               Expo native shell and embedded player
apps/player-web/           React shell and Phaser 4 player
functions/                 Firebase Functions v2
packages/domain/           domain records and policies
packages/auth-core/        session state machine and sign-in orchestration
packages/resource-schema/  versioned engine-neutral manifests
packages/template-sdk/     template contract
packages/template-catalog/ product-authored resources
packages/firebase/         typed Firebase clients, converters, and services
```

Do not create a directory before its implementation plan reaches that task.

## Architecture invariants

1. Models and resource schemas are authoritative. Data crossing app, service,
   function, or player boundaries uses shared types and runtime validation.
2. Templates and manifests are engine-neutral. They never contain renderer
   objects, executable code, device-pixel coordinates, or Firebase references.
   Templates never read or write progress state.
3. Firebase SDK imports are confined to `packages/firebase/`, `functions/`, and
   narrowly documented app bootstrap files. UI, hooks, Phaser scenes, and
   templates call typed services.
4. Guardrails live at every relevant trust boundary: service validation,
   Firestore/Storage Rules, and Functions for privileged operations. Hiding UI
   is never authorization.
5. Published template and manifest versions are immutable. "Published" means
   reachable by a user — see [ADR 0006](docs/decisions/0006-published-means-reachable.md).
6. No silent fallbacks. Invalid schema versions, missing *default* content, or
   denied access fail closed with a recoverable adult-facing error. Missing
   *personalised* media is the one declared exception: it falls back to default
   content and playback continues.

### Every invariant is enforced

An invariant nothing checks is a suggestion, and suggestions decay. Each of the
above has an executable guardrail; `pnpm guardrails` runs them all, and
`pnpm check` includes them.

| Invariant | Enforced by |
|---|---|
| 2 — engine-neutral contracts | `scripts/check-engine-neutral.mjs` |
| 2 — templates never read progress | `scripts/check-progress-boundary.mjs` |
| A child's namespace comes only from a profile id | `scripts/check-child-namespace.mjs` |
| 3 — Firebase boundary | `scripts/check-firebase-boundary.mjs` |
| 4 — adult area behind its gate | `scripts/check-adult-gate.mjs` |
| 5 — immutable published versions | `packages/template-catalog/src/publishedVersions.test.ts` |
| Privacy — media and logging | `scripts/check-privacy.mjs` |
| Strict typing | `scripts/check-strict-types.mjs` |
| Chrome sounds match their committed format | `scripts/check-audio-assets.mjs` |

**When you add an invariant, add its check in the same change.** The rules
themselves live in `scripts/rules.mjs` and are unit-tested by
`scripts/rules.test.ts`, which proves each one flags a real violation and
accepts legitimate code. A guardrail without that test is decoration.

Do not weaken a guardrail to make a change pass. Either the change is wrong, or
the invariant has genuinely changed — in which case update the invariant, its
check, its test, and the documentation together.

## Typing

Strict typing is a design tool here, not a formality. `tsconfig.base.json`
enables `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`noImplicitReturns`, `noFallthroughCasesInSwitch`, and
`noPropertyAccessFromIndexSignature`.

- **No `any`, `@ts-nocheck`, or bare `@ts-ignore`.** Use `unknown` and narrow at
  the boundary. Enforced by `scripts/check-strict-types.mjs`.
- **Identifiers are branded.** `AccountId`, `GroupId`, `ChildRecordId`,
  `MediaAssetId`, `TemplateId`, and `ResourceId` are nominal types from
  `@lectoemocion/domain`. Construct them with the matching constructor; never
  cast a raw string. Passing a group id where a child id belongs is a
  compile error.
- **Discriminated unions get an exhaustiveness guard.** End every switch over a
  union with `default: assertNever(value, "description")`. Adding a member then
  breaks compilation at every site that must handle it, instead of silently
  falling through to the last branch.
- **Make illegal states unrepresentable.** Prefer a type that cannot express the
  invalid case over a runtime check that rejects it. A personalisation slot and
  its default content are one object (`ParticipantSlotSchema`), so "slot without
  a default" is a compile error rather than a test failure, and `resolveSlot`
  returns content rather than optional content, so the fallback cannot be
  skipped.
- **Derive types from schemas.** Manifest types come from the TypeBox schema via
  `Static<typeof Schema>`. Never hand-write a second declaration of a shape that
  a schema already defines.

There is no ESLint. `typescript-eslint` does not support TypeScript 7, which
this repo pins; the guardrail scripts cover what those rules would have. Revisit
when that support lands.

## Privacy and test data

Real child data is prohibited in development, tests, screenshots, fixtures,
logs, analytics, issue reports, and source control.

- Use synthetic names, generated avatars, and synthetic/silent audio.
- Never log names, media URLs, photos, recordings, tokens, or raw manifests.
- Child media is private; public URLs and security-by-unlisted-link are banned.
- Children never receive Firebase Authentication accounts.
- Analytics, Crashlytics, advertising identifiers, facial recognition,
  transcription, voice cloning, and model training are off by default.
- Deletion is a product capability, not an operational afterthought.
- Sensitive-data changes require privacy, authorization, retention, logging,
  and deletion review.

## Firebase

- Adults — teachers or parents — authenticate with Firebase Authentication.
- Firestore, Storage, and Functions use `europe-southwest1` unless an ADR
  explicitly changes the region.
- New collections or storage paths require, in the same change: shared model,
  runtime converter/validator, typed service, Rules, emulator tests, indexes
  where needed, and deletion behaviour.
- Cross-user, multi-document, or privileged writes belong in Functions.
- Functions triggered by events are idempotent.
- Never deploy or create cloud resources without explicit user authorization.

## Setup

From a fresh clone:

```bash
mise install                  # Node from .nvmrc; pnpm from packageManager, via corepack
pnpm install
pnpm check
```

Device work also needs the Android SDK — WSL2 drives Android Studio's on the
Windows host, native Linux uses `~/Android/Sdk` (or `ANDROID_HOME`). See
[`apps/mobile/AGENTS.md`](apps/mobile/AGENTS.md).

## Development discipline

- Package manager: `pnpm`; do not introduce npm or yarn lockfiles.
- New production behaviour follows RED → GREEN → REFACTOR.
- A bug fix starts with a failing regression test reproducing the defect.
- Test the smallest public boundary that proves behaviour; avoid tests coupled
  to implementation details.
- No `.skip`, `xit`, exclusion-list additions, hook bypasses, or muted failures.
- Before claiming completion, run `pnpm check` and inspect its output, plus
  `pnpm test:e2e` when the change touches the player.

## Commands

Run `pnpm commands` for the index. The one that matters is **`pnpm check`** —
guardrails, typecheck, tests, and build, in that order. It is the same gate CI
runs.

### Long-lived processes

**Metro and the player's dev server are yours to run** (decided 2026-10-31,
user) when the task needs the app on a device — to verify a change, read its
logs, reproduce a bug. Check their ports are free first (`pnpm mobile` reports
both; if the user's servers already hold them, use theirs), run them in the
background (`pnpm dev`, `pnpm mobile:start`), and stop them when you are done:
a server you leave running holds the port the user's next session needs.

Still off-limits — these run until interrupted, and the user owns that loop:

- `firebase emulators:start` as a standalone session.
- Any watch-mode test runner.
- `pnpm mobile:lan`, which puts the dev server on the network.

If you need output from one, ask the user to run it and paste the relevant
lines. Ephemeral, self-terminating runs — `pnpm check`, `pnpm test`,
`pnpm test:e2e` — are yours to run freely.

Never deploy or create cloud resources. That requires explicit authorization
every time; prior approval does not carry over.

## Documentation lifecycle

Use the `managing-plans-lifecycle` skill.

- `docs/plans/ideas/`: proposed or unresolved.
- `docs/plans/ready/`: approved and fully planned.
- `docs/plans/ongoing/`: implementation in progress, with `Priority`, `Gate` and
  `Next` under the title (agent-plans v2), plus `Landed` (none/dev/beta/prod): the
  furthest environment where its code is live.

<!-- plans:landed -->

- `docs/decisions/`: durable rationale after decisions ship. Each opens with a
  `Summary`/`Binds`/`Recheck` block; `docs/decisions/_index.md` is generated by
  `node ~/githubs/agent-skills/scripts/decisions-index.js` and is read before
  proposing anything in an area.

Do not create `docs/superpowers`, archive completed plans, or invent another
lifecycle taxonomy.

## Git

- Preserve unrelated user changes.
- Never use destructive git commands or broad staging.
- Use conventional commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`,
  `build:`, and `chore:`.
- Do not bypass hooks or amend commits unless explicitly requested.
- Do not push, open a PR, deploy, or create remote resources without explicit
  authorization.

### The primary checkout stays on `main`

The repository root is the user's editor workspace. Switching its branch
changes what the user is looking at, mid-thought, without warning.

**Never run `git checkout <branch>`, `git switch <branch>`, or anything else
that moves `HEAD` in the repository root.** To work on a branch, add a
worktree:

```bash
git worktree add .worktrees/<short-name> -b <type>/<short-name>
```

Then do all work inside `.worktrees/<short-name>/`. Merging back:

```bash
# from the repository root, which is already on main
git merge --ff-only <type>/<short-name>
git worktree remove .worktrees/<short-name>
git branch -d <type>/<short-name>
```

`.worktrees/` is gitignored. Remove a worktree once merged; do not leave
abandoned ones behind.

Run `pnpm install` inside a new worktree before verifying — it has its own
`node_modules`.

Exception: committing directly to `main` in the root is acceptable for a small,
self-contained change the user has asked for in the current turn. Anything
speculative, long-running, or parallel gets a worktree.

## Be proactive

<!-- base:proactive -->
You're expected to **propose improvements, not just execute tasks**. End your response with a one-line suggestion (or inline diff if the change is under ~10 lines) when you notice:

- **Repeated manual ops (2+ times)** → a script or task-runner target.
- **Encodable workflow** (a release, a debug recipe, a verification loop) → skill under `.agents/skills/<name>/SKILL.md`.
- **Convention used in 3+ places but undocumented** → addition to the `AGENTS.md` for that tree, or a new deeper one so agents working there don't load the whole root file.
- **Single source of truth violated** (a duplicated constant, path, id or enum) → consolidate in the same PR if small, propose a follow-up if not.
- **Docs contradicting code** → fix or delete the doc; don't work around it.
- **Shipped plan still in `docs/plans/ongoing/`** → retire it as the `managing-plans-lifecycle` skill says: delete by default, keep only rationale nobody could re-derive.
- **Code touched without tests** → propose adding the missing coverage.
- **Friction with tooling** (slow command, repeated permission prompts, missing alias) → propose the fix.
- **The same correction a second time** → propose the script, lint or check that makes the mistake impossible, before another written rule. Nothing fails when an agent skips a sentence.

Soft proposals are the default — the user accepts or declines. Don't pre-implement large refactors uninvited; surface, then wait.
<!-- /base:proactive -->

Here, also:

- **An invariant with no guardrail** → propose the check and its rule test.
- **A guardrail that would not have caught the bug you just fixed** → propose
  strengthening it.

## Autonomy contract

<!-- base:autonomy -->
**The user is a decider, not a merge gate.** A change should cost them two messages: their request, and one decision. The `ship-a-feature` skill owns the full procedure — front-load every business and technical question into ONE message with your recommended pick on each, take `go` as "all your picks", then implement and land without further check-ins.
<!-- /base:autonomy -->

Read the code first. No drip-feed of clarifying questions, no mid-flight progress reports.

- **`ship-a-feature` and `managing-plans-lifecycle` are shared, not local.**
  `ship-a-feature` is a symlink into `.agents/_shared`, a committed copy of
  [agent-skills](https://github.com/ghostaff-ai/agent-skills) (pin:
  `.agents/_shared/VENDORED.md`); `managing-plans-lifecycle` is vendored from agent-plans
  (see `.agents/README.md`). Both are shared with other repos. **Do not edit them to fix
  something about this repo** — they carry procedure only. Every LectoEmoción-specific
  value lives here and in `.agents/land.config.json`.
- **Land with `pnpm pr:land`**, never a hand-rolled `gh pr merge` — the script
  carries the vacuous-green, staleness and hard-stop checks a manual merge
  silently skips. Run it, act on the exit code, run it again: `0` merged ·
  `10` CI red · `20` review requested changes · `30` **hand to a human** ·
  `40` preflight failed.
- **`main` is the trunk, and it is not auto-deployed.** `check.yml` is the only
  workflow and it only tests; shipping is a deliberate `pnpm deploy:player`. So
  a merge here reaches the trunk, not users — the earlier claim that `main`
  "is production" was wrong in the way that mattered, because it was the stated
  reason for keeping a human in the merge.
- **A green PR merges itself.** On an explicit decision (2026-08-22) the agent
  merges without a human. Say plainly what that costs: no `ai-review` reviewer
  is wired here yet, so **nothing reads the diff but the test suite** — a weaker
  bar than requiring a review, not an equal one, and this repo has no staging
  branch to catch what slips through. Two things bound it: the hard stops below
  still never self-merge, and no merge ships anything by itself. Restore
  `requireApprovingReview: true` in `.agents/land.config.json` the day reviews
  start landing here; it matters more here than in the repos that have a
  staging branch.
- **Reviews can only reach this repo by poll.** ordago gets an immediate trigger
  from a `request-review` job calling homelab's reusable workflow. That is
  impossible here: **this repo is public and homelab is private**, and a public
  repo cannot call a private repo's reusable workflow. GitHub resolves the callee
  when it *creates* the run, before evaluating job-level `if` — so such a job is
  not inert-until-enabled, it fails the whole workflow to load and takes `check`
  and `e2e` down with it. Don't add one back; it was tried on 2026-08-22 and run
  `32594747047` completed with zero jobs. What is actually missing is an entry
  for this repo in homelab's `personal/agent-review.yml`.
- **Hard stops — never self-merge, however green:** `scripts/check-*.mjs`,
  `scripts/guardrails.mjs`, `scripts/rules.test.ts`, any `*.rules`, and
  `firebase.json`. Weakening a checker is how an invariant dies quietly, and a
  gutted checker still passes — so "green" is exactly the wrong signal there.
  The enforced list is `.agents/land.config.json`; keep it in step with the
  "Every invariant is enforced" table above.
- **A red lane is not automatically your bug.** Read the log before changing
  code. Inventing a fix to satisfy broken infrastructure is worse than a red
  build.

`superpowers:brainstorming`'s one-question-per-message rule and
`superpowers:finishing-a-development-branch`'s stop-and-ask merge menu are
**superseded by `ship-a-feature`** here. Every other superpowers skill still
applies.

## UI and UX

<!-- base:ui -->
Minimal by default: every screen asks as little of the person's attention as it can. The
repo's own design system, tokens and brand kit win wherever they differ from this.

- **One main action per screen.** Everything else on it is visibly quieter.
- **Show what most people need; fold the rest.** Advanced options, long lists and rare
  settings sit behind a "more", a details row or a second screen. Never fold what people
  use on every visit.
- **Fewer choices, good defaults.** Preselect the likely option. Keep the visible choices to
  about five to seven; past that, group, search or fold.
- **Remove before adding.** A new element earns its place; merging or deleting an existing
  one comes first.
- **Reuse what the app already has**: its components, tokens, spacing and patterns, no
  one-off styles. A new screen works the way the others do.
- **Hierarchy from spacing and type size, not boxes, borders and colour.** One accent
  colour, two or three text sizes per screen.
- **Plain words.** Buttons are verbs ("Save", "Send invite"). No jargon or internal names.
  An empty screen says what to do next.
- **Every state is designed**: loading, empty, error and success. An error says what
  happened and how to fix it, next to where it happened.
- **Accessibility is the floor.** Readable contrast, a visible focus, labels on icon-only
  buttons, tap targets of at least 44 px, everything reachable by keyboard on the web, and
  motion that respects the reduced-motion setting.
- **Motion only explains a change** (where something came from or went), and stays short.
- **Review web UI against Vercel's Web Interface Guidelines** before calling it done: read
  `https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md`
  and check the changed files against it. Native screens take the rules that apply.
- **A public landing page may be bolder.** There the `frontend-design` skill sets the look;
  the product's own screens stay minimal.
<!-- /base:ui -->

## Shared agent setup

<!-- base:setup -->
`AGENTS.md` is the shared instruction entry point. Project skills live in
`.agents/skills/`; `.claude/skills` points to that directory. See
[`.agents/README.md`](.agents/README.md) for discovery requirements and dependencies.

Text between `<!-- base:… -->` markers in this file is a copy of a section of
[agent-skills `base/`](https://github.com/ghostaff-ai/agent-skills/tree/main/base).
Change it there, never here: the next sync overwrites a local edit.
<!-- /base:setup -->

## Lessons our decisions paid for

<!-- base:principles -->
Lessons several repos paid for, each recorded as a decision there. They hold in any repo:

- **A rule holds only if something fails when it is broken.** When a decision or an incident gives a rule, add the test, lint or check that makes breaking it fail; prose alone drifts.
- **Guards fail closed.** A check that cannot find its input, a health probe that errors, an approval that times out: each answers "no", never "skipped" or "fine". A checker that says clean while the problem stands is worse than a noisy one.
- **One source per fact.** When two copies must exist (a mirrored list, a rule in code and in a config), a test compares them; separate tests for each copy let them drift.
- **Observe, don't infer.** Read state from the system that holds it, and say when. A green suite against a stub proves the stub; a real dependency gets a check against the real thing.
- **Non-production never reaches a real person.** Mail, push and messages from dev or beta are blocked by a check keyed on something environments never share.
- **Identifiers are permanent.** An id, slug or link once assigned, printed or shared is never reused or moved; when unsure whether two records are one, keep two.
- **Loops that spend need a stop and a pulse.** A background or paid loop stops itself after unproductive rounds, and shows it is alive; a silent crash looks like a quiet idle.
- **Amend the rule, not the margin.** When a decision changes, rewrite its rule; a note on top is what the next reader skips.
<!-- /base:principles -->
