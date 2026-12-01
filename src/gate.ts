import { IMPACT_RANK } from "./normalize.js";
import type { DiffResult, Impact, Issue } from "./types.js";

export interface GateOptions {
  /** New issues with impact below this level are reported but do not fail the run. */
  failOn: Impact;
  /** Also fail when baseline entries are no longer reported (forces baseline cleanup). */
  failOnStale: boolean;
}

export interface GateResult {
  failed: boolean;
  blocking: Issue[];
  belowThreshold: Issue[];
  staleFails: boolean;
}

export function evaluateGate(diff: DiffResult, opts: GateOptions): GateResult {
  const min = IMPACT_RANK[opts.failOn];
  const blocking = diff.newIssues.filter((i) => IMPACT_RANK[i.impact] >= min);
  const belowThreshold = diff.newIssues.filter((i) => IMPACT_RANK[i.impact] < min);
  const staleFails = opts.failOnStale && diff.fixed.length > 0;
  return { failed: blocking.length > 0 || staleFails, blocking, belowThreshold, staleFails };
}
