#!/usr/bin/env node
/** Command line entry point. */

import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runAudit } from "./audit.js";
import { TOOL_NAME, TOOL_VERSION } from "./constants.js";
import { HttpError } from "./http.js";
import { formatMarkdown, formatTerminal } from "./report.js";

interface CliOptions {
  username?: string;
  token?: string;
  criticalityScore?: number;
  repoScanLimit?: number;
  contributorRepoLimit?: number;
  skipDependents: boolean;
  json: boolean;
  markdownPath?: string;
  color: boolean;
  help: boolean;
  version: boolean;
}

const HELP = `${TOOL_NAME} v${TOOL_VERSION}

Check a GitHub user against the Claude for Open Source eligibility routes
and write a proof sheet you can use in the application.

Usage:
  claude-oss-check <github-username> [options]

Options:
  --token <token>          GitHub token (or set GITHUB_TOKEN / GH_TOKEN)
  --criticality <score>    Your OpenSSF criticality score, 0 to 1
  --repos <n>              Scan manifests in the n newest repositories (default 30)
  --contrib-repos <n>      Check external contributors in the n newest repositories (default 8)
  --no-dependents          Skip deps.dev dependent lookups
  --markdown <file>        Write a Markdown proof sheet to this file
  --json                   Print the report as JSON instead of text
  --no-color               Disable colors in terminal output
  --help                   Show this help
  --version                Show the version

Environment:
  GITHUB_TOKEN  Used when --token is not given. A token is strongly recommended:
                without one GitHub allows 60 requests/hour and 10 searches/minute.

Exit codes:
  0  The report was created (the verdict can still be FAIL)
  1  The check could not run (bad arguments, network error, rate limit)

This tool is not affiliated with Anthropic. Official page:
https://claude.com/contact-sales/claude-for-oss
`;

function parsePositiveInt(value: string | undefined, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${flag} needs a whole number of 1 or more.`);
  }
  return parsed;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    skipDependents: false,
    json: false,
    color: process.stdout.isTTY === true && !process.env.NO_COLOR,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;
    const next = (): string => {
      const value = argv[i + 1];
      if (value === undefined) throw new Error(`Missing value for ${arg}`);
      i++;
      return value;
    };

    switch (arg) {
      case "--help":
      case "-h":
        options.help = true;
        break;
      case "--version":
      case "-v":
        options.version = true;
        break;
      case "--token":
        options.token = next();
        break;
      case "--criticality": {
        const value = Number(next());
        if (!Number.isFinite(value) || value < 0 || value > 1) {
          throw new Error("--criticality must be a number from 0 to 1.");
        }
        options.criticalityScore = value;
        break;
      }
      case "--repos":
        options.repoScanLimit = parsePositiveInt(next(), "--repos");
        break;
      case "--contrib-repos":
        options.contributorRepoLimit = parsePositiveInt(next(), "--contrib-repos");
        break;
      case "--no-dependents":
        options.skipDependents = true;
        break;
      case "--markdown":
        options.markdownPath = next();
        break;
      case "--json":
        options.json = true;
        break;
      case "--no-color":
        options.color = false;
        break;
      default:
        if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}. Run with --help for usage.`);
        if (options.username) throw new Error(`Unexpected argument: ${arg}`);
        options.username = arg;
    }
  }

  return options;
}

async function main(): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Error: ${(error as Error).message}`);
    return 1;
  }

  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`${TOOL_VERSION}\n`);
    return 0;
  }
  if (!options.username) {
    process.stderr.write(`Error: give a GitHub username.\n\n${HELP}`);
    return 1;
  }

  const token = options.token ?? process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (options.color === false && !process.stdout.isTTY) {
    options.color = false;
  }

  try {
    const report = await runAudit({
      username: options.username,
      token,
      criticalityScore: options.criticalityScore,
      repoScanLimit: options.repoScanLimit,
      contributorRepoLimit: options.contributorRepoLimit,
      skipDependents: options.skipDependents,
    });

    if (options.markdownPath) {
      const target = resolve(process.cwd(), options.markdownPath);
      await writeFile(target, formatMarkdown(report), "utf8");
      if (!options.json) console.error(`Proof sheet written to ${target}`);
    }

    if (options.json) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(`${formatTerminal(report, { color: options.color })}\n`);
    }
    return 0;
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) {
      console.error(`Error: GitHub could not find that user or resource. Check the username: ${options.username}`);
    } else {
      console.error(`Error: ${(error as Error).message}`);
    }
    return 1;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`Unexpected error: ${String(error)}`);
    process.exitCode = 1;
  });
