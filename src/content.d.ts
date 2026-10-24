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
