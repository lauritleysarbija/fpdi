export interface FrontMatterSplit {
  hasFrontMatter: boolean;
  frontMatter: string;
  body: Buffer;
  frontMatterBytes: number;
  bodyBytes: number;
}

export interface SchemaProperty {
  type?: 'string' | 'array' | 'object' | 'number' | 'integer' | 'boolean';
  description?: string;
  format?: string;
  pattern?: string;
  enum?: string[];
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  items?: SchemaProperty;
}

export interface ContentSchema {
  $schema?: string;
  $id?: string;
  title?: string;
  description?: string;
  type: 'object';
  additionalProperties?: boolean;
  required: string[];
  properties: Record<string, SchemaProperty>;
}

export interface ContentDefaults {
  version: number;
  generatedAt?: string;
  frontMatter: {
    delimiter: string;
    encoding: string;
    lineEnding: string;
  };
  fields: Record<string, string | string[]>;
  authoring: {
    dateFormat: string;
    timezone: string;
    requiredFields: string[];
    bodyMustRemainVerbatim: boolean;
  };
}

export type FrontMatterMetadata = Record<string, string | string[]>;

export interface ContentDocEntry {
  path: string;
  slug: string | null;
  status: string | null;
  bodyBytes: number;
}

export interface ContentCheckReport {
  ok: boolean;
  entries: ContentDocEntry[];
  issues: string[];
}

export const FRONT_MATTER_DELIMITER: string;
export const CONTENT_SCHEMA_PATH: string;
export const CONTENT_DEFAULTS_PATH: string;

export function splitFrontMatter(raw: Buffer | string): FrontMatterSplit;
export function parseFrontMatter(text: string): FrontMatterMetadata;
export function loadContentSchema(rootDir?: string): ContentSchema;
export function loadContentDefaults(rootDir?: string): ContentDefaults;
export function validateFrontMatter(metadata: FrontMatterMetadata, schema: ContentSchema): string[];
export function checkContentDocs(rootDir?: string, filenames?: string[]): ContentCheckReport;
export function hashBody(split: FrontMatterSplit): string;
