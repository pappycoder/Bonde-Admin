// Run against scripts/kpi-browser-preview.mjs and the admin on localhost:4312.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const loadModule = createRequire(import.meta.url);
const { chromium } = loadModule(process.env.PLAYWRIGHT_MODULE || "playwright");
(async () => {
  const session = JSON.parse(
    readFileSync("/tmp/bonde-kpi-browser-session.json", "utf8"),
  );
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROME_EXECUTABLE_PATH || chromium.executablePath(),
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    acceptDownloads: true,
  });
  await context.addInitScript(
    (s) => sessionStorage.setItem("bonde.session", JSON.stringify(s)),
    session,
  );
  const page = await context.newPage();
  await page.clock.install();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const base = "http://127.0.0.1:4312";
  page.setDefaultNavigationTimeout(90000);
  const flags = async (ai, efficiency) => {
    const response = await context.request.post("http://127.0.0.1:4313/flags", {
      headers: { authorization: `Bearer ${session.accessToken}` },
      data: { showAiUsage: ai, showFinancialEfficiency: efficiency },
    });
    assert.equal(response.status(), 200);
  };
  async function screenshot(path) {
    const height = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(100);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.screenshot({ path, fullPage: true });
  }
  await page.goto(base + "/dashboard");
  await page.getByText("Total Users", { exact: true }).waitFor();
  async function card(label, value) {
    const heading = page.getByText(label, { exact: true });
    await heading.waitFor();
    assert.ok(
      (
        await heading
          .locator('xpath=ancestor::*[@data-slot="card"][1]')
          .innerText()
      ).includes(value),
      label + " " + value,
    );
  }
  await card("Total Users", "1");
  await card("Active Users", "1");
  await card("Premium Subscribers", "1");
  await card("Successful Transactions", "10");
  await card("Failed Transactions", "3");
  await card("Total Transaction Value", "200,000");
  assert.equal(
    await page.getByRole("region", { name: "AI Usage", exact: true }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("region", { name: "Financial Efficiency" }).count(),
    0,
  );
  await screenshot("/tmp/bonde-kpi-dashboard-hidden.png");
  await page
    .getByRole("button", { name: "Export list", exact: true })
    .first()
    .click();
  const downloadPromise = page.waitForEvent("download", { timeout: 60000 });
  await page.getByRole("menuitem", { name: /Excel spreadsheet/ }).click();
  const download = await downloadPromise;
  await download.saveAs("/tmp/bonde-kpi-hidden-report.xlsx");
  const ExcelJS = loadModule("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile("/tmp/bonde-kpi-hidden-report.xlsx");
  const exported = [];
  workbook.worksheets[0].eachRow((row) => exported.push(row.values));
  assert.ok(
    exported.some(
      (row) =>
        row.includes("Total Transaction Value") && row.includes("200000.00"),
    ),
  );
  assert.ok(!JSON.stringify(exported).includes("Total AI Cost"));
  assert.ok(!JSON.stringify(exported).includes("Average AI Cost"));

  // Every combination must agree on dashboard, analytics and exported section selection (unit tests cover export values).
  for (const [ai, efficiency] of [
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ]) {
    await flags(ai, efficiency);
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes("/api/admin/kpis") && r.status() === 200,
      ),
      page.getByRole("button", { name: "Refresh report" }).click(),
    ]);
    await page.waitForFunction(
      ({ ai, efficiency }) =>
        !!document.querySelector('section[aria-label="AI Usage"]') === ai &&
        !!document.querySelector(
          'section[aria-label="Financial Efficiency"]',
        ) === efficiency,
      { ai, efficiency },
    );
    if (ai && efficiency)
      await screenshot("/tmp/bonde-kpi-dashboard-visible.png");
  }
  const poll = page.waitForResponse(
    (r) => r.url().includes("/api/admin/kpis") && r.status() === 200,
  );
  await page.clock.fastForward(60000);
  await poll;
  await page.clock.resume();
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/admin/kpis") && r.status() === 200,
    ),
    page.evaluate(() => window.dispatchEvent(new Event("focus"))),
  ]);
  await context.route("**/api/admin/kpis?*", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ message: "Fixture temporary outage" }),
    }),
  );
  await page.getByRole("button", { name: "Refresh report" }).click();
  await page.getByText(/report below is stale/).waitFor();
  assert.ok(
    await page
      .getByRole("button", { name: "Export list", exact: true })
      .first()
      .isDisabled(),
  );
  await context.unroute("**/api/admin/kpis?*");
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("/api/admin/kpis") && r.status() === 200,
    ),
    page.getByRole("button", { name: "Refresh report" }).click(),
  ]);
  await page.getByRole("combobox", { name: "Reporting period" }).click();
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes("preset=today") && r.status() === 200,
    ),
    page.getByRole("option", { name: "Today", exact: true }).click(),
  ]);
  await page.getByRole("combobox", { name: "Reporting period" }).click();
  await page.getByRole("option", { name: "Custom Date Range" }).click();
  await page.getByRole("button", { name: "Apply dates" }).click();
  await page.getByLabel("Start date").waitFor();
  await page.goto(base + "/analytics");
  await page.getByText("Total Users", { exact: true }).waitFor();
  assert.equal(
    await page.getByRole("region", { name: "AI Usage", exact: true }).count(),
    0,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await screenshot("/tmp/bonde-kpi-analytics-mobile.png");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "Mobile layout must fit viewport",
  );
  await page.goto(base + "/ai-usage");
  await page.getByRole("heading", { name: "AI usage", exact: true }).waitFor();
  assert.ok(
    (await page.locator("body").innerText()).includes(
      "Provider costs and balances are estimates",
    ),
  );
  await page.screenshot({
    path: "/tmp/bonde-kpi-existing-ai-usage.png",
    fullPage: true,
  });
  await flags(false, false);
  assert.deepEqual(errors, []);
  writeFileSync(
    "/tmp/bonde-kpi-browser-results.json",
    JSON.stringify(
      {
        passed: true,
        checks: [
          "known fixture totals",
          "four visibility combinations",
          "date filters",
          "analytics",
          "mobile overflow",
          "existing AI Usage page",
          "no browser errors",
          "Excel export values and exclusions",
          "automatic polling",
          "focus refresh",
          "stale report and export protection",
        ],
        screenshots: [
          "/tmp/bonde-kpi-dashboard-hidden.png",
          "/tmp/bonde-kpi-analytics-mobile.png",
          "/tmp/bonde-kpi-existing-ai-usage.png",
        ],
      },
      null,
      2,
    ),
  );
  await browser.close();
  console.log("KPI browser acceptance passed");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
