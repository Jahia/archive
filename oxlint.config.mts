import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const url = "https://raw.githubusercontent.com/Jahia/jahia-dev/v1.1.0/oxlintrc.json";
const sha256 = "4837fb22a15585c34ede4c957e72defc706b3d90fcfac422f8aadd6793a1ff19";
const cache = new URL(`node_modules/.cache/jahia-dev/${sha256}.json`, import.meta.url);
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

async function load() {
  const cached = await readFile(cache, "utf8").catch(() => "");
  if (digest(cached) === sha256) return JSON.parse(cached);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const text = await response.text();
  if (digest(text) !== sha256) throw new Error(`${url}: sha256 is ${digest(text)}`);
  await mkdir(new URL(".", cache), { recursive: true });
  await writeFile(cache, text);
  return JSON.parse(text);
}

const shared = await load();

export default {
  extends: [shared],
  env: shared.env,
  globals: shared.globals,
  ignorePatterns: [
    "src/main/resources/javascript/**",
    "node/**",
    "target/**",
    "src/javascript/graphql-env.d.ts",
  ],
  jsPlugins: ["eslint-plugin-sonarjs"],
  rules: {
    "sonarjs/cognitive-complexity": ["error", 15],
    "sonarjs/no-nested-conditional": "error",
    "sonarjs/no-nested-template-literals": "error",
    "sonarjs/slow-regex": "error",
    "sonarjs/super-linear-regex": "error",
    "sonarjs/duplicates-in-character-class": "error",
    "sonarjs/anchor-precedence": "error",
    "unicorn/prefer-string-replace-all": "error",
    "unicorn/prefer-code-point": "error",
    "unicorn/prefer-string-raw": "error",
    "unicorn/prefer-at": "error",
    "unicorn/prefer-export-from": "error",
    "unicorn/prefer-single-call": "error",
    "unicorn/prefer-set-has": "error",
    "unicorn/prefer-global-this": "error",
    "react/no-array-index-key": "error",
    "jsx-a11y/prefer-tag-over-role": "error",
    "jsx-a11y/no-noninteractive-tabindex": "error",
    "jsx-a11y/no-noninteractive-element-interactions": "error",
  },
};
