#!/usr/bin/env node
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildBaseline, diffAgainstBaseline, loadBaseline, saveBaseline } from "./baseline.js";
import { assertLocalUrl, isImpact, loadConfig, IMPACTS } from "./config.js";
import { evaluateGate } from "./gate.js";
import { toIssues } from "./normalize.js";
import { toConsole, toGithubAnnotations, toJsonReport, toMarkdownReport } from "./report.js";
import { scanRoutes } from "./scan.js";
import { serveStatic } from "./server.js";
import type { Baseline } from "./types.js";

const USAGE = `Usage: a11y-ci <check|baseline> --config <file> [options]

Commands
  check      scan routes, compare with the baseline, exit 1 on NEW issues
  baseline   scan routes and (re)write the baseline file with the current issues

Options
  --config <file>     JSON config (required)
  --root <dir>        serve this directory instead of config.root
  --base-url <url>    use a running local server instead of serving a directory
  --baseline <file>   override config.baseline
  --out <dir>         report directory (default: a11y-report next to the config)
  --fail-on <impact>  minor|moderate|serious|critical (default: config or minor)
  --fail-on-stale     also fail when baseline entries are no longer reported
  --allow-remote      allow a non-local --base-url
`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      config: { type: "string" },
      root: { type: "string" },
      "base-url": { type: "string" },
      baseline: { type: "string" },
      out: { type: "string" },
      "fail-on": { type: "string" },
      "fail-on-stale": { type: "boolean", default: false },
      "allow-remote": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const command = positionals[0];
  if (values.help || (command !== "check" && command !== "baseline") || !values.config) {
    console.error(USAGE);
    return values.help ? 0 : 2;
  }

  const cfg = await loadConfig(values.config);
  const failOn = values["fail-on"] ?? cfg.failOn;
  if (!isImpact(failOn)) throw new Error(`--fail-on must be one of ${IMPACTS.join(", ")}`);
  const baselinePath = values.baseline ? resolve(values.baseline) : cfg.baseline;
  const outDir = values.out ? resolve(values.out) : cfg.outDir;
  const root = values.root ? resolve(values.root) : cfg.root;
  const baseUrlArg = values["base-url"] ?? cfg.baseUrl;

  let server: Awaited<ReturnType<typeof serveStatic>> | undefined;
  let baseUrl: string;
  if (baseUrlArg && !values.root) {
    baseUrl = assertLocalUrl(baseUrlArg, values["allow-remote"]).toString();
  } else if (root) {
    server = await serveStatic(root);
    baseUrl = server.url;
  } else {
    throw new Error('Provide "root" (config or --root) or a base URL');
  }

  let scans;
  try {
    scans = await scanRoutes({ baseUrl, routes: cfg.routes, tags: cfg.tags, viewport: cfg.viewport });
  } finally {
    await server?.close();
  }
  const current = toIssues(scans);

  if (command === "baseline") {
    let previous: Baseline | undefined;
    try {
      previous = await loadBaseline(baselinePath);
    } catch {
      previous = undefined;
    }
    const next = buildBaseline(current, cfg.routes, previous);
    await saveBaseline(baselinePath, next);
    console.log(`Baseline written: ${next.issues.length} issue(s) from ${cfg.routes.length} route(s)`);
    return 0;
  }

  const baseline = await loadBaseline(baselinePath);
  const diff = diffAgainstBaseline(current, baseline, cfg.routes);
  const gate = evaluateGate(diff, { failOn, failOnStale: values["fail-on-stale"] });
  const input = { diff, gate, routes: cfg.routes, failOn };

  await mkdir(outDir, { recursive: true });
  const md = toMarkdownReport(input);
  await writeFile(join(outDir, "report.json"), toJsonReport(input), "utf8");
  await writeFile(join(outDir, "report.md"), md, "utf8");

  console.log(toConsole(input));
  if (process.env.GITHUB_ACTIONS === "true") {
    for (const line of toGithubAnnotations(input)) console.log(line);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  }
  return gate.failed ? 1 : 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  },
);
