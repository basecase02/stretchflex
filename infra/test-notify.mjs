// Runs the new email system's tests: bundles api/notify/notify.test.ts and runs it with node:test.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = join(mkdtempSync(join(tmpdir(), "notify-test-")), "notify.test.mjs");
await build({ entryPoints: ["api/notify/notify.test.ts"], bundle: true, platform: "node", format: "esm", target: "node22", outfile: out, external: ["@aws-sdk/*"], logLevel: "warning" });
const r = spawnSync(process.execPath, ["--test", "--test-reporter=spec", out], { stdio: "inherit" });
process.exit(r.status ?? 1);
