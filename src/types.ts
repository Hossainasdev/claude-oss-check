/** Public types for claude-oss-check. */

export type CategoryId = "maintainer" | "core" | "active" | "community" | "critical";

export type Status = "pass" | "fail" | "manual";

/** Result of one eligibility route. */
export interface CategoryResult {
  id: CategoryId;
  title: string;
  /** One-sentence verdict. */
  summary: string;
  status: Status;
  /** The threshold this route uses, in plain words. */
  threshold: string;
  /** Lines of concrete proof (numbers, links, package names). */
  evidence: string[];
  /** What the user can do next. */
  nextStep: string;
  /** Official page to verify the route. */
  docsUrl: string;
}

/** Result of one general requirement that every applicant must meet. */
export interface GeneralRequirement {
  id: "account-age" | "recent-activity" | "osi-license" | "individual" | "residency";
  title: string;
  status: "pass" | "fail" | "manual";
  detail: string;
}

export type Registry = "npm" | "pypi" | "cargo";

/** A package found in one of the user's repositories. */
export interface PackageInfo {
  registry: Registry;
  name: string;
  version: string | null;
  repo: string;
  repoUrl: string;
  /** Downloads in the last 30 days, or null if the registry gave no data. */
  monthlyDownloads: number | null;
  /** True when the registry only reports a 90-day window and we divided it by 3. */
  monthlyDownloadsEstimated: boolean;
  /** Direct dependents reported by deps.dev, or null if unknown. */
  dependentPackages: number | null;
  /** All dependents (direct + indirect) reported by deps.dev, or null if unknown. */
  totalDependents: number | null;
  notes: string[];
}

export interface UserProfile {
  login: string;
  name: string | null;
  htmlUrl: string;
  createdAt: string;
  accountAgeYears: number;
  publicRepos: number;
  followers: number;
}

export interface CommunityRepoResult {
  repo: string;
  repoUrl: string;
  mergedPrs: number;
  externalAuthors: string[];
  /** True when GitHub's 1000-result search cap cut the list short. */
  capped: boolean;
}

export interface AuditInput {
  username: string;
  now?: Date;
  token?: string;
  /** User-supplied OpenSSF criticality score (0..1) to check the critical route. */
  criticalityScore?: number;
  /** How many owned repositories to scan for packages. */
  repoScanLimit?: number;
  /** How many owned repositories to scan for external contributors. */
  contributorRepoLimit?: number;
  /** Skip deps.dev dependent lookups. */
  skipDependents?: boolean;
}

export interface AuditReport {
  tool: { name: string; version: string; notAffiliated: true };
  generatedAt: string;
  programUrl: string;
  user: UserProfile;
  eligibility: CategoryResult[];
  general: GeneralRequirement[];
  packages: PackageInfo[];
  communityRepos: CommunityRepoResult[];
  mergedPrsOutsideOwnRepos: number;
  reposScannedForPackages: number;
  reposScannedForContributors: number;
  qualifyingRoutes: CategoryId[];
  manualRoutes: CategoryId[];
  notes: string[];
  verdict: "eligible" | "manual-review" | "not-yet";
  verdictText: string;
}

export interface GitHubRepo {
  full_name: string;
  name: string;
  html_url: string;
  fork: boolean;
  archived: boolean;
  private: boolean;
  owner: { login: string };
  pushed_at: string | null;
  stargazers_count: number;
  license: { spdx_id: string | null; name: string } | null;
  default_branch: string;
}

export interface GitHubUser {
  login: string;
  name: string | null;
  html_url: string;
  created_at: string;
  public_repos: number;
  followers: number;
}
