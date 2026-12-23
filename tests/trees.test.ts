import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { unpackScene } from "../src/lib/osm";
import { TREE_MAX, TREE_RADIUS_M, fitRoads, nearestTrees, treeGrid, treeLook } from "../src/lib/view3d/geometry";
import { nearestKm } from "../src/lib/course";
import type { InstancedMesh } from "three";
import type { Frame } from "../src/lib/view3d/layer";
import { besideBand, createTrees } from "../src/lib/view3d/trees";
import { makeLocal, makeTrack } from "../src/lib/view3d/world";

/** All trees within r of (x, y), nearest first, by looking at every one. */
function bruteForce(trees: number[], x: number, y: number, r: number): number[] {
  const near: [number, number, number][] = [];
  for (let i = 0; i < trees.length; i += 2) {
    const d = Math.hypot(trees[i] - x, trees[i + 1] - y);
    if (d <= r) near.push([d, trees[i], trees[i + 1]]);
  }
  return near.sort((a, b) => a[0] - b[0]).flatMap(([, tx, ty]) => [tx, ty]);
}

describe("nearestTrees", () => {
  // 400 trees on a 0.5 m grid between -500 and 500 m, from a fixed pseudo random sequence.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 1000 - 500;
  const trees = Array.from({ length: 800 }, () => Math.round(rand() * 2) / 2);
  const grid = treeGrid(trees);

  it("finds the same trees as looking at every one, nearest first", () => {
    for (const [x, y, r] of [[0, 0, 150], [-480, 320, 90], [123.5, -77, 400], [600, 600, 50]]) {
      expect(nearestTrees(grid, x, y, r, 10_000)).toEqual(bruteForce(trees, x, y, r));
    }
  });

  it("keeps only the nearest when there are more than max", () => {
    const all = bruteForce(trees, 0, 0, 300);
    expect(all.length / 2).toBeGreaterThan(20);
    expect(nearestTrees(grid, 0, 0, 300, 20)).toEqual(all.slice(0, 40));
  });

  it("returns nothing far away from all trees", () => {
    expect(nearestTrees(grid, 5000, 5000, 400, 100)).toEqual([]);
  });
});

describe("treeLook", () => {
  it("gives every tree its own size, turn and shade, the same on every call", () => {
    const a = treeLook(12.5, -40);
    expect(treeLook(12.5, -40)).toEqual(a);
    expect(treeLook(13, -40)).not.toEqual(a);
    for (let i = 0; i < 500; i++) {
      const l = treeLook(i * 3.5, -i * 7);
      expect(l.scale).toBeGreaterThanOrEqual(0.8);
      expect(l.scale).toBeLessThan(1.3);
      expect(l.turn).toBeGreaterThanOrEqual(0);
      expect(l.turn).toBeLessThan(2 * Math.PI);
      expect(l.shade).toBeGreaterThanOrEqual(0.85);
      expect(l.shade).toBeLessThan(1.05);
    }
  });
});

describe("trees along the Barcelona course (step 6 budget)", () => {
  const race = JSON.parse(readFileSync("src/content/races/barcelona-2027.json", "utf8"));
  const scene = unpackScene(
    JSON.parse(readFileSync("public/data/barcelona-2027/scene.json", "utf8")),
    JSON.parse(readFileSync("public/data/barcelona-2027/trees.json", "utf8")),
  );
  const track = makeTrack(race.course, makeLocal(scene.origin));
  const grid = treeGrid(scene.trees);
  const last = race.course.km[race.course.km.length - 1];

  it("never draws more than TREE_MAX trees and still shows trees on most of the course", () => {
    const counts: number[] = [];
    for (let km = 0; km <= last; km += 0.1) {
      const p = track.at(km);
      counts.push(nearestTrees(grid, p.x, p.y, TREE_RADIUS_M, TREE_MAX).length / 2);
    }
    expect(Math.max(...counts)).toBeLessThanOrEqual(TREE_MAX);
    // Measured: about 2,100 trees within 400 m at the densest point, so the cap is reached somewhere.
    expect(Math.max(...counts)).toBe(TREE_MAX);
    expect(counts.filter((n) => n > 100).length).toBeGreaterThan(0.9 * counts.length);
  });
});

describe("trees go by the depth of the view (package 084)", () => {
  const trees = Array.from({ length: 1000 }, (_, i) => [(i % 40) * 5, Math.floor(i / 40) * 5]).flat();
  const layer = createTrees(trees);
  const mesh = layer.object as InstancedMesh;
  const drawn = (dist: number, depth?: number) => {
    layer.frame!({ pose: { x: 0, y: 0, dist, tilt: 0.3, heading: 0, depth } } as Frame);
    return mesh.visible ? mesh.count : 0;
  };

  it("they stay when the camera moves far back at a landmark, and are gone in the overview", () => {
    expect(drawn(230, 230)).toBe(1000);
    for (const dist of [310, 399, 401, 650]) expect(drawn(dist, 120), String(dist)).toBe(300);
    expect(drawn(9000)).toBe(0);
    expect(drawn(650, 500)).toBe(0);
  });

  it("the farthest leave one after the other on the way back, not all at once", () => {
    let last = drawn(230, 230);
    for (let d = 231; d <= 320; d++) {
      const n = drawn(d, 230);
      expect(n, String(d)).toBeLessThanOrEqual(last);
      expect(last - n, String(d)).toBeLessThan(20);
      last = n;
    }
    expect(last).toBe(300);
  });
});

describe("trees beside the band", () => {
  for (const slug of ["barcelona-2027", "hamburg-2026"]) {
    const { course } = JSON.parse(readFileSync(`src/content/races/${slug}.json`, "utf8"));
    const scene = unpackScene(JSON.parse(readFileSync(`public/data/${slug}/scene.json`, "utf8")), JSON.parse(readFileSync(`public/data/${slug}/trees.json`, "utf8")));
    const track = makeTrack(course, makeLocal(scene.origin));
    const stand = (clear = besideBand(track, course)) => fitRoads(scene.trees, [], track.xy.flat(), 10, { clear }).trees;

    it(`${slug}: none on the rails at the sea, which end 9 m from the middle of the course`, () => {
      const onRails = (trees: number[]) => {
        const out: number[][] = [];
        for (let i = 0; i < trees.length; i += 2) {
          const n = nearestKm(course, track.xy, trees[i], trees[i + 1])!;
          if (n.d < 9 && (course.seaKm ?? []).some(([a, b]: number[]) => n.km >= a && n.km <= b)) out.push([n.km, n.d]);
        }
        return out;
      };
      expect(onRails(stand())).toEqual([]);
      if (course.seaKm) expect(onRails(stand([])).length).toBeGreaterThan(20);
    });

    it(`${slug}: none in the table of a water station`, () => {
      const inTables = (trees: number[]) =>
        course.waterKm.filter((k: number) => {
          const at = track.at(k);
          // Table of 13.2 x 3.3 m, 0.5 m beside the band or the rails, on the left.
          const inner = ((course.seaKm ?? []).some(([a, b]: number[]) => k >= a && k <= b) ? 9 : 5) + 0.5;
          for (let i = 0; i < trees.length; i += 2) {
            const [dx, dy] = [trees[i] - at.x, trees[i + 1] - at.y];
            const [along, left] = [dx * at.dx + dy * at.dy, dy * at.dx - dx * at.dy];
            if (Math.abs(along) < 6.6 && left > inner && left < inner + 3.3) return true;
          }
          return false;
        });
      expect(inTables(stand())).toEqual([]);
      expect(inTables(stand([])).length).toBeGreaterThan(0);
    });

    it(`${slug}: only a few trees are left out for it`, () => {
      expect(stand([]).length / 2 - stand().length / 2).toBeLessThan(60);
    });
  }
});
