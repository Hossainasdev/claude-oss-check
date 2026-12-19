import assert from "node:assert/strict";
import { test } from "node:test";
import {
  evaluateActive,
  evaluateCommunity,
  evaluateCriticality,
  evaluateMaintainer,
  isOsiLicense,
} from "../src/checks.ts";
import type { CommunityRepoResult, PackageInfo } from "../src/types.ts";

function pkg(overrides: Partial<PackageInfo>): PackageInfo {
  return {
    registry: "npm",
    name: "demo",
    version: "1.0.0",
    repo: "octo/demo",
    repoUrl: "https://github.com/octo/demo",
    monthlyDownloads: 0,
    monthlyDownloadsEstimated: false,
    dependentPackages: 0,
    totalDependents: 0,
    notes: [],
    ...overrides,
  };
}

test("maintainer route passes at 200k monthly downloads", () => {
  const result = evaluateMaintainer([pkg({ monthlyDownloads: 200_000 })]);
  assert.equal(result.status, "pass");
});

test("maintainer route passes at 100 dependent packages", () => {
  const result = evaluateMaintainer([pkg({ dependentPackages: 100 })]);
  assert.equal(result.status, "pass");
});

test("maintainer route sums across packages and fails below thresholds", () => {
  const result = evaluateMaintainer([
    pkg({ name: "a", monthlyDownloads: 100_000, dependentPackages: 30 }),
    pkg({ name: "b", monthlyDownloads: 50_000, dependentPackages: 30 }),
  ]);
  assert.equal(result.status, "fail");
  assert.match(result.summary, /150,000 downloads\/month/);
  assert.match(result.summary, /60 dependent packages/);
});

test("maintainer route with no packages fails with a clear message", () => {
  const result = evaluateMaintainer([]);
  assert.equal(result.status, "fail");
  assert.equal(result.evidence.length, 2);
});

test("active route uses 100 merged PRs", () => {
  assert.equal(evaluateActive(99, "2025-12-19").status, "fail");
  assert.equal(evaluateActive(100, "2025-12-19").status, "pass");
});

test("community route needs 20 external authors in one repo", () => {
  const authors = (n: number) => Array.from({ length: n }, (_, i) => `user${i}`);
  const repos: CommunityRepoResult[] = [
    { repo: "octo/a", repoUrl: "https://github.com/octo/a", mergedPrs: 30, externalAuthors: authors(19), capped: false },
    { repo: "octo/b", repoUrl: "https://github.com/octo/b", mergedPrs: 30, externalAuthors: authors(20), capped: false },
  ];
  const pass = evaluateCommunity(repos, "2025-12-19");
  assert.equal(pass.status, "pass");
  assert.match(pass.summary, /octo\/b/);

  const fail = evaluateCommunity([repos[0]!], "2025-12-19");
  assert.equal(fail.status, "fail");
});

test("criticality route is manual without a score", () => {
  assert.equal(evaluateCriticality(undefined).status, "manual");
  assert.equal(evaluateCriticality(0.39).status, "fail");
  assert.equal(evaluateCriticality(0.4).status, "pass");
});

test("license check accepts OSI licenses and rejects others", () => {
  assert.equal(isOsiLicense("MIT"), true);
  assert.equal(isOsiLicense("Apache-2.0"), true);
  assert.equal(isOsiLicense("MIT OR Apache-2.0"), true);
  assert.equal(isOsiLicense("NOASSERTION"), false);
  assert.equal(isOsiLicense(null), false);
  assert.equal(isOsiLicense("WTFPL"), false);
});
