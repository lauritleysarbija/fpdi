#!/usr/bin/env node
import { checkContentDocs } from '../src/content.mjs';
import { checkLayout, formatReport, verifyBaselineContent } from '../src/layout.mjs';

const report = checkLayout();
const baseline = verifyBaselineContent();
const content = checkContentDocs();
console.log(formatReport(report, baseline));

if (!report.ok || !baseline.ok) {
  process.exitCode = 1;
}
