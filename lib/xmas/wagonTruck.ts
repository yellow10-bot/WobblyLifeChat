// The red pickup with the wooden bed for the winter street: the user's own 3D model (see wagonTruckData.ts) rather than a hand-built one.
// The shared builder in modelCar.ts turns the data into the same Car shape as the other cars: wheels that spin, see-through glass with seats behind it,
// a steering wheel on the right-hand side, and head and tail light positions that get the soft night-time glow.
import type { Car } from "./cars";
import { buildModelCar } from "./modelCar";
import { WAGON_TRUCK } from "./wagonTruckData";

// colour slots used by the data: red paint, wooden bed, grey, black, dark red, glass, light grey, mid grey, brown-grey, (spare), headlight cream, dark grey (the tail lights are added as boxes below)
const PAL = ["#7a0f0c", "#654026", "#4a4c4b", "#141516", "#5a2420", "#a8d4ec", "#a9aaab", "#777979", "#534847", "#8a8eaa", "#f7e6cf", "#7c6f6e"];

export function buildWagonTruck(): Car {
  return buildModelCar({
    data: WAGON_TRUCK, pal: PAL, glass: 5, lamps: [10],
    L: 14, W: 7.0, R: 0.805, tyre: 0.9, wheelX: [5.18, -3.45], wheelZ: [-2.83, 2.83], hub: "#a9aaab",
    sill: 3.56, floor: 0.95, cabin: { x0: -0.5, x1: 3.5, w: 6.0 },
    seats: [{ x: 1.5, z: -1.6, wide: 1.5, heads: [0] }, { x: 1.5, z: 1.6, wide: 1.5, heads: [0] }],
    wheel: { x: 2.75, y: 3.05, z: 1.6 }, dash: { x: 3.4, y: 3.0, w: 0.6, h: 1.0, d: 6.0 },
    heads: [[6.95, 2.88, -2.85], [6.95, 2.88, 2.85]], tails: [[-6.8, 2.54, -2.92], [-6.8, 2.54, 2.92]],
    plates: [-1, 1].map((sd) => ({ x: -3.45, y: 1.2, z: sd * 2.72, w: 1.9, h: 0.08, d: 1.0, color: "#654026" })),
    tubs: [-1, 1].map((sd) => ({ x: -3.45, y: 1.26, z: sd * 2.75, r: 1.05, len: 1.15, flat: 0.65, color: "#7a0f0c" })),   // the bed's wheel tubs, over the openings where the rear wheels used to poke through
    lampBoxes: [-1, 1].map((sd) => ({ x: -6.74, y: 2.55, z: sd * 2.92, w: 0.14, h: 0.5, d: 0.95, color: "#ff3b2e" })),
  });
}
