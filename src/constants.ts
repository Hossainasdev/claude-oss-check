/** Thresholds published by the Claude for Open Source program. */

export const PROGRAM_URL = "https://claude.com/contact-sales/claude-for-oss";
export const TERMS_URL = "https://anthropic.com/claude-for-oss-terms";

export const DOWNLOADS_PER_MONTH_THRESHOLD = 200_000;
export const DEPENDENT_PACKAGES_THRESHOLD = 100;
export const DEPENDENT_REPOS_THRESHOLD = 500;
export const MERGED_PRS_OUTSIDE_THRESHOLD = 100;
export const EXTERNAL_CONTRIBUTORS_THRESHOLD = 20;
export const CRITICALITY_SCORE_THRESHOLD = 0.4;
export const ACCOUNT_AGE_YEARS_MIN = 2;
export const RECENT_ACTIVITY_DAYS = 90;

export const TOOL_NAME = "claude-oss-check";
export const TOOL_VERSION = "0.1.0";

export const DEFAULT_REPO_SCAN_LIMIT = 30;
export const DEFAULT_CONTRIBUTOR_REPO_LIMIT = 8;
/** GitHub search returns at most 1000 results per query. */
export const SEARCH_RESULT_CAP = 1000;
