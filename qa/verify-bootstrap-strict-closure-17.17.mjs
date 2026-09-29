import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = new URL("../", import.meta.url);
const rootPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (relativePath) => fs.readFileSync(path.join(rootPath, relativePath), "utf8");

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

const walkTs = (directory) => {
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkTs(absolute);
    return entry.isFile() && entry.name.endsWith(".ts") ? [absolute] : [];
  });
};

const packageJson = JSON.parse(read("package.json"));
const tsconfig = JSON.parse(read("tsconfig.json"));
const main = read("src/main.ts");
const bootstrap = read("src/bootstrap.ts");
const applicationServices = read("src/application/services.ts");
const dataIndex = read("src/data/index.ts");
const applicationIndex = read("src/application/index.ts");
const presentationIndex = read("src/presentation/index.ts");
const buildScript = read("scripts/build.mjs");
const browserBundle = read("app.js");
const sourceFiles = walkTs(path.join(rootPath, "src"));

check(!fs.existsSync(path.join(rootPath, "src/legacy/app.ts")), "Legacy Bootstrap runtime is removed.");
check(!fs.existsSync(path.join(rootPath, "src/application/namespace.ts")), "Application compatibility namespace is removed.");
check(!fs.existsSync(path.join(rootPath, "src/presentation/namespace.ts")), "Presentation compatibility namespace is removed.");

for (const absolute of sourceFiles) {
  const relative = path.relative(rootPath, absolute);
  const source = fs.readFileSync(absolute, "utf8");
  check(!source.includes("@ts-nocheck"), `${relative} contains no @ts-nocheck.`);
  check(!source.includes("@ts-ignore"), `${relative} contains no broad @ts-ignore.`);
  check(!source.includes("TravelCompanion"), `${relative} contains no historical TravelCompanion namespace.`);
  check(!source.includes("(function ("), `${relative} contains no recovered namespace/IIFE wrapper.`);
}

check(main === 'import { installAyana } from "./bootstrap";\n\ninstallAyana();\n', "main.ts is a lean typed entry point.");
check(bootstrap.includes("export function composeAyana(): AppShell"), "Bootstrap exposes a typed composition root.");
check(bootstrap.includes("export function installAyana(): void"), "Bootstrap exposes typed startup installation.");
check(bootstrap.includes("new AppDatabase()"), "Composition root owns database construction.");
check(bootstrap.includes("new TripSnapshotLoader({"), "Composition root owns read-model wiring.");
check(bootstrap.includes("return new AppShell({"), "Composition root terminates at AppShell.");
check(bootstrap.includes("kernel.start();"), "Composition root starts the presentation kernel.");
check(!bootstrap.includes("legacy"), "Bootstrap contains no legacy adapter dependency.");
check(!bootstrap.includes("globalThis"), "Bootstrap creates no compatibility global.");

check(!dataIndex.includes("legacyDataNamespace"), "Data barrel contains no compatibility adapter.");
check(!applicationIndex.includes("namespace"), "Application barrel contains no compatibility namespace export.");
check(!presentationIndex.includes("namespace"), "Presentation barrel contains no compatibility namespace export.");


const exportedApplicationServices = [
  "PreparationService",
  "TaskService",
  "GoalsHabitsService",
  "PackingService",
  "ItineraryService",
  "TravelService",
  "GlobalTodayService",
  "ReturnService",
  "RememberService",
  "TripService",
  "InboxDestinationHandlers",
  "InboxService",
  "MoneyService",
  "ItemLibraryService",
  "PeopleService",
  "DocumentService",
  "SettingsService",
  "BackupService",
];

const classBlock = (source, className) => {
  const start = source.indexOf(`export class ${className}`);
  check(start >= 0, `${className} is exported.`);
  const next = source.indexOf("\nexport class ", start + 1);
  return source.slice(start, next >= 0 ? next : source.length);
};

check(!applicationServices.includes("[key: string]: any;"), "Exported Application services contain no permissive class index signatures.");
for (const className of exportedApplicationServices) {
  const block = classBlock(applicationServices, className);
  const constructor = block.match(/constructor\(([\s\S]*?)\)\s*\{/);
  if (constructor) {
    check(!/\bany\b/.test(constructor[1]), `${className} constructor dependencies are explicitly typed.`);
  }

  const publicMethods = block.matchAll(/^\s{4}(?!private\b)(?:async\s+)?([A-Za-z0-9_]+)\(([^)]*)\)([^\n{]*)\{/gm);
  for (const method of publicMethods) {
    if (method[1] === "constructor") continue;
    const signature = `${method[2]}${method[3]}`;
    check(!/\bany\b/.test(signature), `${className}.${method[1]} has no public any boundary.`);
    check(method[3].includes(":"), `${className}.${method[1]} has an explicit result contract.`);
  }
}

check(tsconfig.compilerOptions.strict === true, "Strict TypeScript remains enabled.");
check(tsconfig.compilerOptions.noUncheckedIndexedAccess === true, "noUncheckedIndexedAccess remains enabled.");
check(tsconfig.compilerOptions.exactOptionalPropertyTypes === true, "exactOptionalPropertyTypes remains enabled.");
check(tsconfig.compilerOptions.noImplicitOverride === true, "noImplicitOverride remains enabled.");
check(tsconfig.compilerOptions.noImplicitReturns === true, "noImplicitReturns remains enabled.");
check(tsconfig.compilerOptions.noEmit === true, "TypeScript remains typecheck-only.");

check(buildScript.includes('entryPoints: ["src/main.ts"]'), "Browser build starts from typed main.ts.");
check(buildScript.includes('entryPoints: ["src/qa-exports.ts"]'), "Build emits a QA-only module runtime.");
check(buildScript.includes('outfile: ".build/qa-runtime.mjs"'), "QA runtime stays outside browser distribution.");
check(!browserBundle.includes("TravelCompanion"), "Browser bundle exposes no historical namespace global.");
check(browserBundle.includes("composeAyana"), "Browser bundle contains the typed composition root.");
check(browserBundle.includes("installAyana"), "Browser bundle contains typed startup installation.");

const phaseMinor = Number(packageJson.version.split(".")[1]);
check(packageJson.version.startsWith("17.") && phaseMinor >= 17, "Package version is Phase 17.17 or later.");
check(packageJson.scripts.qa.includes("verify-bootstrap-strict-closure-17.17.mjs"), "Phase 17.17 QA is canonical.");

console.log(`PASS: ${checks} Phase 17.17 Bootstrap + strict closure checks across ${sourceFiles.length} TypeScript modules`);
