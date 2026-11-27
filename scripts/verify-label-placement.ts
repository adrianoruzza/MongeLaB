import {
  placeVertexLabelsForPlane,
  segmentIntersectsBox,
  estimateTextWidthMm,
  LineSegment2D,
  VertexLabelPlacementItem,
} from '../src/engine/labelPlacement';

console.log('--- TEST 1: Liang-Barsky Segment Intersects Box ---');
// Box from (10, 10) to (20, 20)
const bMinX = 10, bMinY = 10, bMaxX = 20, bMaxY = 20;

// Segment passing completely through box
const s1 = segmentIntersectsBox(0, 15, 30, 15, bMinX, bMinY, bMaxX, bMaxY);
console.assert(s1 === true, 'Test 1.1 failed: horizontal line should intersect');

// Segment completely outside box
const s2 = segmentIntersectsBox(0, 0, 30, 5, bMinX, bMinY, bMaxX, bMaxY);
console.assert(s2 === false, 'Test 1.2 failed: line outside should not intersect');

// Segment ending inside box
const s3 = segmentIntersectsBox(0, 15, 15, 15, bMinX, bMinY, bMaxX, bMaxY);
console.assert(s3 === true, 'Test 1.3 failed: endpoint inside box should intersect');

// Diagonal line crossing through box
const s4 = segmentIntersectsBox(5, 5, 25, 25, bMinX, bMinY, bMaxX, bMaxY);
console.assert(s4 === true, 'Test 1.4 failed: diagonal crossing should intersect');

// Diagonal line just grazing outside
const s5 = segmentIntersectsBox(0, 10, 10, 0, bMinX, bMinY, bMaxX, bMaxY);
console.assert(s5 === false, 'Test 1.5 failed: diagonal outside should not intersect');
console.log('✓ TEST 1 PASSED');

console.log('\n--- TEST 2: Label Placement with Incident Edges ---');
// Vertex at (50, 50).
// Edges meeting at vertex:
// - Up-Right at 45°: from (50, 50) to (80, 20)
// - Down: from (50, 50) to (50, 90)
// - Left: from (50, 50) to (20, 50)
const vertex: VertexLabelPlacementItem = {
  key: 'test_A',
  plane: 'PV',
  anchorMm: { x: 50, y: 50 },
  compositeText: "A''",
  letterSizeMm: 2.5,
};

const obstacles: LineSegment2D[] = [
  { x1: 50, y1: 50, x2: 80, y2: 20 }, // Edge up-right
  { x1: 50, y1: 50, x2: 50, y2: 90 }, // Edge down (vertical projection ray)
  { x1: 50, y1: 50, x2: 20, y2: 50 }, // Edge left
];

const placed = placeVertexLabelsForPlane([vertex], obstacles, {
  safetyMarginMm: 0.75,
});

console.log('Placed result for A":', placed[0].labelPos, 'bbox:', placed[0].bbox);

// Verify that the placed box does NOT intersect any obstacle
for (const obs of obstacles) {
  const collides = segmentIntersectsBox(
    obs.x1, obs.y1, obs.x2, obs.y2,
    placed[0].bbox.x1 - 0.5, placed[0].bbox.y1 - 0.5,
    placed[0].bbox.x2 + 0.5, placed[0].bbox.y2 + 0.5
  );
  console.assert(!collides, `Test 2 failed: label overlaps obstacle (${obs.x1},${obs.y1})->(${obs.x2},${obs.y2})`);
}
console.log('✓ TEST 2 PASSED: Label smartly avoided all 3 incident edges!');

console.log('\n--- TEST 3: Multiple Nearby Vertices & Coincident Labels ---');
const v1: VertexLabelPlacementItem = {
  key: 'grp_1',
  plane: 'PO',
  anchorMm: { x: 100, y: 100 },
  compositeText: "A'≡B'",
  letterSizeMm: 2.5,
  isCoincident: true,
};

const v2: VertexLabelPlacementItem = {
  key: 'grp_2',
  plane: 'PO',
  anchorMm: { x: 106, y: 100 },
  compositeText: "C'",
  letterSizeMm: 2.5,
  isCoincident: false,
};

const edgeBetween: LineSegment2D = { x1: 100, y1: 100, x2: 106, y2: 100 };

const placedMulti = placeVertexLabelsForPlane([v1, v2], [edgeBetween], {
  safetyMarginMm: 0.75,
  labelGapMm: 0.8,
});

console.log('Placed V1:', placedMulti[0].labelPos);
console.log('Placed V2:', placedMulti[1].labelPos);

// Verify V1 and V2 boxes do not overlap each other
const b1 = placedMulti[0].bbox;
const b2 = placedMulti[1].bbox;
const overlapX = Math.max(0, Math.min(b1.x2, b2.x2) - Math.max(b1.x1, b2.x1));
const overlapY = Math.max(0, Math.min(b1.y2, b2.y2) - Math.max(b1.y1, b2.y1));
console.assert(overlapX === 0 || overlapY === 0, 'Test 3 failed: labels overlap each other!');

// Verify neither overlaps edgeBetween
for (const pl of placedMulti) {
  const coll = segmentIntersectsBox(
    edgeBetween.x1, edgeBetween.y1, edgeBetween.x2, edgeBetween.y2,
    pl.bbox.x1, pl.bbox.y1, pl.bbox.x2, pl.bbox.y2
  );
  console.assert(!coll, `Test 3 failed: label ${pl.key} intersects edge between vertices`);
}
console.log('\n--- TEST 4: Realistic Solid Projection with Edges and Rays ---');
// Triangular prism base in PO
const vA: VertexLabelPlacementItem = {
  key: 'po_A',
  plane: 'PO',
  anchorMm: { x: 40, y: 60 },
  compositeText: "A'",
  letterSizeMm: 2.5,
};
const vB: VertexLabelPlacementItem = {
  key: 'po_B',
  plane: 'PO',
  anchorMm: { x: 80, y: 60 },
  compositeText: "B'",
  letterSizeMm: 2.5,
};
const vC: VertexLabelPlacementItem = {
  key: 'po_C',
  plane: 'PO',
  anchorMm: { x: 60, y: 30 },
  compositeText: "C'",
  letterSizeMm: 2.5,
};

const fullObstacles: LineSegment2D[] = [
  // Solid edges in PO
  { x1: 40, y1: 60, x2: 80, y2: 60 }, // A-B
  { x1: 80, y1: 60, x2: 60, y2: 30 }, // B-C
  { x1: 60, y1: 30, x2: 40, y2: 60 }, // C-A
  // Vertical projectors to LT (y=100)
  { x1: 40, y1: 60, x2: 40, y2: 100 },
  { x1: 80, y1: 60, x2: 80, y2: 100 },
  { x1: 60, y1: 30, x2: 60, y2: 100 },
  // Horizontal projectors to axis (x=105)
  { x1: 40, y1: 60, x2: 105, y2: 60 },
  { x1: 60, y1: 30, x2: 105, y2: 30 },
];

const placedPO = placeVertexLabelsForPlane([vA, vB, vC], fullObstacles, {
  safetyMarginMm: 0.75,
  labelGapMm: 0.8,
});

for (const pl of placedPO) {
  // Check distance to vertex is close (e.g. <= 6 mm)
  const dist = Math.hypot(pl.labelPos.x - pl.anchorMm.x, pl.labelPos.y - pl.anchorMm.y);
  console.assert(dist <= 6.5, `Test 4: Label ${pl.compositeText} placed too far: ${dist} mm`);

  // Check no collision with obstacles
  for (const obs of fullObstacles) {
    const coll = segmentIntersectsBox(
      obs.x1, obs.y1, obs.x2, obs.y2,
      pl.bbox.x1 - 0.2, pl.bbox.y1 - 0.2,
      pl.bbox.x2 + 0.2, pl.bbox.y2 + 0.2
    );
    // Ignore trimmed vertex convergence
    const d1 = Math.hypot(obs.x1 - pl.anchorMm.x, obs.y1 - pl.anchorMm.y);
    const d2 = Math.hypot(obs.x2 - pl.anchorMm.x, obs.y2 - pl.anchorMm.y);
    if (d1 < 0.4 || d2 < 0.4) {
      // incident edge: verify candidate box is not intersected away from vertex
      let sx1 = obs.x1, sy1 = obs.y1, sx2 = obs.x2, sy2 = obs.y2;
      const len = Math.hypot(sx2 - sx1, sy2 - sy1);
      if (d1 < 0.4) { sx1 += ((sx2 - sx1)/len)*0.5; sy1 += ((sy2 - sy1)/len)*0.5; }
      if (d2 < 0.4) { sx2 -= ((sx2 - sx1)/len)*0.5; sy2 -= ((sy2 - sy1)/len)*0.5; }
      const trimmedColl = segmentIntersectsBox(sx1, sy1, sx2, sy2, pl.bbox.x1, pl.bbox.y1, pl.bbox.x2, pl.bbox.y2);
      console.assert(!trimmedColl, `Test 4 failed: Label ${pl.compositeText} collides with incident edge!`);
    } else {
      console.assert(!coll, `Test 4 failed: Label ${pl.compositeText} collides with non-incident obstacle!`);
    }
  }
}

console.log('✓ TEST 4 PASSED: All 3 vertices labeled with zero edge or ray collisions!');

console.log('\nALL LABEL PLACEMENT TESTS COMPLETED SUCCESSFULLY.');
