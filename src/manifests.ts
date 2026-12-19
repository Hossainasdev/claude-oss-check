/** Read package names from common manifest files. */

import type { Registry } from "./types.js";

export interface ManifestPackage {
  registry: Registry;
  name: string;
  version: string | null;
}

/** Parse package.json. Returns null for private packages or missing names. */
export function parsePackageJson(text: string): ManifestPackage | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  if (record.private === true) return null;
  const name = record.name;
  if (typeof name !== "string" || name.trim() === "") return null;
  const version = typeof record.version === "string" ? record.version : null;
  return { registry: "npm", name: name.trim(), version };
}

function firstMatch(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  return match?.[1]?.trim() ?? null;
}

/** Return the lines of one TOML section, for example [project]. */
function tomlSection(text: string, sectionName: string): string | null {
  const lines = text.split(/\r?\n/);
  let current = "";
  const collected: string[] = [];
  let found = false;
  for (const line of lines) {
    const header = /^\s*\[+([^\]]+)\]+/.exec(line);
    if (header) {
      current = (header[1] ?? "").trim();
      continue;
    }
    if (current === sectionName) {
      found = true;
      collected.push(line);
    }
  }
  return found ? collected.join("\n") : null;
}

/** Parse pyproject.toml. Supports PEP 621 [project] and [tool.poetry]. */
export function parsePyproject(text: string): ManifestPackage | null {
  for (const sectionName of ["project", "tool.poetry"]) {
    const section = tomlSection(text, sectionName);
    if (!section) continue;
    const name = firstMatch(section, /^\s*name\s*=\s*["']([^"']+)["']/m);
    if (!name) continue;
    const version = firstMatch(section, /^\s*version\s*=\s*["']([^"']+)["']/m);
    return { registry: "pypi", name, version };
  }
  return null;
}

/** Parse Cargo.toml [package]. Returns null for workspace-only manifests and publish = false. */
export function parseCargoToml(text: string): ManifestPackage | null {
  const section = tomlSection(text, "package");
  if (!section) return null;
  if (/^\s*publish\s*=\s*false\s*$/m.test(section)) return null;
  const name = firstMatch(section, /^\s*name\s*=\s*["']([^"']+)["']/m);
  if (!name) return null;
  const version = firstMatch(section, /^\s*version\s*=\s*["']([^"']+)["']/m);
  return { registry: "cargo", name, version };
}

/** Manifests to try, in order. */
export const MANIFEST_FILES: Array<{ path: string; parse: (text: string) => ManifestPackage | null }> = [
  { path: "package.json", parse: parsePackageJson },
  { path: "pyproject.toml", parse: parsePyproject },
  { path: "Cargo.toml", parse: parseCargoToml },
];
