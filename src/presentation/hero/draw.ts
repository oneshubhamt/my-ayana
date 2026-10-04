/**
 * The hero's picture, composed back to front (HERO.md §4): the sky with its stars and clouds, the
 * bow, the land, life and the season's weather, then the sun and moon in front of everything.
 * Every colour passes through the refined look's grade.
 */
import type { JourneyModel } from "../../application";
import { drawBodies, drawSun } from "./bodies";
import { drawBow } from "./bow";
import { contrast, graded, hex, makeGrade, WHITE, type Rgb } from "./colour";
import { drawLand } from "./land";
import { drawLife } from "./life";
import { buildScene, type Scene, type SceneOptions } from "./scene";
import { drawSky } from "./sky-layer";

export interface HeroPicture {
    readonly scene: Scene;
    readonly svg: string;
    /** The words' colour and, where contrast would fall short, a soft shade behind them. */
    readonly ink: string;
    readonly shade?: string;
    /** What can be tapped, where: the sun, the moon, and the bow's markers (HERO.md §12). */
    readonly hits: readonly Hit[];
}

export interface Hit {
    readonly kind: "sun" | "moon" | "marker" | "star";
    readonly x: number;
    readonly y: number;
    /** A finger-sized radius, whatever the size drawn. */
    readonly r: number;
    /** For a marker: the first day it opens, and whether a day, week or month. */
    readonly date?: string;
    readonly unit?: 1 | 7 | 30;
    /** For a memory star: which one. */
    readonly star?: number;
}

const LIGHT_WORDS = "#fbf8f2", DARK_WORDS: Rgb = hex("#14202b");

export function drawHero(journey: JourneyModel, options: SceneOptions): HeroPicture {
    const scene = buildScene(journey, options);
    return graded(makeGrade(scene.memory, journey.sky.sun.altitude), () => {
        const sky = drawSky(scene);
        const bow = drawBow(scene);
        const land = drawLand(scene);
        const veil = scene.dark ? `<rect width="${scene.W}" height="${scene.H}" fill="#000" fill-opacity=".09"/>` : "";
        const box = `viewBox="0 0 ${scene.W} ${scene.H}" width="${scene.W}" height="${scene.H}" aria-hidden="true" focusable="false"`;
        // back to front: the sky; the clouds, each its own moving layer; the bow, land, life and moon; the sun
        const svg = `<svg class="hero__picture" ${box}>${sky.svg}</svg><div class="hero__clouds" style="height:${scene.yH}px">${sky.clouds}</div><svg class="hero__picture hero__front" ${box}>${bow.svg}${land.svg}${veil}${drawLife(scene)}${drawBodies(scene)}</svg><div class="hero__flyers"></div>${drawSun(scene)}`;
        // light or dark words, whichever reads better on the ground behind them; a soft shade only if neither reaches AA
        const ground = land.nearColour;
        const light = contrast(WHITE, ground) >= contrast(DARK_WORDS, ground);
        const best = Math.max(contrast(WHITE, ground), contrast(DARK_WORDS, ground));
        const hits: Hit[] = [];
        if (scene.sunVisible) hits.push({ kind: "sun", x: scene.sunPos.x, y: Math.min(scene.sunPos.y, scene.yH - 8), r: 24 });
        if (scene.moonVisible && scene.moonPos) hits.push({ kind: "moon", x: scene.moonPos.x, y: Math.min(scene.moonPos.y, scene.yH - 8), r: 24 });
        const spacing = bow.markers.length > 1 ? Math.abs((bow.markers[1]?.x ?? 0) - (bow.markers[0]?.x ?? 0)) : 40;
        for (const m of bow.markers) hits.push({ kind: "marker", x: m.x, y: m.y, r: Math.max(11, Math.min(16, spacing * 0.5)), date: m.date, unit: m.unit });
        for (const p of bow.stars) hits.push({ kind: "star", x: p.x, y: p.y, r: 15, star: p.index });
        return {
            scene, svg, hits,
            ink: light ? LIGHT_WORDS : "#14202b",
            ...(best < 4.5 ? { shade: light ? "0 1px 12px rgb(0 0 0 / .5)" : "0 1px 12px rgb(255 255 255 / .55)" } : {}),
        };
    });
}
