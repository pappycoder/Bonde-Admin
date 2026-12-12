import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
const dir = mkdtempSync(join(tmpdir(), "bonde-kpi-"));
writeFileSync(
  join(dir, "report.cjs"),
  ts.transpileModule(
    readFileSync(new URL("../src/lib/kpi-report.ts", import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText,
);
const { kpiSections, kpiExport } = createRequire(import.meta.url)(
  join(dir, "report.cjs"),
);
after(() => rmSync(dir, { recursive: true, force: true }));
function report(ai, efficiency) {
  return {
    visibility: { showAiUsage: ai, showFinancialEfficiency: efficiency },
    range: { from: "start", to: "end", timezone: "Africa/Lagos" },
    metrics: new Proxy(
      {},
      {
        get: (_, key) => ({
          label: key,
          value: 1,
          unit: "count",
          availability: "available",
          reason: null,
        }),
      },
    ),
  };
}
for (const [ai, efficiency] of [
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])
  test(`visibility AI=${ai} efficiency=${efficiency} governs sections and exports`, () => {
    const data = report(ai, efficiency),
      sections = kpiSections(data),
      rows = kpiExport(data).rows;
    assert.equal(
      sections.some((s) => s.title === "AI Usage"),
      ai,
    );
    assert.equal(
      sections.some((s) => s.title === "Financial Efficiency"),
      efficiency,
    );
    assert.equal(
      rows.some((r) => r[1] === "aiTasks"),
      ai,
    );
    assert.equal(
      rows.some((r) => r[1] === "averageCost"),
      efficiency,
    );
    assert.ok(rows.some((r) => r[1] === "mrr"));
  });
test("unavailable values are exported explicitly", () => {
  const data = report(true, true);
  data.metrics = {
    ...Object.fromEntries(
      kpiSections(data)
        .flatMap((s) => s.keys)
        .map((k) => [
          k,
          {
            label: k,
            value: null,
            unit: "count",
            availability: "unavailable",
            reason: "Not tracked",
          },
        ]),
    ),
  };
  assert.ok(
    kpiExport(data).rows.every(
      (row) => row[2] === "Unavailable" && row[5] === "Not tracked",
    ),
  );
});
