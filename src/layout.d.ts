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

