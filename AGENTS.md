# AGENTS.md

<!-- devkit:agents v1 -->
<!-- managed by devkit v1: edit in https://github.com/neoromantic/devkit/blob/main/agents/AGENTS.shared.md -->

## Shared rules (devkit)

These rules apply to people and coding agents in every repo that uses
[devkit](https://github.com/neoromantic/devkit). Project rules follow in `## Project` below.
Where they conflict, the project section wins.

### Data

- Use only made-up data in tests, fixtures, examples, docs and screenshots. No real people, chats,
  phone numbers, tokens, session files or local paths such as home directories.
- Never commit `.env` files with values, or credentials; `.env.example` and password-manager
  reference files are fine. Tests run offline by default; live API tests are opt-in and read
  their credentials from the environment.

### Commands

Use the project section's native commands for checks, offline tests and builds:

- Bun: `bun run <script>` (`check`, or `lint` and `typecheck`; `test`, `test:e2e`, `build`).
  `bun fmt` formats; `check` fails on unformatted code and on lint errors.
- Python: the documented `uv run` / `uvx` commands, such as pytest, unittest and ruff.
- Go: the documented `go` commands from `go.mod`. Do not add Bun wrappers for Python or Go.
- Use Bun, uv or Go modules for installs. Use npm only for `npm publish` and `npm view`.

### Code

- Make the smallest change that works, then make it smaller. No drive-by refactors.
- Validate input at the boundaries (CLI arguments, HTTP, files, environment) and trust it
  inside: no fallbacks or checks for states that can't happen, no compatibility code for
  callers that don't exist. Published interfaces change only as the release procedure allows.
- No helpers or abstractions for logic with a single caller. More in the
  [code patterns standard](https://github.com/neoromantic/devkit/blob/main/docs/standards/code-patterns.md).
- Where a `package.json` has a `mirrors` script, run `bun run mirrors` after committing a
  TypeScript change: import each repeat it prints from its `source`, or keep the copy and say why
  in the pull request ([Coherence](https://github.com/neoromantic/devkit/blob/main/docs/standards/coherence.md)).

### Definition of done

- The change works end to end and the project's applicable checks and tests pass locally.
  Verify with targeted checks and builds for what changed; wait for a full CI run only when the
  task needs its result. Required checks still gate the merge.
- README, docs and affected demos change with the behaviour they describe; follow the
  [product content standard](https://github.com/neoromantic/devkit/blob/main/docs/standards/product-content.md).
- No new warnings, no commented-out code, no stray debug output.
- JS and TS follow the [lint and format standard](https://github.com/neoromantic/devkit/blob/main/docs/standards/lint-format.md):
  no prose comments (rationale goes in the PR), tests beside their code, no mocks of the code
  under test, no fixed sleeps or retries. Fix the code; exceptions go in `bunfig.toml`.
- A test names the behaviour it protects and fails on a believable bug. Strengthen the test that
  owns a contract instead of adding another; delete tests that repeat one or restate the code.
  Tests run in parallel workers, each with its own temp dir, port, database and environment
  ([testing standard](https://github.com/neoromantic/devkit/blob/main/docs/standards/testing.md)).
- A pull request's CI runs one runtime version and only the jobs its diff can affect; other
  versions and platforms run after merge, on a schedule or on request
  ([CI speed standard](https://github.com/neoromantic/devkit/blob/main/docs/standards/ci-speed.md)).

### Commits and releases

- Conventional Commits: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `ci:`.
  A breaking change adds `!` (`feat!:`) and a `BREAKING CHANGE:` footer. In a monorepo the
  scope names the workspace (`feat(web):`). With squash merges the pull request title is the
  commit title and follows the same format.
- One logical change per commit. Never rewrite published history or force-push `main`.
- Follow the project's documented release procedure, including any owner-only steps. It defines
  versioning, tags, changelog and delivery (release, skill revision or production deployment).

### Files

- Don't add planning or progress files (`progress.md`, `docs/plans/`). Plans live in issues.
  `ROADMAP.md`, if present, is a short "Known gaps" list that links issues.
- Don't add agent hooks that rewrite tracked files.
- `AGENTS.md` is the canonical instruction file. `CLAUDE.md` contains only `@AGENTS.md`.
- Files marked "managed by devkit" (this block, `SECURITY.md`, `CONTRIBUTING.md`, the PR
  template, `.gitleaks.toml`, `.github/zizmor.yml`, `renovate.json`, `lefthook.yml`, the
  CI stub, the `devkit:lint` block in `bunfig.toml` and the usage telemetry
  clients) are synced from devkit. Change them there, not here.

<!-- /devkit:agents -->

evals is in maintenance mode: bug fixes and dependency updates only, no new features, no promotion. Don't change the default `Facts()` judge model.

## Repo Workflows

- Runtime requirement: Bun `>=1.3.9` (see `README.md` and `src/run.ts`).
- Eval discovery runs `**/*.eval.ts` from the current working directory (`src/run.ts`).
- The runner loads `.env` and `.env.local` before starting Bun tests, with `.env.local` overriding `.env` (`src/runner.ts`).
- Local Bun self-imports must resolve to the `src` entrypoints so eval suites and `src/preload.ts` share the same collector singleton.
- Interactive selection mode is available via `bun run eval:select`, `goodit-evals select`, and `goodit-evals interactive` (alias).
- `bun run eval:select` requires a TTY (interactive terminal) because it renders the Ink selector.
- When saved baselines exist, the interactive selector shows per-file wall/work/token estimates and a focused suite breakdown (`src/selector.ts`).
- `--filter` / `--eval-filter` narrows discovered eval files by case-insensitive substring before running or opening the interactive selector (`src/cli.ts`).
- Eval-only flags accept `--flag=value` assignment syntax, e.g. `--filter=text`, `--verbose=true`, and `--json=no` (`src/cli.ts`, `src/cli.test.ts`).
- `bun run eval:select` still passes remaining args through to `bun test`, so interactive selection can be combined with flags like `--test-name-pattern` (`src/run.ts`, `src/cli.ts`).
- `bun run release` also accepts `--skip-push`, `--bump <patch|minor|major>`, and `--from-ref <ref>` for local-only release prep, manual bump override, and explicit release anchors (`scripts/release-args.ts`).
- If you touch `package.json` exports, `src/preload.ts`, `src/run.ts`, `src/runner.ts`, or reporting code, verify human-readable eval output with `bun run eval -- --test-name-pattern "Country Capitals"` against `examples/capitals.eval.ts`.

## Commands

- `bun run eval`
  - Runs `bun src/run.ts` and executes discovered eval suites.
- `bun run eval:select`
  - Opens the interactive selector, then runs only the chosen eval files.
- `bun run eval:select -- --test-name-pattern "<suite>"`
  - Opens the interactive selector, then runs the chosen eval files with Bun test name filtering.
- `bun run eval -- --test-name-pattern "<suite>"`
  - Filters eval tests by Bun test name pattern (pass-through args in `src/run.ts`).
- `bun run eval -- --filter "<text>"`
  - Narrows discovered eval files by case-insensitive substring before running them (`--eval-filter` also works).
- `bun run eval -- --verbose`
  - Enables verbose scorer diagnostics (`--verbose` / `--eval-verbose`).
- `bun run eval -- --json`
  - Emits machine-readable JSON report (`--json` / `--eval-json`).
- `bun run eval:update`
  - Updates baselines (`UPDATE_BASELINE=1 bun src/run.ts`).
- `bun run eval:update -- --test-name-pattern "<suite>"`
  - Updates baselines only for matching eval tests.
- `bun run test`
  - Runs framework and release tests (`bun test src/*.test.ts scripts/*.test.ts`).
- `bun fmt`
  - Formats the repo (`[fmt]` in `bunfig.toml`; `.prettierignore` lists paths it leaves alone).
- `bun run check`
  - Runs `bun fmt --no-script --check`, `lint`, `typecheck` and `check:knip`; CI runs this.
- `bun run lint`
  - Runs `bun lint` with the landmines rules (settings and exceptions in `bunfig.toml`).
- `bun run typecheck`
  - Runs TypeScript checks (`tsc --noEmit`).
- `bun run check:knip`
  - Runs Knip (`knip.json`): unused files and dependencies, unlisted or unresolved imports.
    Exports are public API and not checked. `examples/*.eval.ts` are entries, run by `bun run eval`.
- `bun run build`
  - Builds `dist` and rewrites emitted local import specifiers.
- `bun run clean`
  - Removes build/cache artifacts (`dist`, `.turbo`, `*.tsbuildinfo`).
- `bun run release -- --dry-run`
  - Previews the next release without changing files.
- `bun run release:dry-run`
  - Equivalent dry-run entrypoint for the release workflow.
- `bun run release`
  - Prepares changelog/docs, validates, commits, tags, and pushes a release from a clean `main` checkout.
- `bun run release -- --skip-push`
  - Prepares changelog/docs, validates, commits, and tags a release without pushing `main` or the tag.

## CLI Entrypoint

- `goodit-evals` maps to `bin/goodit-evals`, which shells into `bun src/run.ts`.
- `goodit-evals run` is an explicit alias for the default eval run flow.
- `goodit-evals select` opens the interactive selector flow from the published CLI.
- `goodit-evals interactive` is an alias for `goodit-evals select`.
