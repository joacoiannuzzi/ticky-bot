# Ultracite Code Standards

This project uses **Ultracite**, a zero-config preset that enforces strict code quality standards through automated formatting and linting.

## Quick Reference

- **Format code**: `bun x ultracite fix`
- **Diagnose setup**: `bun x ultracite doctor`
- **Run all checks**: `bun run check`

Biome (the underlying engine) provides robust linting and formatting. Most issues are automatically fixable.

### Automated Code Quality Scripts

The following scripts enforce code conventions:

| Script | Command | What it checks |
|--------|---------|----------------|
| Type checking | `bun run check-types` | TypeScript compilation errors |
| Linting | `bun run lint` | Biome/Ultracite linting rules |
| Immutability | `bun run check:immutable` | Disallows `let`/`var`, mutations |
| Code style | `bun run check:code-style` | Combined check for patterns below |

The `check:code-style` script (in `scripts/checks/`) enforces:
- **no-casts**: Disallows type assertions (`as Type`) except `as const`
- **no-switch**: Disallows switch statements (use `ts-pattern`)
- **no-throw**: Disallows `throw new Error()` (use `neverthrow` Result or a typed error class)
- **no-try-catch**: Disallows try-catch blocks (use `neverthrow`)

Run `bun run check` to execute all checks at once.

---

## Development Server

Start the dev server from the project root:

```bash
bun run dev
```

This project uses **portless** to assign stable local hostnames instead of raw ports. The dev server URL depends on the current git worktree:

| Context | URL |
|---------|-----|
| Main worktree | `http://ticky.localhost:1355` |
| Feature worktree (branch `feat/cool-thing`) | `http://cool-thing.ticky.localhost:1355` |

The hostname is derived from the git branch name (with common prefixes like `feat/`, `wt/` stripped). Worktree names are nested under `ticky.localhost` so auth cookies are shared across all worktrees. Vite runs underneath on `127.0.0.1` with a dynamic port managed by portless — **do not use `localhost:3001` directly**; always use the portless URL shown in the terminal when the server starts.

### Per-Worktree Database

Each git worktree gets its own Postgres database so schema migrations and test data don't interfere across worktrees. The database name is derived from the branch: `ticky_bot_<sanitized_branch>` (e.g. `ticky_bot_cool_thing` for `feat/cool-thing`).

**How it works:**
- `scripts/worktree-setup.sh` (runs on worktree creation via post-checkout hook) creates the DB via `createdb` against the Docker pgvector Postgres (`localhost:54333`), copies `.env` with an overridden `DATABASE_URL`, and runs `scripts/seed-db.ts` to populate dev data.
- The main worktree keeps using `ticky_bot` — no changes to its `.env`.
- Migrations run automatically on first import of `@ticky-bot/db`.

**Cleanup:** When removing a worktree, run `bash scripts/worktree-cleanup.sh <path-or-branch>` to drop its database. To find and drop all orphaned databases (from worktrees that no longer exist), run `bun run db:prune` (dry-run) or `bun run db:prune --force`.

**Seed data** (`bun run db:seed`):
- Admin user: `admin@ticky.bot` / `admin@ticky.bot`
- Default organization with the admin as owner
- Sample agent sessions (completed, cancelled)
- Sample org settings and todo items

The seed script is idempotent — it skips if seed data already exists.

### Testing UI Changes

After making UI changes, always verify them visually using `agent-browser`:

1. Check if the dev server is already running (look for background tasks or processes on port 1355). If not, start it with `bun run dev` in the background.
2. Open the portless URL with `agent-browser open http://ticky.localhost:1355` (or the worktree-specific URL).
3. Use `agent-browser snapshot -i` to inspect the page and verify your changes look correct.

---

## Core Principles

Write code that is **accessible, performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Always specify function parameter and return types explicitly
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Use arrow functions for callbacks and short functions
- Use `map`, `filter`, `reduce`, `flatMap` instead of imperative loops or `.forEach()`
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` exclusively; never use `let` or `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` for simple sequential flows; use neverthrow `ResultAsync` chaining for error-tracked operations
- Never use `try-catch`; use `ResultAsync.fromPromise()` to convert throwing APIs
- Don't use async functions as Promise executors

### React & JSX

- Use function components over class components
- Call hooks at the top level only, never conditionally
- Specify all dependencies in hook dependency arrays correctly
- Use the `key` prop for elements in iterables (prefer unique IDs over array indices)
- Nest children between opening and closing tags instead of passing as props
- Don't define components inside other components
- Use semantic HTML and ARIA attributes for accessibility:
  - Provide meaningful alt text for images
  - Use proper heading hierarchy
  - Add labels for form inputs
  - Include keyboard event handlers alongside mouse events
  - Use semantic elements (`<button>`, `<nav>`, etc.) instead of divs with roles

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Use `neverthrow` `Result` and `ResultAsync` types for all error handling
- Never use `throw new Error()` or `try-catch`; use Result types instead
- Framework-required throws are acceptable (`ORPCError`, `redirect`, custom error subclasses)
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting
- Prefer simple conditionals over nested ternary operators
- Group related code together and separate concerns

### Security

- Add `rel="noopener"` when using `target="_blank"` on links
- Avoid `dangerouslySetInnerHTML` unless absolutely necessary
- Don't use `eval()` or assign directly to `document.cookie`
- Validate and sanitize user input

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops
- Prefer specific imports over namespace imports
- Avoid barrel files (index files that re-export everything)

### Framework-Specific Guidance

**React 19+:**

- Use ref as a prop instead of `React.forwardRef`

---

## TypeScript & Functional Programming Standards

These rules apply to all `*.ts` and `*.tsx` files and are consistent with the Core Principles above.

### Type Safety

- Always specify function parameter and return types
- Never use `any`; use `unknown` only with narrowing
- Never use type assertions (`as Type`); use type guards and type narrowing instead
- Implement proper runtime type guards (e.g., `isAppError()`, `isJiraApiError()`)
- Use Zod schemas to validate external data (API responses, user input)
- Use `as const` for immutable literal types

```typescript
// Bad - type assertion
const status = getAppErrorStatusCode(error as AppError);

// Good - type guard
if (isAppError(error)) {
  const status = getAppErrorStatusCode(error); // error is narrowed to AppError
}
```

### Immutability

- Use `const` only; do not use `let` or `var`
- Do not mutate objects or arrays (`push`, `pop`, `splice`, direct property assignment); return new values instead
- Use `readonly` and `Readonly<T>` for immutable data structures
- Consider `Object.freeze()` when true immutability is required

### Functional Programming

- Prefer expressions over statements; avoid mutable control flow
- Write pure functions without side effects when possible
- Keep functions short and single-purpose (ideally under 20 lines)
- Break complex operations into smaller, composable functions
- Use `map`, `filter`, `reduce`, `flatMap`, `reduceRight` instead of loops
- Use early returns to reduce nesting and improve readability

### Error Handling with neverthrow

- Use `Result<T, E>` and `ResultAsync<T, E>` for all error handling
- Never use `try-catch` blocks
- Define explicit error types (use `AppError` from `@bot/utils/errors`)
- Chain operations with `map`, `mapErr`, `andThen`, `orElse`
- Handle errors explicitly with `isErr()` checks or `orElse()`
- Convert promises with `ResultAsync.fromPromise()` or `Result.fromThrowable()`
- Combine async results with `ResultAsync.combine()`
- Use `ResultAsync.fromSafePromise()` for promises that never reject

### Typed Error System (Discriminated Unions)

Use discriminated unions for errors, not classes. Each error type has its own typed fields:

```typescript
// Error types use _tag for discrimination
interface JiraApiError {
  readonly _tag: "JiraApiError";
  readonly message: string;
  readonly cause?: Error;        // typed as Error, not unknown
  readonly statusCode?: number;  // type-specific field
  readonly errors?: readonly string[];
}

// Union of all error types
type AppError =
  | SlackApiError
  | GitHubApiError
  | JiraApiError
  | ConfigError
  | ValidationError;
```

- Use `createSlackError()`, `createJiraError()`, etc. to construct errors
- Use `isAppError()` type guard to check if an unknown value is an AppError
- Use `isJiraApiError()`, `isSlackApiError()`, etc. for narrowing specific types
- Use `getStatusCode()`, `toDetailedMessage()` utilities for common operations

### Pattern Matching with ts-pattern

Always use `ts-pattern` instead of switch statements for exhaustive pattern matching:

```typescript
// Bad - switch statement
switch (error._tag) {
  case "JiraApiError":
    return error.statusCode;
  default:
    return undefined;
}

// Good - ts-pattern
import { match, P } from "ts-pattern";

match(error)
  .with({ _tag: "JiraApiError" }, (e) => e.statusCode)
  .with({ _tag: "UnauthorizedError" }, (e) => e.statusCode)
  .otherwise(() => undefined);
```

Use `ts-pattern` for:
- Exhaustive matching on discriminated unions
- Complex conditional logic
- Type narrowing in expressions

Use `P.when()` for custom predicates:

```typescript
match(error)
  .with(
    { _tag: "JiraApiError", errors: P.when((e) => e && e.length > 0) },
    (e) => `Errors: ${e.errors?.join(", ")}`
  )
  .otherwise(() => undefined);
```

### Zod vs ts-pattern Usage

**Zod** - For validating unknown/external data:
- API responses
- User input
- Database results
- JSON parsing

**ts-pattern** - For matching already-typed data:
- Discriminated unions (like `AppError`)
- Exhaustive pattern matching
- Complex conditionals on known types
- Type narrowing in expressions

```typescript
// Zod: Parse unknown external data
const userSchema = z.object({ id: z.string(), name: z.string() });
const result = userSchema.safeParse(apiResponse);

// ts-pattern: Match on typed discriminated union
match(appError)
  .with({ _tag: "JiraApiError" }, handleJiraError)
  .with({ _tag: "SlackApiError" }, handleSlackError)
  .exhaustive();
```

### Code Organization

- Keep each function focused on a single responsibility
- Prefer declarative over imperative code
- Use descriptive names for functions and variables
- Extract magic numbers and strings into named constants
- Avoid deep nesting (max 2-3 levels)

### Examples

#### Bad

```typescript
function processData(data: any) {
  let result = [];
  for (let i = 0; i < data.length; i++) {
    result.push(data[i] * 2);
  }
  return result;
}
```

#### Good

```typescript
function processData(data: readonly number[]): readonly number[] {
  return data.map((value) => value * 2);
}
```

#### Bad

```typescript
// NEVER use try-catch in this codebase
async function fetchUser(id: string) {
  try {
    const response = await api.get(`/users/${id}`);
    return response.data as User;
  } catch (error) {
    throw error;
  }
}
```

#### Good

```typescript
import { z } from "zod";
import { ResultAsync, ok, err, type Result } from "neverthrow";
import { type AppError, createConfigError, createValidationError } from "@bot/utils/errors";

const userSchema = z.object({
  id: z.string(),
  name: z.string(),
});

type User = z.infer<typeof userSchema>;

function fetchUser(id: string): ResultAsync<User, AppError> {
  return ResultAsync.fromPromise(
    api.get(`/users/${id}`),
    (error) => createConfigError(`Failed to fetch user ${id}`, error)
  ).andThen((response) => validateUser(response.data));
}

function validateUser(data: unknown): Result<User, AppError> {
  const result = userSchema.safeParse(data);
  if (!result.success) {
    return err(createValidationError("Invalid user data"));
  }
  return ok(result.data);
}
```

#### Common Patterns

```typescript
// Pattern 1: Chaining async operations
function createTicket(data: TicketData): ResultAsync<Ticket, AppError> {
  return validateData(data)
    .andThen((validated) => saveToDatabase(validated))
    .andThen((saved) => notifySlack(saved));
}

// Pattern 2: Handling errors with fallbacks
function getConfig(): ResultAsync<Config, AppError> {
  return loadConfigFromFile()
    .orElse(() => loadConfigFromEnv())
    .orElse(() => ResultAsync.fromSafePromise(Promise.resolve(defaultConfig)));
}

// Pattern 3: Combining multiple async operations
function fetchAllData(): ResultAsync<CombinedData, AppError> {
  return ResultAsync.combine([
    fetchUsers(),
    fetchPosts(),
    fetchComments(),
  ]).map(([users, posts, comments]) => ({ users, posts, comments }));
}

// Pattern 4: Converting sync operations that might throw
function parseJson(text: string): Result<unknown, AppError> {
  return Result.fromThrowable(
    () => JSON.parse(text),
    (error) => createValidationError("Invalid JSON")
  )();
}
```

## Testing

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Biome Can't Help

Biome's linter will catch most issues automatically. Focus your attention on:

1. **Business logic correctness** - Biome can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **User experience** - Accessibility, performance, and usability considerations
6. **Documentation** - Add comments for complex logic, but prefer self-documenting code

---

Most formatting and common issues are automatically fixed by Biome. Run `bun x ultracite fix` before committing to ensure compliance.

---

## React Doctor

After making React changes, run `/react-doctor` to catch common issues early. Use it when reviewing code, finishing a feature, or fixing bugs in React components.

---

## Browser Automation

Use `agent-browser` for web automation. Run `agent-browser --help` for all commands.

Core workflow:
1. `agent-browser open <url>` - Navigate to page
2. `agent-browser snapshot -i` - Get interactive elements with refs (@e1, @e2)
3. `agent-browser click @e1` / `fill @e2 "text"` - Interact using refs
4. Re-snapshot after page changes