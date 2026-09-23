#!/usr/bin/env node
import { checkLayout, formatReport, verifyBaselineContent } from '../src/layout.mjs';

const report = checkLayout();
const baseline = verifyBaselineContent();
console.log(formatReport(report, baseline));

if (!report.ok || !baseline.ok) {
  process.exitCode = 1;
}
