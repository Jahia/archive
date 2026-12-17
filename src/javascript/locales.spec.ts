import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const srcDir = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.resolve(srcDir, "../main/resources/javascript/locales");
type Locale = { [key: string]: string | Locale };

const locales: Record<string, Locale> = Object.fromEntries(
  ["en", "fr"].map((lng) => [
    lng,
    JSON.parse(fs.readFileSync(path.join(localesDir, `${lng}.json`), "utf-8")),
  ]),
);

const byName = (a: string, b: string) => a.localeCompare(b);

const leafKeys = (object: Locale, prefix = ""): string[] =>
  Object.entries(object).flatMap(([key, value]) =>
    value !== null && typeof value === "object"
      ? leafKeys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

const propertyNames = (object: Locale): string[] =>
  Object.entries(object).flatMap(([key, value]) =>
    value !== null && typeof value === "object" ? [key, ...propertyNames(value)] : [key],
  );

const resolves = (object: Locale, key: string) => {
  const value = key
    .split(".")
    .reduce<string | Locale | undefined>(
      (node, part) => (node && typeof node === "object" ? node[part] : undefined),
      object,
    );
  return typeof value === "string";
};

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(file);
    }

    return /\.[jt]sx?$/.test(entry.name) && !/\.(spec|d)\.[jt]sx?$/.test(entry.name) ? [file] : [];
  });
const usedKeys = [
  ...new Set(
    sourceFiles(srcDir).flatMap((file: string) =>
      [
        ...fs
          .readFileSync(file, "utf-8")
          .matchAll(/['"`](?:archive:)?((?:label|dialog|button|error|notification)\.[\w.]+)['"`]/g),
      ].map((match) => match[1]),
    ),
  ),
].sort(byName);

// i18next 19, the one a standard Jahia 8.2 shares, splits a key on its dots and never reads a flat one
describe.each(Object.keys(locales))("locales/%s.json", (lng) => {
  it("is nested: no property name holds a dot", () => {
    expect(propertyNames(locales[lng]).filter((name) => name.includes("."))).toEqual([]);
  });

  it("has the same keys as en.json", () => {
    expect(leafKeys(locales[lng]).sort(byName)).toEqual(leafKeys(locales.en).sort(byName));
  });

  it("translates every key the code uses", () => {
    expect(usedKeys.length).toBeGreaterThan(0);
    const missing = usedKeys.filter(
      (key: string) =>
        !resolves(locales[lng], key) &&
        !resolves(locales[lng], `${key}_one`) &&
        !resolves(locales[lng], `${key}_plural`),
    );
    expect(missing).toEqual([]);
  });
});
