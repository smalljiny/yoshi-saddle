---
version: 3
name: stack-e2e-testing
description: Playwright E2E testing patterns, Page Object Model, configuration, CI/CD integration, artifact management, and flaky test strategies.
origin: ECC
capabilities: [testing, playwright]
---

# E2E Testing Patterns

Playwright patterns for stable, fast, and maintainable E2E test suites.

## When to Activate

- Setting up a Playwright E2E test suite for a new project
- Adding a Page Object Model (POM) for a new feature or flow
- Debugging flaky tests (quarantine, retry, race condition fixes)
- Generating `playwright.config.ts` or a CI/CD workflow for E2E
- Writing E2E tests for critical user journeys (auth, checkout, wallet)

## Rules for Every Test

- Wait for what the user sees, with an assertion that retries: `await expect(locator).toBeVisible()`, `toHaveText()`, `toHaveCount()`. Do not read a value once and compare it: `expect(await locator.count()).toBe(3)` does not retry.
- Do not wait with `page.waitForTimeout()` or for the network to go idle. Polling, analytics, and streaming make both unreliable.
- Find elements by role, label, or text first (`getByRole`, `getByLabel`). Use `getByTestId` when there is no stable name.
- Give each test its own data. Tests run in parallel and in any order.

## File Organization

```
playwright.config.ts
tests/
└── e2e/
    ├── auth/login.spec.ts
    ├── items/search.spec.ts
    └── pages/ItemsPage.ts
```

## Page Object Model (POM)

```typescript
// tests/e2e/pages/ItemsPage.ts
import { expect, type Locator, type Page } from "@playwright/test";

export class ItemsPage {
  readonly searchInput: Locator;
  readonly itemCards: Locator;
  readonly noResults: Locator;

  constructor(readonly page: Page) {
    this.searchInput = page.getByRole("searchbox", { name: "Search items" });
    this.itemCards = page.getByTestId("item-card");
    this.noResults = page.getByText("No items found");
  }

  async goto() {
    await this.page.goto("/items");
    await expect(this.itemCards.first()).toBeVisible();
  }

  async search(query: string) {
    await this.searchInput.fill(query);
    await this.searchInput.press("Enter");
  }
}
```

## Test Structure

```typescript
// tests/e2e/items/search.spec.ts
import { expect, test } from "@playwright/test";
import { ItemsPage } from "../pages/ItemsPage";

test.describe("Item search", () => {
  let itemsPage: ItemsPage;

  test.beforeEach(async ({ page }) => {
    itemsPage = new ItemsPage(page);
    await itemsPage.goto();
  });

  test("shows the matching items", async () => {
    await itemsPage.search("lamp");
    await expect(itemsPage.itemCards).toHaveText([/lamp/i, /lamp/i]);
  });

  test("shows a message when nothing matches", async () => {
    await itemsPage.search("xyz");
    await expect(itemsPage.noResults).toBeVisible();
    await expect(itemsPage.itemCards).toHaveCount(0);
  });
});
```

## Playwright Configuration

```typescript
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;
const remoteURL = process.env.BASE_URL; // set to test a deployed site

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  globalTimeout: isCI ? 25 * 60_000 : undefined, // end before the CI job limit so the report is uploaded
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: remoteURL || "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 10"] } },
  ],
  // Without this check, a local server would also start when you test a deployed site.
  webServer: remoteURL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: !isCI,
        timeout: 120_000,
      },
});
```

## Flaky Tests

Find them by repeating the test, then rerun only the failures:

```bash
npx playwright test tests/e2e/items/search.spec.ts --repeat-each=10
npx playwright test --last-failed
npx playwright test --retries=2 --fail-on-flaky-tests
```

`--fail-on-flaky-tests` makes the run fail when a test passes only after a retry, so it needs retries. The configuration above sets them only in CI.

### Common Causes

Start waiting for a response before the action that sends the request. After the action, the response may already be gone:

```typescript
import { expect, test } from "@playwright/test";

test("saves an item", async ({ page }) => {
  await page.goto("/items");

  const saved = page.waitForResponse(
    (response) => response.url().endsWith("/api/items") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save" }).click();
  expect((await saved).ok()).toBe(true);

  await expect(page.getByRole("status")).toHaveText("Saved");
});
```

Wait for a response only when the test checks the response itself. The last line, which checks the screen, is enough for most tests.

Actions such as `click()` already wait until the element is visible, enabled, and no longer moving. Do not add your own wait for an animation before a click.

### Quarantine

Link every quarantined test to an issue. The condition of `test.skip` must be a boolean, so convert an environment variable with `!!`:

```typescript
import { test } from "@playwright/test";

test.fixme("complex search", async ({ page }) => {
  // Issue #123. The body does not run.
  await page.goto("/items");
});

test("export to CSV", async ({ page }) => {
  test.skip(!!process.env.CI, "Flaky in CI, issue #124");
  await page.goto("/items");
});
```

## Artifacts

Playwright writes screenshots, videos, and traces to `test-results/`, in one folder per test. Change the folder with the top-level `outputDir` option; there is no separate option for videos.

Save your own files with `testInfo.outputPath`. A fixed path is overwritten by other tests, browsers, and retries:

```typescript
import { test } from "@playwright/test";

test("dashboard", async ({ page }, testInfo) => {
  await page.goto("/items");
  await page.screenshot({ path: testInfo.outputPath("items.png"), fullPage: true });
});
```

Open a trace, which contains the DOM, network, and console of each step:

```bash
npx playwright test --trace on
npx playwright show-trace test-results/<test-folder>/trace.zip
```

Record a trace by hand only outside the test runner, for example in a script that launches the browser itself. In a test, use the `trace` option instead: a manual `tracing.start()` fails with "Tracing has been already started" whenever that option is recording, for example on a retry.

```typescript
import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const context = await browser.newContext();
await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
const page = await context.newPage();
await page.goto("http://localhost:3000/items");
await context.tracing.stop({ path: "trace.zip" });
await browser.close();
```

Traces, videos, and screenshots contain what the test typed and received, including passwords and tokens. Use test accounts only. Anyone who can read the repository can download the uploaded artifacts.

## CI/CD Integration

```yaml
# .github/workflows/e2e.yml
name: E2E Tests
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npx playwright test
      - uses: actions/upload-artifact@v7
        if: ${{ !cancelled() }}
        with:
          name: playwright-report
          path: |
            playwright-report/
            test-results/
          retention-days: 7
```

To test a deployed site instead of a local server, set `BASE_URL` in the `env` of the test step.

## Wallet / Web3 Testing

Replace the wallet with a fake provider before the page loads:

```typescript
import { expect, test } from "@playwright/test";

test("connects a wallet", async ({ page }) => {
  await page.addInitScript(() => {
    const provider = {
      isMetaMask: true,
      request: async ({ method }: { method: string }) => {
        if (method === "eth_requestAccounts") return ["0x1234567890123456789012345678901234567890"];
        if (method === "eth_chainId") return "0x1";
        throw new Error(`Unexpected wallet call: ${method}`);
      },
    };
    Object.assign(window, { ethereum: provider });
  });

  await page.goto("/wallet");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.getByTestId("wallet-address")).toContainText("0x1234");
});
```

The function given to `addInitScript` runs in the browser. It cannot use variables from the test file; pass them as the second argument.

## Financial / Critical Flow Testing

Do not run a test that moves money against production. `NODE_ENV` describes the test process, not the site under test, so check the address:

```typescript
import { expect, test } from "@playwright/test";

const SAFE_HOSTS = ["localhost", "staging.example.com"];

// A retry would submit the trade again.
test.describe.configure({ retries: 0 });

test("places a trade", async ({ page, baseURL }) => {
  test.skip(!baseURL || !SAFE_HOSTS.includes(new URL(baseURL).hostname), "Not a test site");

  test.setTimeout(60_000); // must be longer than the 30-second assertion below

  await page.goto("/trade");
  await page.getByLabel("Amount").fill("1.5");
  await expect(page.getByTestId("trade-preview")).toContainText("1.5");

  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("status")).toHaveText("Trade placed", { timeout: 30_000 });
});
```

Give a longer `timeout` to the one assertion that waits for a slow system, and raise that test's limit with `test.setTimeout()`. The default limit is 30 seconds for the whole test, so a longer assertion timeout alone has no effect. Do not raise the limit for the whole suite.

## Test Report

Report the totals (passed, failed, flaky, skipped). For each failed test, give the file and line, the error, the path of its trace (rerun with `--trace on` when there is none), and the likely cause. `npx playwright show-report` opens the HTML report.

## Sources

| Kind | Name | Version | Checked | Source |
|---|---|---|---|---|
| npm | @playwright/test | 1.66.1 | 2026-12-30 | https://playwright.dev/docs/intro |
| doc | Node.js release schedule | - | 2026-12-30 | https://nodejs.org/en/about/previous-releases |
| doc | actions/checkout, actions/setup-node, actions/upload-artifact | - | 2026-12-30 | https://github.com/actions |

Not verified: the GitHub Actions workflow (YAML syntax and action versions checked, not run); Firefox, WebKit, and mobile projects (examples ran in Chromium only).
