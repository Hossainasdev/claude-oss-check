import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCargoToml, parsePackageJson, parsePyproject } from "../src/manifests.ts";

test("parsePackageJson reads name and version", () => {
  const result = parsePackageJson(JSON.stringify({ name: "left-pad", version: "1.3.0" }));
  assert.deepEqual(result, { registry: "npm", name: "left-pad", version: "1.3.0" });
});

test("parsePackageJson skips private packages and bad JSON", () => {
  assert.equal(parsePackageJson(JSON.stringify({ name: "app", private: true })), null);
  assert.equal(parsePackageJson("{not json"), null);
  assert.equal(parsePackageJson(JSON.stringify({ version: "1.0.0" })), null);
});

test("parsePackageJson keeps scoped names", () => {
  const result = parsePackageJson(JSON.stringify({ name: "@scope/pkg", version: "0.1.0" }));
  assert.equal(result?.name, "@scope/pkg");
});

test("parsePyproject reads PEP 621 [project]", () => {
  const text = ["[build-system]", 'requires = ["hatchling"]', "", "[project]", 'name = "demo-lib"', 'version = "2.0.0"', ""].join("\n");
  assert.deepEqual(parsePyproject(text), { registry: "pypi", name: "demo-lib", version: "2.0.0" });
});

test("parsePyproject reads poetry section and ignores build-system name", () => {
  const text = ['[build-system]', 'name = "wrong"', "", "[tool.poetry]", 'name = "poetry-lib"', 'version = "0.3.0"'].join("\n");
  assert.deepEqual(parsePyproject(text), { registry: "pypi", name: "poetry-lib", version: "0.3.0" });
  assert.equal(parsePyproject('[build-system]\nname = "only-build"'), null);
});

test("parseCargoToml reads [package] and skips workspace manifests", () => {
  const text = ['[package]', 'name = "my-crate"', 'version = "1.2.3"', "", "[dependencies]", 'serde = "1"'].join("\n");
  assert.deepEqual(parseCargoToml(text), { registry: "cargo", name: "my-crate", version: "1.2.3" });
  assert.equal(parseCargoToml('[workspace]\nmembers = ["a"]'), null);
});

test("parseCargoToml skips publish = false", () => {
  const text = ['[package]', 'name = "internal"', 'publish = false'].join("\n");
  assert.equal(parseCargoToml(text), null);
});
