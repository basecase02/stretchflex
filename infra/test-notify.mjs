// Runs a test file with node:test, bundled first: the new email system's (api/notify/notify.test.ts) by default,
// or the one named, e.g. node infra/test-notify.mjs api/gift/unfinished-report.test.ts
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const entry = process.argv[2] || "api/notify/notify.test.ts";
const out = join(mkdtempSync(join(tmpdir(), "notify-test-")), "test.mjs");
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", target: "node22", outfile: out, external: ["@aws-sdk/*"], logLevel: "warning" });
const r = spawnSync(process.execPath, ["--test", "--test-reporter=spec", out], { stdio: "inherit" });
process.exit(r.status ?? 1);
