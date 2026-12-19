/** Render an AuditReport as terminal text or a Markdown proof sheet. */

import { formatNumber } from "./checks.js";
import type { AuditReport, CategoryResult, Status } from "./types.js";

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
} as const;

export interface TerminalOptions {
  color?: boolean;
}

function paint(text: string, code: string, color: boolean): string {
  return color ? `${code}${text}${ANSI.reset}` : text;
}

function statusLabel(status: Status, color: boolean): string {
  switch (status) {
    case "pass":
      return paint("[PASS]", ANSI.green, color);
    case "fail":
      return paint("[FAIL]", ANSI.red, color);
    case "manual":
      return paint("[MANUAL]", ANSI.yellow, color);
  }
}

function wrap(text: string, width: number, indent: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (line === "") {
      line = word;
    } else if (line.length + 1 + word.length <= width) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => `${indent}${l}`);
}

function renderRoute(route: CategoryResult, color: boolean, width: number): string[] {
  const lines: string[] = [];
  lines.push(`  ${statusLabel(route.status, color)} ${paint(route.title, ANSI.bold, color)}`);
  lines.push(...wrap(route.summary, width, "           "));
  lines.push(...wrap(`Threshold: ${route.threshold}`, width, "           "));
  if (route.evidence.length > 0) {
    lines.push(`           ${paint("Evidence:", ANSI.dim, color)}`);
    for (const item of route.evidence) {
      lines.push(...wrap(`- ${item}`, width - 2, "             "));
    }
  }
  lines.push(...wrap(`Next: ${route.nextStep}`, width, "           "));
  lines.push("");
  return lines;
}

export function formatTerminal(report: AuditReport, options: TerminalOptions = {}): string {
  const color = options.color === true;
  const width = 88;
  const lines: string[] = [];

  lines.push(
    paint(
      `${report.tool.name} v${report.tool.version} — Claude for Open Source eligibility check`,
      ANSI.bold + ANSI.cyan,
      color,
    ),
  );
  lines.push(`Not affiliated with Anthropic. Official page: ${report.programUrl}`);
  lines.push("");
  lines.push(
    `User: ${report.user.login}${report.user.name ? ` (${report.user.name})` : ""} — account age ${report.user.accountAgeYears.toFixed(1)} years, ${formatNumber(report.user.publicRepos)} public repositories`,
  );
  lines.push(
    `Scanned: ${report.reposScannedForPackages} repositories for packages, ${report.reposScannedForContributors} for external contributors`,
  );
  lines.push("");

  lines.push(paint("Eligibility routes (one is enough)", ANSI.bold, color));
  lines.push("  --------------------------------------------------------------------------");
  for (const route of report.eligibility) {
    lines.push(...renderRoute(route, color, width));
  }

  lines.push(paint("General requirements (all are needed)", ANSI.bold, color));
  for (const req of report.general) {
    lines.push(`  ${statusLabel(req.status, color)} ${req.title}`);
    lines.push(...wrap(req.detail, width, "           "));
  }
  lines.push("");

  if (report.packages.length > 0) {
    lines.push(paint(`Packages found (${report.packages.length})`, ANSI.bold, color));
    for (const pkg of report.packages) {
      const downloads =
        pkg.monthlyDownloads === null
          ? "no data"
          : `${formatNumber(pkg.monthlyDownloads)}/month${pkg.monthlyDownloadsEstimated ? " (est.)" : ""}`;
      const dependents = pkg.dependentPackages === null ? "unknown" : `${formatNumber(pkg.dependentPackages)} deps`;
      lines.push(`  - ${pkg.registry}:${pkg.name} — ${downloads}, ${dependents} (${pkg.repo})`);
      for (const note of pkg.notes) {
        lines.push(...wrap(`note: ${note}`, width - 4, "      "));
      }
    }
    lines.push("");
  }

  if (report.notes.length > 0) {
    lines.push(paint("Notes", ANSI.bold, color));
    for (const note of report.notes) {
      lines.push(...wrap(`- ${note}`, width - 2, "  "));
    }
    lines.push("");
  }

  const verdictColor =
    report.verdict === "eligible" ? ANSI.green : report.verdict === "manual-review" ? ANSI.yellow : ANSI.red;
  lines.push(paint(`Verdict: ${report.verdict.toUpperCase()}`, ANSI.bold + verdictColor, color));
  lines.push(...wrap(report.verdictText, width, ""));
  lines.push("");
  lines.push(paint("What this tool cannot see", ANSI.bold, color));
  lines.push("- Private package downloads, private repositories, and roles inside foundations.");
  lines.push("- Dependent repositories count, contributor age, and your country of residence.");
  lines.push("- Anthropic makes the final decision. This report only helps you prepare.");

  return lines.join("\n");
}

function statusText(status: Status): string {
  switch (status) {
    case "pass":
      return "PASS";
    case "fail":
      return "FAIL";
    case "manual":
      return "MANUAL";
  }
}

export function formatMarkdown(report: AuditReport): string {
  const lines: string[] = [];
  const date = report.generatedAt.slice(0, 10);

  lines.push("# Claude for Open Source — eligibility proof sheet");
  lines.push("");
  lines.push(`- Applicant: **${report.user.login}**${report.user.name ? ` (${report.user.name})` : ""} — ${report.user.htmlUrl}`);
  lines.push(`- Account created: ${report.user.createdAt.slice(0, 10)} (${report.user.accountAgeYears.toFixed(1)} years old)`);
  lines.push(`- Generated: ${report.generatedAt} by ${report.tool.name} v${report.tool.version}`);
  lines.push(`- Official program page: ${report.programUrl}`);
  lines.push("- Unofficial sheet. Not affiliated with Anthropic. Anthropic makes the final decision.");
  lines.push("");
  lines.push(`## Verdict: ${report.verdict.toUpperCase()}`);
  lines.push("");
  lines.push(report.verdictText);
  lines.push("");

  lines.push("## Eligibility routes");
  lines.push("");
  lines.push("| Route | Result | Your numbers | Threshold |");
  lines.push("| --- | --- | --- | --- |");
  for (const route of report.eligibility) {
    const numbers = route.evidence[0]?.replace(/\|/g, "\\|") ?? "";
    lines.push(`| ${route.title} | ${statusText(route.status)} | ${numbers} | ${route.threshold.replace(/\|/g, "\\|")} |`);
  }
  lines.push("");

  const passing = report.eligibility.filter((route) => route.status === "pass");
  if (passing.length > 0) {
    lines.push("## Proof for the routes you meet");
    lines.push("");
    for (const route of passing) {
      lines.push(`### ${route.title}`);
      lines.push("");
      lines.push(route.summary);
      lines.push("");
      for (const item of route.evidence) {
        lines.push(`- ${item}`);
      }
      lines.push("");
    }
  }

  lines.push("## General requirements");
  lines.push("");
  for (const req of report.general) {
    const mark = req.status === "pass" ? "x" : " ";
    lines.push(`- [${mark}] **${req.title}** — ${req.status === "manual" ? "check yourself" : statusText(req.status)}. ${req.detail}`);
  }
  lines.push("");

  if (report.packages.length > 0) {
    lines.push("## Packages found");
    lines.push("");
    lines.push("| Package | Registry | Downloads / month | Direct dependents | All dependents | Repository |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const pkg of report.packages) {
      const downloads =
        pkg.monthlyDownloads === null
          ? "no data"
          : `${formatNumber(pkg.monthlyDownloads)}${pkg.monthlyDownloadsEstimated ? " (est.)" : ""}`;
      const direct = pkg.dependentPackages === null ? "unknown" : formatNumber(pkg.dependentPackages);
      const total = pkg.totalDependents === null ? "unknown" : formatNumber(pkg.totalDependents);
      lines.push(`| ${pkg.name} | ${pkg.registry} | ${downloads} | ${direct} | ${total} | ${pkg.repoUrl} |`);
    }
    lines.push("");
  }

  lines.push("## External contributors per repository (last 12 months)");
  lines.push("");
  if (report.communityRepos.length === 0) {
    lines.push("No owned repository with merged pull requests was found.");
  } else {
    lines.push("| Repository | Merged PRs | Unique external contributors |");
    lines.push("| --- | --- | --- |");
    for (const repo of report.communityRepos) {
      lines.push(
        `| ${repo.repoUrl} | ${formatNumber(repo.mergedPrs)} | ${repo.externalAuthors.length}${repo.capped ? "+ (search cap)" : ""} |`,
      );
    }
  }
  lines.push("");
  lines.push(`Merged pull requests outside your own repositories (last 12 months): **${formatNumber(report.mergedPrsOutsideOwnRepos)}**.`);
  lines.push("");

  if (report.notes.length > 0) {
    lines.push("## Notes");
    lines.push("");
    for (const note of report.notes) {
      lines.push(`- ${note}`);
    }
    lines.push("");
  }

  lines.push("## Before you submit");
  lines.push("");
  lines.push("1. Open the official page and sign in with the same email you use for Claude.");
  lines.push("2. Describe your strongest route with one clear number and one link.");
  lines.push("3. Fill in anything marked MANUAL or unchecked above.");
  lines.push("4. Keep this sheet and the linked pages as proof.");
  lines.push("");

  return lines.join("\n");
}
