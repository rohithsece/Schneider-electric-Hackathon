#!/usr/bin/env node
/**
 * Unit tests for parent/child conservation rollup.
 * Transpiles TS with the same approach as scripts/grid/test.mjs.
 */
import ts from "typescript";
import { readFile, mkdtemp, writeFile, rm, copyFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const temp = await mkdtemp(path.join(tmpdir(), "demand-tests-"));
const root = path.resolve("lib/demand");

async function transpile(name) {
  const src = await readFile(path.join(root, `${name}.ts`), "utf8");
  let js = ts.transpileModule(src, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      esModuleInterop: true,
      resolveJsonModule: true,
    },
  }).outputText;

  const jsonImports = [...js.matchAll(/import\s+(\w+)\s+from\s+['"]\.\/([^'"]+\.json)['"];?/g)];
  js = js.replace(/import\s+(\w+)\s+from\s+['"]\.\/([^'"]+\.json)['"];?/g, "");
  if (jsonImports.length) {
    const loads = jsonImports
      .map(
        ([, name, file]) =>
          `const ${name} = JSON.parse(readFileSync(new URL('./${file}', import.meta.url), 'utf8'));`
      )
      .join("\n");
    js = `import { readFileSync } from 'node:fs';\n${loads}\n${js}`;
  }

  js = js
    .replace(/from ['"]\.\/([^'"]+)['"]/g, (m, p) => {
      if (p.endsWith(".json")) return m;
      return `from './${p}.mjs'`;
    })
    .replace(/import\(['"]\.\/([^'"]+)['"]\)/g, "import('./$1.mjs')");
  await writeFile(path.join(temp, `${name}.mjs`), js);
}

try {
  await mkdir(temp, { recursive: true });
  for (const f of ["seasonalDefaults.json", "sample-substations.json", "festivals.json"]) {
    await copyFile(path.join(root, f), path.join(temp, f));
  }
  for (const name of ["types", "rollup", "festivals", "populate", "demand-response"]) {
    // types may be erased — still write empty module if needed
    try {
      await transpile(name);
    } catch (e) {
      if (name !== "types") throw e;
      await writeFile(path.join(temp, "types.mjs"), "export {};\n");
    }
  }

  const { rollupHierarchy, deriveLoading, ratedMW } = await import(
    pathToFileURL(path.join(temp, "rollup.mjs")).href
  );
  const { populateSubstations } = await import(
    pathToFileURL(path.join(temp, "populate.mjs")).href
  );
  const { predictFestivalPeaks } = await import(
    pathToFileURL(path.join(temp, "festivals.mjs")).href
  );

  function baseNode(partial) {
    return {
      voltage_kV: 220,
      layer_type: "intra-state",
      state: "Rajasthan",
      region: "Northern",
      lat: 26.9,
      lng: 75.8,
      current_loading_pct: null,
      status: "normal",
      renewable_feed_in: { solar_MW: 0, wind_MW: 0, hydro_MW: 0, biomass_MW: 0 },
      inherited_renewable_share_pct: null,
      month_wise_demand: { months_MW: Array(12).fill(10), monthly_peak_MW: Array(12).fill(12) },
      loss_pct: 2,
      badges: {
        topology: { provenance: "osm", sourceName: "t", fetchedAt: null },
        loading: { provenance: "estimated", sourceName: "t", fetchedAt: null },
        renewables: { provenance: "estimated", sourceName: "t", fetchedAt: null },
        demand: { provenance: "estimated", sourceName: "t", fetchedAt: null },
      },
      ...partial,
    };
  }

  {
    const parent = baseNode({
      id: "p",
      name: "Parent",
      rated_MVA: 100,
      absorb: { max_MW: 0, min_MW: 0 },
      release: { max_MW: 100, min_MW: 10, ramp_MW_per_min: 5 },
      parent_id: null,
      child_ids: ["c1", "c2"],
      loss_pct: 10,
    });
    const c1 = baseNode({
      id: "c1",
      name: "C1",
      rated_MVA: 50,
      absorb: { max_MW: 60, min_MW: 5 },
      release: { max_MW: 50, min_MW: 4, ramp_MW_per_min: 2 },
      parent_id: "p",
      child_ids: [],
    });
    const c2 = baseNode({
      id: "c2",
      name: "C2",
      rated_MVA: 50,
      absorb: { max_MW: 60, min_MW: 5 },
      release: { max_MW: 50, min_MW: 4, ramp_MW_per_min: 2 },
      parent_id: "p",
      child_ids: [],
    });
    const result = rollupHierarchy([parent, c1, c2], { repair: true, tolerance_pct: 5 });
    assert.equal(result.conservation.length, 1);
    assert.equal(result.conservation[0].ok, true, JSON.stringify(result.conservation[0]));
    assert.ok(Math.abs(result.conservation[0].expected_after_loss_MW - 90) < 0.2);
    console.log("✓ conservation repair scales children to parent×(1−loss)");
  }

  {
    const parent = baseNode({
      id: "p",
      name: "P",
      rated_MVA: 100,
      absorb: { max_MW: 0, min_MW: 0 },
      release: { max_MW: 100, min_MW: 0, ramp_MW_per_min: 1 },
      parent_id: null,
      child_ids: ["c"],
      loss_pct: 0,
    });
    const c = baseNode({
      id: "c",
      name: "C",
      rated_MVA: 50,
      absorb: { max_MW: 200, min_MW: 0 },
      release: { max_MW: 0, min_MW: 0, ramp_MW_per_min: 0 },
      parent_id: "p",
      child_ids: [],
    });
    const result = rollupHierarchy([parent, c], { repair: false, tolerance_pct: 5 });
    assert.equal(result.conservation[0].ok, false);
    console.log("✓ detects conservation violation when repair disabled");
  }

  {
    assert.equal(deriveLoading(50, 100).status, "normal");
    assert.equal(deriveLoading(95, 100).status, "overload");
    assert.equal(deriveLoading(78, 100).status, "warning");
    console.log("✓ deriveLoading status thresholds");
  }

  {
    const nodes = populateSubstations();
    assert.ok(nodes.length >= 15);
    const rolled = rollupHierarchy(nodes, { repair: true });
    assert.equal(rolled.all_ok, true, JSON.stringify(rolled.conservation.filter((c) => !c.ok)));
    console.log(`✓ sample chain (${nodes.length} nodes) conserves after rollup`);
  }

  {
    const nodes = populateSubstations();
    const preds = predictFestivalPeaks(nodes, 2026, "2026-01-01");
    assert.ok(preds.length > 0);
    console.log(`✓ festival predictions: ${preds.length} upcoming`);
  }

  {
    assert.equal(
      ratedMW(
        baseNode({
          id: "x",
          name: "x",
          rated_MVA: 100,
          absorb: { max_MW: 0, min_MW: 0 },
          release: { max_MW: 0, min_MW: 0, ramp_MW_per_min: 0 },
          parent_id: null,
          child_ids: [],
        })
      ),
      90
    );
    console.log("✓ ratedMW uses 0.9 pf");
  }

  console.log("\nAll demand rollup tests passed.");
} finally {
  await rm(temp, { recursive: true, force: true });
}
