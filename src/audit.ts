/** Orchestrates data collection and produces an AuditReport. */

import {
  DEFAULT_CONTRIBUTOR_REPO_LIMIT,
  DEFAULT_REPO_SCAN_LIMIT,
  PROGRAM_URL,
  RECENT_ACTIVITY_DAYS,
  TOOL_NAME,
  TOOL_VERSION,
} from "./constants.js";
import {
  buildUserProfile,
  dateDaysAgo,
  evaluateActive,
  evaluateCommunity,
  evaluateCore,
  evaluateCriticality,
  evaluateGeneral,
  evaluateMaintainer,
  formatDate,
} from "./checks.js";
import { GitHubClient } from "./github.js";
import { MANIFEST_FILES, type ManifestPackage } from "./manifests.js";
import { getDependents, getDownloads } from "./registries.js";
import type {
  AuditInput,
  AuditReport,
  CategoryId,
  CommunityRepoResult,
  GitHubRepo,
  PackageInfo,
} from "./types.js";

function isPushedSince(repo: GitHubRepo, since: Date): boolean {
  return repo.pushed_at !== null && Date.parse(repo.pushed_at) >= since.getTime();
}

async function discoverPackages(
  github: GitHubClient,
  repos: GitHubRepo[],
  options: { skipDependents: boolean; notes: string[] },
): Promise<PackageInfo[]> {
  const found: Array<{ manifest: ManifestPackage; repo: GitHubRepo }> = [];
  const seen = new Set<string>();

  const worker = async (repo: GitHubRepo): Promise<void> => {
    const [owner, name] = repo.full_name.split("/");
    if (!owner || !name) return;
    for (const file of MANIFEST_FILES) {
      const text = await github.getTextFile(owner, name, file.path, repo.default_branch);
      if (text === null) continue;
      const manifest = file.parse(text);
      if (!manifest) break;
      const key = `${manifest.registry}:${manifest.name}`;
      if (!seen.has(key)) {
        seen.add(key);
        found.push({ manifest, repo });
      }
      break;
    }
  };

  // Run in small batches to stay friendly to rate limits.
  const batchSize = 5;
  for (let i = 0; i < repos.length; i += batchSize) {
    const batch = repos.slice(i, i + batchSize);
    await Promise.all(batch.map((repo) => worker(repo)));
  }

  const packages: PackageInfo[] = [];
  for (const { manifest, repo } of found) {
    const notes: string[] = [];
    let monthlyDownloads: number | null = null;
    let estimated = false;
    let version: string | null = manifest.version;
    let dependentPackages: number | null = null;
    let totalDependents: number | null = null;

    try {
      const stats = await getDownloads(manifest.registry, manifest.name);
      monthlyDownloads = stats.monthlyDownloads;
      estimated = stats.estimated;
      version = stats.version ?? version;
      if (stats.note) notes.push(stats.note);
    } catch (error) {
      notes.push(`Download lookup failed: ${String(error)}`);
    }

    if (!options.skipDependents && version && monthlyDownloads !== null) {
      try {
        const dependents = await getDependents(manifest.registry, manifest.name, version);
        if (dependents) {
          dependentPackages = dependents.direct;
          totalDependents = dependents.total;
          if (dependents.matchedVersion !== version) {
            notes.push(
              `deps.dev has not indexed ${manifest.registry}:${manifest.name}@${version} yet. Dependent counts come from version ${dependents.matchedVersion}.`,
            );
          }
        } else {
          notes.push("deps.dev returned no dependent data for this package version.");
        }
      } catch (error) {
        notes.push(`deps.dev lookup failed: ${String(error)}`);
      }
    }

    packages.push({
      registry: manifest.registry,
      name: manifest.name,
      version,
      repo: repo.full_name,
      repoUrl: repo.html_url,
      monthlyDownloads,
      monthlyDownloadsEstimated: estimated,
      dependentPackages,
      totalDependents,
      notes,
    });
  }

  return packages.sort((a, b) => (b.monthlyDownloads ?? -1) - (a.monthlyDownloads ?? -1));
}

export async function runAudit(input: AuditInput): Promise<AuditReport> {
  const now = input.now ?? new Date();
  const username = input.username.replace(/^@/, "").trim();
  if (!/^[A-Za-z0-9-]{1,39}$/.test(username)) {
    throw new Error(`Invalid GitHub username: "${input.username}"`);
  }

  const notes: string[] = [];
  if (!input.token) {
    notes.push(
      "No GitHub token given. Unauthenticated limits are 60 requests/hour and 10 searches/minute, so scans may fail. Pass --token or set GITHUB_TOKEN.",
    );
  }

  const github = new GitHubClient(input.token);
  const rawUser = await github.getUser(username);
  const user = buildUserProfile(rawUser, now);
  const allOwned = await github.listOwnedRepos(user.login);
  const owned = allOwned.slice(0, 300);

  const since12Date = dateDaysAgo(now, 365);
  const since12 = formatDate(since12Date);
  const since90 = dateDaysAgo(now, RECENT_ACTIVITY_DAYS);

  const mergedPrsOutsideOwnRepos = await github.countMergedPrsOutsideOwnRepos(user.login, since12);

  const repoScanLimit = input.repoScanLimit ?? DEFAULT_REPO_SCAN_LIMIT;
  const contributorRepoLimit = input.contributorRepoLimit ?? DEFAULT_CONTRIBUTOR_REPO_LIMIT;

  const reposForPackages = owned.slice(0, repoScanLimit);
  const packages = await discoverPackages(github, reposForPackages, {
    skipDependents: input.skipDependents === true,
    notes,
  });
  if (owned.length > reposForPackages.length) {
    notes.push(
      `Scanned manifests in the ${reposForPackages.length} most recently pushed of ${owned.length} owned repositories. Use --repos <n> to scan more.`,
    );
  }
  notes.push("Monorepo workspace packages below the repository root are not scanned. Check those packages on the registry by hand.");

  const communityRepos: CommunityRepoResult[] = [];
  const reposForContributors = owned
    .filter((repo) => !repo.archived && isPushedSince(repo, since12Date))
    .slice(0, contributorRepoLimit);
  for (const repo of reposForContributors) {
    const [owner, name] = repo.full_name.split("/");
    if (!owner || !name) continue;
    const result = await github.listMergedPrAuthors(owner, name, since12);
    communityRepos.push({
      repo: repo.full_name,
      repoUrl: repo.html_url,
      mergedPrs: result.total,
      externalAuthors: result.authors,
      capped: result.capped,
    });
  }
  if (owned.length > reposForContributors.length) {
    notes.push(
      `Checked external contributors in the ${reposForContributors.length} most recently pushed non-archived repositories. Use --contrib-repos <n> to check more.`,
    );
  }

  let recentPublicActivity = false;
  try {
    recentPublicActivity = await github.hasPublicActivitySince(user.login, since90.toISOString());
  } catch (error) {
    notes.push(`Could not read public events: ${String(error)}`);
  }

  const maintainer = evaluateMaintainer(packages);
  const core = evaluateCore();
  const active = evaluateActive(mergedPrsOutsideOwnRepos, since12);
  const community = evaluateCommunity(communityRepos, since12);
  const critical = evaluateCriticality(input.criticalityScore);

  const eligibility = [maintainer, core, active, community, critical];
  const general = evaluateGeneral({
    user,
    repos: owned,
    recentPublicActivity,
    sinceActivityDate: formatDate(since90),
  });

  const qualifyingRoutes = eligibility.filter((c) => c.status === "pass").map((c) => c.id);
  const manualRoutes: CategoryId[] = eligibility.filter((c) => c.status === "manual").map((c) => c.id);
  const failedGeneral = general.filter((g) => g.status === "fail");

  let verdict: AuditReport["verdict"];
  let verdictText: string;
  if (qualifyingRoutes.length > 0) {
    verdict = "eligible";
    verdictText =
      failedGeneral.length === 0
        ? "You appear to meet at least one eligibility route and the general requirements this tool can check. Apply on the official page."
        : `You appear to meet at least one route, but ${failedGeneral.length} general requirement(s) failed: ${failedGeneral.map((g) => g.title).join("; ")}. Fix these before you apply.`;
  } else if (manualRoutes.length > 0) {
    verdict = "manual-review";
    verdictText =
      "No route was confirmed from public data. Manual routes remain (core contributor, criticality score), and you can always apply through the discretionary route if the ecosystem depends on your work.";
  } else {
    verdict = "not-yet";
    verdictText = "No route was met with the data checked. Grow your strongest route, then apply again.";
  }

  return {
    tool: { name: TOOL_NAME, version: TOOL_VERSION, notAffiliated: true },
    generatedAt: now.toISOString(),
    programUrl: PROGRAM_URL,
    user,
    eligibility,
    general,
    packages,
    communityRepos,
    mergedPrsOutsideOwnRepos,
    reposScannedForPackages: reposForPackages.length,
    reposScannedForContributors: reposForContributors.length,
    qualifyingRoutes,
    manualRoutes,
    notes,
    verdict,
    verdictText,
  };
}
