/** Pure functions that turn collected data into route results. No network access. */

import {
  ACCOUNT_AGE_YEARS_MIN,
  CRITICALITY_SCORE_THRESHOLD,
  DEPENDENT_PACKAGES_THRESHOLD,
  DEPENDENT_REPOS_THRESHOLD,
  DOWNLOADS_PER_MONTH_THRESHOLD,
  EXTERNAL_CONTRIBUTORS_THRESHOLD,
  MERGED_PRS_OUTSIDE_THRESHOLD,
  PROGRAM_URL,
  RECENT_ACTIVITY_DAYS,
  SEARCH_RESULT_CAP,
  TERMS_URL,
} from "./constants.js";
import type {
  CategoryResult,
  CommunityRepoResult,
  GeneralRequirement,
  GitHubRepo,
  PackageInfo,
  UserProfile,
} from "./types.js";

export function dateDaysAgo(now: Date, days: number): Date {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function yearsBetween(earlier: Date, later: Date): number {
  const ms = later.getTime() - earlier.getTime();
  return ms / (365.25 * 24 * 60 * 60 * 1000);
}

export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

export function buildUserProfile(
  user: { login: string; name: string | null; html_url: string; created_at: string; public_repos: number; followers: number },
  now: Date,
): UserProfile {
  const created = new Date(user.created_at);
  return {
    login: user.login,
    name: user.name,
    htmlUrl: user.html_url,
    createdAt: user.created_at,
    accountAgeYears: Math.max(0, yearsBetween(created, now)),
    publicRepos: user.public_repos,
    followers: user.followers,
  };
}

export function evaluateMaintainer(packages: PackageInfo[]): CategoryResult {
  const monthlyDownloads = packages.reduce((sum, pkg) => sum + (pkg.monthlyDownloads ?? 0), 0);
  const dependentPackages = packages.reduce((sum, pkg) => sum + (pkg.dependentPackages ?? 0), 0);
  const estimated = packages.filter((pkg) => pkg.monthlyDownloadsEstimated).map((pkg) => `${pkg.registry}:${pkg.name}`);

  const downloadsPass = monthlyDownloads >= DOWNLOADS_PER_MONTH_THRESHOLD;
  const dependentsPass = dependentPackages >= DEPENDENT_PACKAGES_THRESHOLD;
  const pass = downloadsPass || dependentsPass;

  const evidence = packages
    .filter((pkg) => pkg.monthlyDownloads !== null || pkg.dependentPackages !== null)
    .sort((a, b) => (b.monthlyDownloads ?? 0) - (a.monthlyDownloads ?? 0))
    .map((pkg) => {
      const downloads =
        pkg.monthlyDownloads === null
          ? "no download data"
          : `${formatNumber(pkg.monthlyDownloads)} downloads/month${pkg.monthlyDownloadsEstimated ? " (estimated)" : ""}`;
      const dependents =
        pkg.dependentPackages === null
          ? "dependents unknown"
          : `${formatNumber(pkg.dependentPackages)} dependent packages (${formatNumber(pkg.totalDependents ?? pkg.dependentPackages)} incl. indirect)`;
      return `${pkg.registry}:${pkg.name} — ${downloads}, ${dependents} — ${pkg.repoUrl}`;
    });

  if (packages.length === 0) {
    evidence.push("No public npm, PyPI or Cargo package was found in the scanned repositories.");
  } else {
    evidence.unshift(
      `Totals: ${formatNumber(monthlyDownloads)} downloads/month, ${formatNumber(dependentPackages)} direct dependent packages across ${packages.length} package(s).`,
    );
  }
  if (estimated.length > 0) {
    evidence.push(`crates.io values are estimates: 90-day downloads divided by 3 (${estimated.join(", ")}).`);
  }
  evidence.push(
    `Dependent repositories (threshold ${formatNumber(DEPENDENT_REPOS_THRESHOLD)}) are not measured by this tool. Check them manually if you need that route.`,
  );

  return {
    id: "maintainer",
    title: "Maintainers and library authors",
    status: pass ? "pass" : "fail",
    threshold: `${formatNumber(DOWNLOADS_PER_MONTH_THRESHOLD)} downloads/month, OR ${DEPENDENT_PACKAGES_THRESHOLD} dependent packages, OR ${formatNumber(DEPENDENT_REPOS_THRESHOLD)} dependent repositories`,
    summary: pass
      ? `You meet this route: ${downloadsPass ? `${formatNumber(monthlyDownloads)} downloads/month` : `${dependentPackages} dependent packages`}.`
      : `You have ${formatNumber(monthlyDownloads)} downloads/month and ${dependentPackages} dependent packages. You need ${formatNumber(DOWNLOADS_PER_MONTH_THRESHOLD)} downloads/month, ${DEPENDENT_PACKAGES_THRESHOLD} dependent packages, or ${formatNumber(DEPENDENT_REPOS_THRESHOLD)} dependent repositories.`,
    evidence,
    nextStep: pass
      ? "Link the package registry page and the repository in your application. One clear number is enough."
      : "Grow real usage, or check the dependent repository count manually. If your package is quietly used, use the discretionary route and explain why it matters.",
    docsUrl: PROGRAM_URL,
  };
}

export function evaluateCore(): CategoryResult {
  return {
    id: "core",
    title: "Core contributors",
    status: "manual",
    threshold: "Listed committer or maintainer on a recognized foundation or language project",
    summary: "This route needs a named role on a foundation or language project. The tool cannot verify it for you.",
    evidence: [
      "Recognized examples: CPython, the Rust team, Node.js TSC, Apache PMC, CNCF, Kubernetes, the Linux kernel, Django, Rails, or similar.",
      `A maintainer listing or commit bit on the official project page is good proof.`,
    ],
    nextStep: "If you hold such a role, add the maintainer listing link (for example a GOVERNANCE.md or a foundation page) to your application.",
    docsUrl: PROGRAM_URL,
  };
}

export function evaluateActive(mergedPrsOutsideOwnRepos: number, sinceDate: string): CategoryResult {
  const pass = mergedPrsOutsideOwnRepos >= MERGED_PRS_OUTSIDE_THRESHOLD;
  const remaining = Math.max(0, MERGED_PRS_OUTSIDE_THRESHOLD - mergedPrsOutsideOwnRepos);
  return {
    id: "active",
    title: "Active contributors",
    status: pass ? "pass" : "fail",
    threshold: `${MERGED_PRS_OUTSIDE_THRESHOLD}+ merged pull requests in repositories you do not own, in the last 12 months`,
    summary: pass
      ? `You meet this route: ${mergedPrsOutsideOwnRepos} merged pull requests outside your own repositories since ${sinceDate}.`
      : `You have ${mergedPrsOutsideOwnRepos} merged pull requests outside your own repositories since ${sinceDate}. You need ${MERGED_PRS_OUTSIDE_THRESHOLD} (${remaining} more).`,
    evidence: [
      `GitHub search: author:${"<you>"} type:pr is:merged -user:<you> merged:>=${sinceDate} → ${formatNumber(mergedPrsOutsideOwnRepos)} results`,
      "Only public repositories are counted. Merged PRs in your own repositories are excluded.",
    ],
    nextStep: pass
      ? "Save the GitHub search URL as proof. It shows the count and the dates."
      : "Contribute merged pull requests to repositories you do not own. PRs must be merged, not only opened.",
    docsUrl: PROGRAM_URL,
  };
}

export function evaluateCommunity(repos: CommunityRepoResult[], sinceDate: string): CategoryResult {
  const best = [...repos].sort((a, b) => b.externalAuthors.length - a.externalAuthors.length)[0];
  const bestCount = best?.externalAuthors.length ?? 0;
  const pass = bestCount >= EXTERNAL_CONTRIBUTORS_THRESHOLD;

  const evidence = [...repos]
    .sort((a, b) => b.externalAuthors.length - a.externalAuthors.length)
    .slice(0, 5)
    .map((repo) => {
      const capped = repo.capped ? ` (GitHub search cap of ${SEARCH_RESULT_CAP} results reached, real count may be higher)` : "";
      return `${repo.repo} — ${repo.externalAuthors.length} unique external contributors with merged PRs since ${sinceDate}${capped} — ${repo.repoUrl}`;
    });

  if (repos.length === 0) {
    evidence.push("No owned repository with recent merged pull requests was found.");
  }

  return {
    id: "community",
    title: "Community builders",
    status: pass ? "pass" : "fail",
    threshold: `${EXTERNAL_CONTRIBUTORS_THRESHOLD}+ unique external contributors with merged pull requests in one of your repositories, in the last 12 months`,
    summary: pass
      ? `You meet this route: ${best?.repo} has ${bestCount} unique external contributors since ${sinceDate}.`
      : `The best repository has ${bestCount} unique external contributors since ${sinceDate}. You need ${EXTERNAL_CONTRIBUTORS_THRESHOLD} in one repository.`,
    evidence,
    nextStep: pass
      ? "Use the contributor list of that repository as proof. Mention the repository and the exact count."
      : "Label issues as good first issues, review PRs fast, and credit contributors. External means a GitHub login that is not you and not a bot.",
    docsUrl: PROGRAM_URL,
  };
}

export function evaluateCriticality(score: number | undefined): CategoryResult {
  const threshold = `OpenSSF criticality score of ${CRITICALITY_SCORE_THRESHOLD} or higher for any repository you maintain`;
  if (score === undefined) {
    return {
      id: "critical",
      title: "Critical infrastructure",
      status: "manual",
      threshold,
      summary: "No criticality score was given. OpenSSF no longer hosts a public score API, so pass one with --criticality.",
      evidence: [
        "Get a score with the OpenSSF tool: go install github.com/ossf/criticality_score/v2/cmd/criticality_score@latest",
        "Then run: criticality_score -depsdev-disable https://github.com/<owner>/<repo>",
        "Latest published data lives in github.com/ossf/criticality_score/tree/main/data.",
      ],
      nextStep: `Run the OpenSSF tool, then re-run this check with --criticality <score>.`,
      docsUrl: TERMS_URL,
    };
  }
  const pass = score >= CRITICALITY_SCORE_THRESHOLD;
  const rounded = Number.isFinite(score) ? score.toFixed(3) : String(score);
  return {
    id: "critical",
    title: "Critical infrastructure",
    status: pass ? "pass" : "fail",
    threshold,
    summary: pass
      ? `You meet this route: criticality score ${rounded} is at or above ${CRITICALITY_SCORE_THRESHOLD}.`
      : `Criticality score ${rounded} is below ${CRITICALITY_SCORE_THRESHOLD}.`,
    evidence: [`OpenSSF criticality score: ${rounded} (threshold ${CRITICALITY_SCORE_THRESHOLD})`],
    nextStep: pass
      ? "Attach the criticality score output for the repository in your application."
      : "Pick a repository the ecosystem depends on, or use another route.",
    docsUrl: TERMS_URL,
  };
}

const OSI_LICENSES = new Set([
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "GPL-2.0",
  "GPL-3.0",
  "LGPL-2.1",
  "LGPL-3.0",
  "AGPL-3.0",
  "MPL-2.0",
  "ISC",
  "Unlicense",
  "CC0-1.0",
  "EUPL-1.2",
  "Artistic-2.0",
  "Zlib",
  "BSL-1.0",
]);

export function isOsiLicense(spdxId: string | null | undefined): boolean {
  if (!spdxId) return false;
  if (spdxId === "NOASSERTION" || spdxId === "OTHER") return false;
  if (OSI_LICENSES.has(spdxId)) return true;
  // Composite SPDX expressions: accept when any part is a known OSI license.
  return spdxId.split(/[\s()]+|OR|AND|WITH/).some((part) => OSI_LICENSES.has(part));
}

export function evaluateGeneral(input: {
  user: UserProfile;
  repos: GitHubRepo[];
  recentPublicActivity: boolean;
  sinceActivityDate: string;
}): GeneralRequirement[] {
  const { user, repos, recentPublicActivity, sinceActivityDate } = input;

  const licensed = repos
    .map((repo) => ({ repo: repo.full_name, spdx: repo.license?.spdx_id ?? null, name: repo.license?.name ?? null }))
    .filter((repo) => isOsiLicense(repo.spdx));

  return [
    {
      id: "account-age",
      title: "GitHub account at least 2 years old",
      status: user.accountAgeYears >= ACCOUNT_AGE_YEARS_MIN ? "pass" : "fail",
      detail: `Account created ${formatDate(new Date(user.createdAt))} (${user.accountAgeYears.toFixed(1)} years old).`,
    },
    {
      id: "recent-activity",
      title: `Public open-source activity in the last ${RECENT_ACTIVITY_DAYS} days`,
      status: recentPublicActivity ? "pass" : "fail",
      detail: recentPublicActivity
        ? `Public commit, pull request, review, release or issue activity found since ${sinceActivityDate}.`
        : `No public event found since ${sinceActivityDate}. Private-only work may still count, but public activity is the safe proof.`,
    },
    {
      id: "osi-license",
      title: "At least one maintained project with an OSI-approved license",
      status: licensed.length > 0 ? "pass" : "fail",
      detail:
        licensed.length > 0
          ? `${licensed.length} repositor${licensed.length === 1 ? "y" : "ies"} with an OSI-approved license, for example ${licensed[0]?.repo} (${licensed[0]?.spdx}).`
          : "No OSI-approved license (MIT, Apache-2.0, BSD, GPL and similar) was found on your public repositories.",
    },
    {
      id: "individual",
      title: "You apply as an individual, aged 18 or older",
      status: "manual",
      detail: "Anthropic reviews this. Companies, employees of Anthropic and their families cannot apply.",
    },
    {
      id: "residency",
      title: "You live where Claude is offered and are not under US sanctions",
      status: "manual",
      detail: `Check the supported countries list and the terms: ${TERMS_URL}`,
    },
  ];
}
