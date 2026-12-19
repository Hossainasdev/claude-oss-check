import assert from "node:assert/strict";
import { test } from "node:test";
import { runAudit } from "../src/audit.ts";
import { formatMarkdown, formatTerminal } from "../src/report.ts";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  const allHeaders = new Headers({ "content-type": "application/json", ...headers });
  return new Response(JSON.stringify(body), { status, headers: allHeaders });
}

function base64(text: string): string {
  return Buffer.from(text, "utf8").toString("base64");
}

test("runAudit collects routes end to end against mocked APIs", async () => {
  const originalFetch = globalThis.fetch;
  const now = new Date("2026-12-19T00:00:00Z");

  const prItems = Array.from({ length: 20 }, (_, i) => ({
    user: { login: `contributor${i}`, type: "User" },
  }));
  prItems.push({ user: { login: "octo", type: "User" } });
  prItems.push({ user: { login: "dependabot[bot]", type: "Bot" } });

  const routes: Record<string, Response> = {
    "/users/octo": jsonResponse({
      login: "octo",
      name: "Octo Cat",
      html_url: "https://github.com/octo",
      created_at: "2020-01-01T00:00:00Z",
      public_repos: 2,
      followers: 10,
    }),
    "/users/octo/repos?per_page=100&page=1&sort=pushed&direction=desc&type=owner": jsonResponse([
      {
        full_name: "octo/js-lib",
        name: "js-lib",
        html_url: "https://github.com/octo/js-lib",
        fork: false,
        archived: false,
        private: false,
        owner: { login: "octo" },
        pushed_at: "2026-11-01T00:00:00Z",
        stargazers_count: 5,
        license: { spdx_id: "MIT", name: "MIT License" },
        default_branch: "main",
      },
      {
        full_name: "octo/py-lib",
        name: "py-lib",
        html_url: "https://github.com/octo/py-lib",
        fork: false,
        archived: false,
        private: false,
        owner: { login: "octo" },
        pushed_at: "2026-10-01T00:00:00Z",
        stargazers_count: 5,
        license: null,
        default_branch: "main",
      },
    ]),
    "/repos/octo/js-lib/contents/package.json?ref=main": jsonResponse({
      type: "file",
      encoding: "base64",
      content: base64(JSON.stringify({ name: "js-lib", version: "1.0.0" })),
    }),
    "/search/issues?q=author%3Aocto+type%3Apr+is%3Amerged+merged%3A%3E%3D2025-12-19+-user%3Aocto&per_page=1": jsonResponse({
      total_count: 120,
      incomplete_results: false,
      items: [],
    }),
  };

  const capture = async (input: string | URL | Request): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const key = `${url.pathname}${url.search}`;
    if (routes[key]) return routes[key]!;

    if (url.hostname === "api.github.com") {
      if (url.pathname.endsWith("/contents/package.json")) return jsonResponse({ message: "Not Found" }, 404);
      if (url.pathname.endsWith("/contents/pyproject.toml")) {
        return jsonResponse({
          type: "file",
          encoding: "base64",
          content: base64('[project]\nname = "py-lib"\nversion = "0.2.0"\n'),
        });
      }
      if (url.pathname.endsWith("/contents/Cargo.toml")) return jsonResponse({ message: "Not Found" }, 404);
      if (url.pathname === "/search/issues" && url.searchParams.get("q")?.startsWith("repo:octo/js-lib")) {
        return jsonResponse({ total_count: prItems.length, incomplete_results: false, items: prItems });
      }
      if (url.pathname === "/search/issues" && url.searchParams.get("q")?.startsWith("repo:octo/py-lib")) {
        return jsonResponse({ total_count: 0, incomplete_results: false, items: [] });
      }
      if (url.pathname === "/users/octo/events/public") {
        return jsonResponse([{ type: "PushEvent", created_at: "2026-12-01T00:00:00Z" }]);
      }
    }
    if (url.hostname === "api.npmjs.org") return jsonResponse({ downloads: 250_000 });
    if (url.hostname === "registry.npmjs.org") return jsonResponse({ version: "1.0.0" });
    if (url.hostname === "pypistats.org") return jsonResponse({ data: { last_month: 10 } });
    if (url.hostname === "pypi.org") return jsonResponse({ info: { version: "0.2.0" } });
    if (url.hostname === "api.deps.dev") {
      return jsonResponse({ dependentCount: 120, directDependentCount: 110, indirectDependentCount: 10 });
    }
    return jsonResponse({ message: `unmocked ${url.href}` }, 500);
  };

  globalThis.fetch = capture as typeof fetch;
  try {
    const report = await runAudit({ username: "octo", now, token: "test-token", contributorRepoLimit: 2 });
    assert.equal(report.packages.length, 2);
    assert.equal(report.qualifyingRoutes.includes("maintainer"), true);
    assert.equal(report.qualifyingRoutes.includes("active"), true);
    assert.equal(report.qualifyingRoutes.includes("community"), true);
    assert.equal(report.verdict, "eligible");

    const communityRoute = report.eligibility.find((route) => route.id === "community");
    assert.match(communityRoute?.summary ?? "", /20 unique external contributors/);

    const activeRoute = report.eligibility.find((route) => route.id === "active");
    assert.equal(activeRoute?.status, "pass");

    const licenseReq = report.general.find((req) => req.id === "osi-license");
    assert.equal(licenseReq?.status, "pass");

    const terminal = formatTerminal(report, { color: false });
    assert.match(terminal, /Verdict: ELIGIBLE/);
    assert.match(terminal, /Maintainers and library authors/);

    const markdown = formatMarkdown(report);
    assert.match(markdown, /# Claude for Open Source — eligibility proof sheet/);
    assert.match(markdown, /## Verdict: ELIGIBLE/);
    assert.match(markdown, /js-lib/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("runAudit rejects invalid usernames before any network call", async () => {
  await assert.rejects(() => runAudit({ username: "bad user!" }), /Invalid GitHub username/);
});
