export type Impact = "minor" | "moderate" | "serious" | "critical";

/** Subset of the axe-core result shape this tool reads. */
export interface AxeNode {
  target: (string | string[])[];
  html?: string;
}

export interface AxeViolation {
  id: string;
  impact?: Impact | null;
  help: string;
  helpUrl?: string;
  nodes: AxeNode[];
}

export interface RouteScan {
  route: string;
  violations: AxeViolation[];
}

export interface Issue {
  route: string;
  rule: string;
  selector: string;
  impact: Impact | "unknown";
  help: string;
  helpUrl: string;
  html: string;
}

export interface BaselineEntry {
  route: string;
  rule: string;
  selector: string;
  note?: string;
}

export interface Baseline {
  version: 1;
  issues: BaselineEntry[];
}

export interface DiffResult {
  /** Issues present now and not in the baseline. */
  newIssues: Issue[];
  /** Issues present now and listed in the baseline. */
  known: Issue[];
  /** Baseline entries (for scanned routes) no longer reported. */
  fixed: BaselineEntry[];
}
