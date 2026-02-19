import * as maxLines from "./checks/max-lines";
import * as noCasts from "./checks/no-casts";
import * as noSwitch from "./checks/no-switch";
import * as noThrow from "./checks/no-throw";
import * as noTryCatch from "./checks/no-try-catch";
import type { Violation } from "./checks/utils";

interface Check {
  name: string;
  description: string;
  run: () => Violation[];
}

const checks: Check[] = [noCasts, noSwitch, noThrow, noTryCatch, maxLines];

const runAllChecks = (): Map<string, Violation[]> => {
  const results = new Map<string, Violation[]>();
  for (const check of checks) {
    results.set(check.name, check.run());
  }
  return results;
};

const results = runAllChecks();
const allViolations = [...results.values()].flat();

if (allViolations.length === 0) {
  console.log("All code style checks passed:");
  for (const check of checks) {
    console.log(`  ✓ ${check.name}: ${check.description}`);
  }
  process.exit(0);
}

console.error("Code style violations found:\n");

for (const [checkName, violations] of results) {
  if (violations.length > 0) {
    const check = checks.find((c) => c.name === checkName);
    console.error(`❌ ${checkName} (${violations.length} violations)`);
    console.error(`   ${check?.description ?? ""}\n`);
    for (const v of violations) {
      console.error(`   ${v.filePath}:${v.line}:${v.column}`);
      console.error(`   ${v.reason}: ${v.snippet}\n`);
    }
  }
}

process.exit(1);
