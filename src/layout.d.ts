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
  reason: string | null;
}

