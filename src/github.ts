/** Minimal GitHub REST API client. Uses only global fetch. */

import { fetchJson, HttpError } from "./http.js";
import type { GitHubRepo, GitHubUser } from "./types.js";

const API = "https://api.github.com";

interface SearchIssuesResponse {
  total_count: number;
  incomplete_results: boolean;
  items: Array<{ user: { login: string; type?: string } | null }>;
}

interface ContentFile {
  type?: string;
  encoding?: string;
  content?: string;
}

interface PublicEvent {
  type: string;
  created_at: string;
}

export class GitHubClient {
  constructor(private readonly token?: string) {}

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
    };
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    return headers;
  }

  private get<T>(path: string): Promise<T> {
    return fetchJson<T>(`${API}${path}`, { headers: this.headers() });
  }

  getUser(username: string): Promise<GitHubUser> {
    return this.get<GitHubUser>(`/users/${encodeURIComponent(username)}`);
  }

  /** List public repositories owned by the user, newest push first. Forks are removed. */
  async listOwnedRepos(username: string): Promise<GitHubRepo[]> {
    const repos: GitHubRepo[] = [];
    for (let page = 1; page <= 3; page++) {
      const batch = await this.get<GitHubRepo[]>(
        `/users/${encodeURIComponent(username)}/repos?per_page=100&page=${page}&sort=pushed&direction=desc&type=owner`,
      );
      repos.push(...batch.filter((repo) => !repo.fork));
      if (batch.length < 100) break;
    }
    return repos;
  }

  /** Read a text file from a repository. Returns null when the file does not exist. */
  async getTextFile(owner: string, repo: string, path: string, ref: string): Promise<string | null> {
    const url = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}?ref=${encodeURIComponent(ref)}`;
    try {
      const data = await this.get<ContentFile>(url);
      if (!data.content || data.encoding !== "base64") return null;
      return Buffer.from(data.content, "base64").toString("utf8");
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }
  }

  /** Count merged pull requests authored by the user in repositories they do not own. */
  async countMergedPrsOutsideOwnRepos(username: string, sinceDate: string): Promise<number> {
    const query = `author:${username} type:pr is:merged merged:>=${sinceDate} -user:${username}`;
    const params = new URLSearchParams({ q: query, per_page: "1" });
    const data = await this.get<SearchIssuesResponse>(`/search/issues?${params.toString()}`);
    return data.total_count;
  }

  /**
   * Find authors of merged pull requests in one repository since a date.
   * GitHub search returns at most 1000 results. The result is marked capped when that limit is reached.
   */
  async listMergedPrAuthors(
    owner: string,
    repo: string,
    sinceDate: string,
  ): Promise<{ authors: string[]; total: number; capped: boolean }> {
    const query = `repo:${owner}/${repo} type:pr is:merged merged:>=${sinceDate}`;
    const authors = new Set<string>();
    let total = 0;
    let fetched = 0;

    for (let page = 1; page <= 10; page++) {
      const params = new URLSearchParams({ q: query, per_page: "100", page: String(page) });
      const data = await this.get<SearchIssuesResponse>(`/search/issues?${params.toString()}`);
      total = data.total_count;
      for (const item of data.items) {
        const login = item.user?.login;
        const type = item.user?.type;
        if (!login) continue;
        if (type === "Bot" || login.endsWith("[bot]")) continue;
        if (login.toLowerCase() === owner.toLowerCase()) continue;
        authors.add(login);
      }
      fetched += data.items.length;
      if (data.items.length < 100) break;
    }

    return { authors: [...authors].sort((a, b) => a.localeCompare(b)), total, capped: total > 1000 && fetched >= 1000 };
  }

  /** True when the user has any public event (commit, PR, review, release, issue) since the given time. */
  async hasPublicActivitySince(username: string, sinceIso: string): Promise<boolean> {
    const typeParam = [
      "PushEvent",
      "PullRequestEvent",
      "PullRequestReviewEvent",
      "PullRequestReviewCommentEvent",
      "ReleaseEvent",
      "IssuesEvent",
      "CreateEvent",
    ]
      .map((type) => `type=${type}`)
      .join("&");
    const data = await this.get<PublicEvent[]>(
      `/users/${encodeURIComponent(username)}/events/public?per_page=100&${typeParam}`,
    );
    const since = Date.parse(sinceIso);
    return data.some((event) => Date.parse(event.created_at) >= since);
  }
}
