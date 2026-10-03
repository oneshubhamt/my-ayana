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
        const svg = `<svg class="hero__picture" ${box}>${sky.svg}</svg><div class="hero__clouds" style="height:${scene.yH}px">${sky.clouds}</div><svg class="hero__picture hero__front" ${box}>${bow.svg}${land.svg}${veil}${drawLife(scene)}${drawBodies(scene)}</svg>${drawSun(scene)}`;
        // light or dark words, whichever reads better on the ground behind them; a soft shade only if neither reaches AA
        const ground = land.nearColour;
        const light = contrast(WHITE, ground) >= contrast(DARK_WORDS, ground);
        const best = Math.max(contrast(WHITE, ground), contrast(DARK_WORDS, ground));
        return {
            scene, svg,
            ink: light ? LIGHT_WORDS : "#14202b",
            ...(best < 4.5 ? { shade: light ? "0 1px 12px rgb(0 0 0 / .5)" : "0 1px 12px rgb(255 255 255 / .55)" } : {}),
        };
    });
}
