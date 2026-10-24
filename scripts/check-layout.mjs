#!/usr/bin/env node
import { checkContentDocs } from '../src/content.mjs';
import { checkLayout, formatReport, verifyBaselineContent } from '../src/layout.mjs';

const report = checkLayout();
const baseline = verifyBaselineContent();
const content = checkContentDocs();
console.log(formatReport(report, baseline));
console.log(`Content metadata entries: ${content.entries.length}`);
for (const issue of content.issues) {
  console.log(`FAIL: ${issue}`);
}

if (!report.ok || !baseline.ok || !content.ok) {
  process.exitCode = 1;
}
