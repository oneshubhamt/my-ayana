import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

const exportedBoundaryFiles = [
  "src/application/foundation.ts",
  "src/application/snapshots.ts",
  "src/application/router.ts",
  "src/presentation/navigation.ts",
  "src/presentation/primitives.ts",
  "src/presentation/format.ts",
  "src/presentation/emphasis.ts",
];

for (const file of exportedBoundaryFiles) {
  const source = read(file);
  check(
    !/^export\s+(?:const|let|var)\s+\w+\s*:\s*any\b/m.test(source),
    `${file} exports no any-typed values.`,
  );
  check(
    !/^export\s+function\s+\w+\s*\([^\n)]*\bany\b/m.test(source),
    `${file} exports no any-typed function parameters.`,
  );
}

const foundation = read("src/application/foundation.ts");
for (const contract of [
  "RecordsApi",
  "TextApi",
  "ReusableApi",
  "CompletionApi",
  "DatesApi",
  "TemporalApi",
  "ItemCategoriesApi",
]) {
  check(foundation.includes(`export interface ${contract}`), `Application foundation exports ${contract}.`);
}
for (const value of ["Records", "Text", "Reusable", "Completion", "Dates", "Temporal"]) {
  check(
    foundation.includes(`export const ${value} = {} as `),
    `${value} is exported through an explicit contract.`,
  );
}

const snapshots = read("src/application/snapshots.ts");
check(snapshots.includes("export interface TripSelectorsApi"), "Trip selectors have an explicit exported API.");
check(
  snapshots.includes("export const TripSelectors = {} as TripSelectorsApi"),
  "TripSelectors no longer exports any.",
);
check(
  /async workspace\([^\n]+\): Promise<TripWorkspaceReadModel>/.test(snapshots),
  "TripReadModelService.workspace has an explicit result contract.",
);
check(
  /async lifecycle\([^\n]+\): Promise<TripLifecycleReadModel>/.test(snapshots),
  "TripReadModelService.lifecycle has an explicit result contract.",
);
check(
  /plan\(snapshot: TripSnapshot, trip: Trip, now: Date\): PlanReadModel/.test(snapshots),
  "TripReadModelService.plan has explicit input and result contracts.",
);

const router = read("src/application/router.ts");
check(!router.includes("export const RouteVocabulary"), "Duplicate RouteVocabulary compatibility export is removed.");
for (const signature of [
  "routeFor(name: TopLevelRouteName): TopLevelRoute",
  "tripWorkspaceHash(id: TripId | string, lifecycle: TripLifecycle): string",
  "tripMoneyHash(id: TripId | string): string",
  "moreHash(section: MoreSection): string",
]) {
  check(router.includes(signature), `Router boundary is explicit: ${signature}.`);
}

const screens = {
  "src/presentation/today.ts": "async mount(container: PresentationContainer): Promise<void>",
  "src/presentation/inbox.ts": "async mount(container: PresentationContainer): Promise<void>",
  "src/presentation/trips.ts": "async mount(container: PresentationContainer): Promise<void>",
  "src/presentation/more.ts": "async mount(container: HTMLElement, route: Extract<Application.ResolvedRoute, { kind: \"more\" }>): Promise<void>",
};
for (const [file, signature] of Object.entries(screens)) {
  check(read(file).includes(signature), `${file} has a typed screen-mount boundary.`);
}

const presentationFiles = fs
  .readdirSync(path.join(root, "src/presentation"), { recursive: true })
  .filter((entry) => String(entry).endsWith(".ts"))
  .map((entry) => path.join("src/presentation", String(entry)));

const publicAnyMethods = [];
const publicMethodsWithoutReturnContracts = [];
for (const file of presentationFiles) {
  const source = read(file);
  const exportedClasses = [...source.matchAll(/^export class\s+(\w+)/gm)];
  for (let index = 0; index < exportedClasses.length; index += 1) {
    const current = exportedClasses[index];
    const className = current[1];
    const start = current.index;
    const end = index + 1 < exportedClasses.length ? exportedClasses[index + 1].index : source.length;
    const block = source.slice(start, end);
    for (const method of block.matchAll(/^\s{4}(?!private\b|protected\b)(?:async\s+)?([A-Za-z0-9_]+)\(([^)]*)\)([^\n{]*)\{/gm)) {
      const [, name, parameters, tail] = method;
      if (/\bany\b/.test(`${parameters}${tail}`)) {
        publicAnyMethods.push(`${file}: ${className}.${name}`);
      }
      if (name !== "constructor" && !/:\s*[^=]/.test(tail)) {
        publicMethodsWithoutReturnContracts.push(`${file}: ${className}.${name}`);
      }
    }
  }
}

check(
  publicAnyMethods.length === 0,
  `Exported Presentation class APIs expose no any-typed method boundaries: ${publicAnyMethods.join(", ")}`,
);
check(
  publicMethodsWithoutReturnContracts.length === 0,
  `Exported Presentation class APIs have explicit method result contracts: ${publicMethodsWithoutReturnContracts.join(", ")}`,
);

const allSource = fs
  .readdirSync(path.join(root, "src"), { recursive: true })
  .filter((entry) => String(entry).endsWith(".ts"))
  .map((entry) => read(path.join("src", String(entry))))
  .join("\n");

check(!/\[key:\s*string\]\s*:\s*any/.test(allSource), "No class-wide any index-signature escape hatch remains.");
check(!/TravelCompanion\b/.test(allSource), "Recovered TravelCompanion namespace/global remains absent.");
check(!/@ts-(?:nocheck|ignore)/.test(allSource), "Canonical TypeScript source has no suppression directives.");

console.log(`PASS: ${checks} TypeScript programme closure checks`);
