export interface OwnershipRule {
  path: string;
  owns: string;
  rule: string;
  allowedExtensions: string[];
}

export interface BaselineInfo {
  migratedFrom: string;
  contentFile: string;
  contentBytes: number;
  contentSha256: string;
  bodyBytes?: number;
  bodySha256?: string;
  frontMatterSchema?: string;
}

export interface OwnershipConfig {
  version: number;
  generatedAt?: string;
  baseline: BaselineInfo;
  requiredRootFiles: string[];
  directories: OwnershipRule[];
}

export interface BaselineVerification {
  ok: boolean;
  path: string;
  bytes?: number;
  checksum?: string;
  bodyBytes?: number | null;
  bodyChecksum?: string | null;
  reason: string | null;
}

export interface LayoutReport {
  ok: boolean;
  checked: string[];
  contentDocs: string[];
  issues: string[];
}

export function resolveWithinRoot(rootDir: string, relativePath: string): string;
export function loadOwnershipConfig(rootDir?: string): OwnershipConfig;
export function listContentDocs(rootDir?: string): string[];
export function verifyBaselineContent(rootDir?: string): BaselineVerification;
export function checkLayout(rootDir?: string): LayoutReport;
export function formatReport(report: LayoutReport, baseline?: BaselineVerification | null): string;
