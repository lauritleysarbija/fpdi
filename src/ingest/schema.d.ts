import type { ContentSchema, ContentDefaults, FrontMatterMetadata } from '../content.d.ts';

export const CONTENT_SCHEMA_PATH: string;
export const CONTENT_DEFAULTS_PATH: string;
export function loadContentSchema(rootDir?: string): ContentSchema;
export function loadContentDefaults(rootDir?: string): ContentDefaults;
export function validateFrontMatter(metadata: FrontMatterMetadata, schema: ContentSchema): string[];
