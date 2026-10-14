import { isLive, type ChangeEvent } from "./persistence";

/** Query dependencies; notices contain identities/ranges, never record contents. */
export const dependency = {
    record: (id: string) => `record:${id}`,
    owner: (id: string) => `owner:${id}`,
    kind: (kind: string) => `kind:${kind}`,
    from: (id: string) => `from:${id}`,
    to: (id: string) => `to:${id}`,
    setting: (key: string) => `setting:${key}`,
};
export function changeDependencies(event: ChangeEvent): readonly string[] {
    const keys = new Set<string>();
    for (const { before, after } of event.records) {
        keys.add(dependency.record(after.id));
        for (const state of [before, after]) if (state && isLive(state)) {
            keys.add(dependency.kind(state.kind));
            if (state.owner) keys.add(dependency.owner(state.owner));
        }
    }
    for (const { before, after } of event.links) for (const link of [before, after]) if (link) {
        keys.add(dependency.from(link.from)); keys.add(dependency.to(link.to));
    }
    for (const { after } of event.settings) keys.add(dependency.setting(after.key));
    return Object.freeze([...keys].sort());
}
