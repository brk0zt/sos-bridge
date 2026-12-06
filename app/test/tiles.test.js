import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MERCATOR_LAT,
  TILE_SIZE,
  buildTileGrid,
  clamp,
  project,
} from '../src/lib/tiles.js';

test('clamp keeps values inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('project maps the equator and prime meridian to the world centre', () => {
  assert.deepEqual(project(0, 0, 0), { x: TILE_SIZE / 2, y: TILE_SIZE / 2 });
  assert.deepEqual(project(0, 0, 1), { x: TILE_SIZE, y: TILE_SIZE });
});

test('project puts northern latitudes above the centre', () => {
  const north = project(45, 0, 4);
  const equator = project(0, 0, 4);
  assert.ok(north.y < equator.y);
});

test('project clamps latitudes beyond the Mercator limit', () => {
  const beyond = project(89, 0, 2);
  const limit = project(MAX_MERCATOR_LAT, 0, 2);
  assert.equal(beyond.y, limit.y);
});

test('buildTileGrid covers the viewport centre', () => {
  const width = 320;
  const height = 150;
  const grid = buildTileGrid(37.5753, 37.3229, 15, width, height);
  assert.ok(grid.tiles.length > 0);

  const coversX = grid.tiles.some(
    (tile) => tile.left <= width / 2 && tile.left + TILE_SIZE >= width / 2,
  );
  const coversY = grid.tiles.some(
    (tile) => tile.top <= height / 2 && tile.top + TILE_SIZE >= height / 2,
  );
  assert.ok(coversX, 'a tile should cover the horizontal centre');
  assert.ok(coversY, 'a tile should cover the vertical centre');
});

test('buildTileGrid builds OpenStreetMap URLs with the active zoom', () => {
  const grid = buildTileGrid(41.0082, 28.9784, 16, 200, 120);
  for (const tile of grid.tiles) {
    assert.equal(tile.zoom, 16);
    assert.equal(tile.url, `https://tile.openstreetmap.org/16/${tile.x}/${tile.y}.png`);
  }
});

test('buildTileGrid wraps tiles across the antimeridian', () => {
  const grid = buildTileGrid(0, 179.99, 2, 400, 100);
  const xs = grid.tiles.map((tile) => tile.x);
  assert.ok(xs.includes(0), 'the wrapped column should reappear at x=0');
  assert.ok(xs.every((x) => x >= 0 && x < 4));
  // Offsets stay relative to the centre instead of jumping by a whole world.
  assert.ok(grid.tiles.every((tile) => Math.abs(tile.left) < 1000));
});

test('buildTileGrid drops rows beyond the poles', () => {
  const grid = buildTileGrid(89.9, 0, 3, 400, 400);
  assert.ok(grid.tiles.length > 0);
  assert.ok(grid.tiles.every((tile) => tile.y >= 0 && tile.y < 8));
});

test('buildTileGrid returns an empty grid for invalid or unmeasured input', () => {
  assert.deepEqual(buildTileGrid(Number.NaN, 0, 15, 300, 150).tiles, []);
  assert.deepEqual(buildTileGrid(10, 10, 15, 0, 150).tiles, []);
  assert.deepEqual(buildTileGrid(10, 10, 15, 300, 0).tiles, []);
});
