/** Package registry download counts and deps.dev dependent counts. */

import { fetchJsonOrNull } from "./http.js";
import type { Registry } from "./types.js";

export interface DownloadStats {
  monthlyDownloads: number | null;
  /** True when the number is a rough estimate from a longer window. */
  estimated: boolean;
  version: string | null;
  note?: string;
}

interface NpmPointResponse {
  downloads: number;
}

interface NpmLatestResponse {
  version?: string;
}

interface PypiStatsResponse {
  data?: { last_month?: number };
}

interface PypiJsonResponse {
  info?: { version?: string };
}

interface CratesResponse {
  crate?: { recent_downloads?: number | null; max_stable_version?: string | null; max_version?: string | null };
}

const DEPS_DEV_SYSTEM: Record<Registry, string> = { npm: "NPM", pypi: "PYPI", cargo: "CARGO" };

interface DependentsResponse {
  dependentCount?: number;
  directDependentCount?: number;
  indirectDependentCount?: number;
}

function encodeNpmName(name: string): string {
  return name.split("/").map(encodeURIComponent).join("/");
}

/** Last 30 days of downloads from the npm downloads API. */
export async function getNpmDownloads(name: string): Promise<DownloadStats> {
  const [point, latest] = await Promise.all([
    fetchJsonOrNull<NpmPointResponse>(`https://api.npmjs.org/downloads/point/last-month/${encodeNpmName(name)}`),
    fetchJsonOrNull<NpmLatestResponse>(`https://registry.npmjs.org/${encodeNpmName(name)}/latest`).catch(() => null),
  ]);
  return {
    monthlyDownloads: point ? point.downloads : null,
    estimated: false,
    version: latest?.version ?? null,
    note: point ? undefined : "npm registry returned no download data (not published or too new).",
  };
}

/** Last 30 days of downloads from pypistats.org. */
export async function getPypiDownloads(name: string): Promise<DownloadStats> {
  const [stats, meta] = await Promise.all([
    fetchJsonOrNull<PypiStatsResponse>(`https://pypistats.org/api/packages/${encodeURIComponent(name)}/recent`),
    fetchJsonOrNull<PypiJsonResponse>(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`).catch(() => null),
  ]);
  const downloads = stats?.data?.last_month;
  return {
    monthlyDownloads: typeof downloads === "number" ? downloads : null,
    estimated: false,
    version: meta?.info?.version ?? null,
    note: typeof downloads === "number" ? undefined : "PyPI stats returned no download data (not published or too new).",
  };
}

/**
 * crates.io only reports downloads for the last 90 days.
 * We divide by 3 to estimate a monthly number and mark it as estimated.
 */
export async function getCratesDownloads(name: string): Promise<DownloadStats> {
  const data = await fetchJsonOrNull<CratesResponse>(
    `https://crates.io/api/v1/crates/${encodeURIComponent(name)}`,
  );
  const crate = data?.crate;
  const recent = crate?.recent_downloads;
  return {
    monthlyDownloads: typeof recent === "number" ? Math.round(recent / 3) : null,
    estimated: typeof recent === "number",
    version: crate?.max_stable_version ?? crate?.max_version ?? null,
    note:
      typeof recent === "number"
        ? "crates.io reports a 90-day total. The monthly number is that total divided by 3."
        : "crates.io returned no download data (not published or too new).",
  };
}

export function getDownloads(registry: Registry, name: string): Promise<DownloadStats> {
  switch (registry) {
    case "npm":
      return getNpmDownloads(name);
    case "pypi":
      return getPypiDownloads(name);
    case "cargo":
      return getCratesDownloads(name);
  }
}

interface PackageVersionsResponse {
  versions?: Array<{ versionKey?: { version?: string }; publishedAt?: string; isDefault?: boolean }>;
}

async function fetchDependents(
  registry: Registry,
  name: string,
  version: string,
): Promise<{ direct: number; total: number } | null> {
  const system = DEPS_DEV_SYSTEM[registry];
  const url = `https://api.deps.dev/v3alpha/systems/${system}/packages/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}:dependents`;
  const data = await fetchJsonOrNull<DependentsResponse>(url);
  if (!data || typeof data.dependentCount !== "number") return null;
  return {
    direct: typeof data.directDependentCount === "number" ? data.directDependentCount : data.dependentCount,
    total: data.dependentCount,
  };
}

/**
 * Direct and total dependent-package counts from deps.dev.
 * New releases are often not indexed yet. On a miss, this tries the deps.dev default
 * version and then up to three recent versions. Returns null when deps.dev has no data.
 */
export async function getDependents(
  registry: Registry,
  name: string,
  version: string,
): Promise<{ direct: number; total: number; matchedVersion: string } | null> {
  const exact = await fetchDependents(registry, name, version);
  if (exact) return { ...exact, matchedVersion: version };

  const system = DEPS_DEV_SYSTEM[registry];
  const list = await fetchJsonOrNull<PackageVersionsResponse>(
    `https://api.deps.dev/v3/systems/${system}/packages/${encodeURIComponent(name)}`,
  ).catch(() => null);
  const candidates = (list?.versions ?? [])
    .filter((item) => typeof item.versionKey?.version === "string" && item.versionKey.version !== version)
    .sort((a, b) => {
      const defaultDelta = Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault));
      if (defaultDelta !== 0) return defaultDelta;
      return Date.parse(b.publishedAt ?? "0") - Date.parse(a.publishedAt ?? "0");
    })
    .slice(0, 3);

  for (const candidate of candidates) {
    const candidateVersion = candidate.versionKey?.version;
    if (!candidateVersion) continue;
    const result = await fetchDependents(registry, name, candidateVersion);
    if (result) return { ...result, matchedVersion: candidateVersion };
  }
  return null;
}
