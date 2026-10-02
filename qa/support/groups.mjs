/**
 * Measuring automatic grouping on labelled things (qa/reference/groups.json): each thing with
 * the groups it may rightly be in, best first; things written together as lines; and someone's own
 * groups, which new things should follow (all written here: the development set); and the held-out
 * things and dumps of groups-heldout.json, written blind.
 */
import { readFileSync } from "node:fs";
import { Application } from "./app.mjs";

export function groupSets() {
  const load = (name) => { try { return JSON.parse(readFileSync(new URL(`../reference/${name}`, import.meta.url), "utf8")); } catch { return undefined; } };
  const { items, lines, dumps, yours } = load("groups.json");
  // The held-out things were written blind by someone who saw neither the examples nor these labels.
  const blind = load("groups-heldout.json") ?? { items: [], dumps: [] };
  return { dev: items, lines, dumps, yours, heldOut: blind.items, heldOutDumps: blind.dumps };
}

/** The keyword table the app filed things by before: a group if a keyword matches, else Miscellaneous. */
export const keywordGroups = { groupLine: (names) => names.map((name) => { const group = Application.guessItemCategory(name); return group ? { group, sure: true, by: "near" } : undefined; }) };

/**
 * Right: filed in a group it may be in (Miscellaneous is right only where the thing may be there);
 * wrong: filed confidently in a group it may not be in; unsure-wrong: filed with a "?" in the wrong
 * group; unsorted: left in Miscellaneous though it has a group.
 */
export function measureGroups(grouper, entries) {
  const result = { things: 0, right: 0, wrong: 0, unsureWrong: 0, unsorted: 0, misses: [] };
  for (const { names, groups } of entries) {
    const guesses = grouper.groupLine(names);
    names.forEach((name, index) => {
      const may = groups[index];
      const guess = guesses[index];
      const group = guess?.group ?? "Miscellaneous";
      result.things += 1;
      if (may.includes(group)) result.right += 1;
      else {
        if (!guess) result.unsorted += 1;
        else if (guess.sure) result.wrong += 1;
        else result.unsureWrong += 1;
        result.misses.push(`${name} → ${group}${guess && !guess.sure ? "?" : ""} (may be ${may.join(", ")})`);
      }
    });
  }
  return result;
}

/** Single things as one-thing lines; lines as written, split at commas, counts taken off. */
export const asSingles = (items) => items.map(({ item, groups }) => ({ names: [item], groups: [groups] }));
export const asLines = (lines) => lines.map(({ line, groups }) => ({ names: line.split(/\s*,\s*/).map((name) => name.replace(/^\d+\s+/, "").replace(/\?$/, "")), groups }));
