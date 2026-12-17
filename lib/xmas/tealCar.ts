// The teal sedan for the winter street: the user's own 3D model (see tealCarData.ts) rather than a hand-built one, with a teal back panel and red tail lights.
// The shared builder in modelCar.ts turns the data into the same Car shape as the other cars: wheels that spin, see-through glass with seats behind it,
// a steering wheel on the right-hand side, and head and tail light positions that get the soft night-time glow.
import type { Car } from "./cars";
import { buildModelCar } from "./modelCar";
import { TEAL_CAR } from "./tealCarData";

// colour slots used by the data: body teal, underbody, black, glass, two shades of teal, dark teal, light grey trim, (unused), tail-light red, bright red bulb, (unused), headlight cream
const PAL = ["#79dfd0", "#756c6b", "#17181c", "#a8d4ec", "#6daca7", "#5d7d7f", "#313f40", "#bdb4ba", "#836067", "#e02a26", "#ff4a3c", "#000000", "#f7e6cf"];

export function buildTealCar(): Car {
  return buildModelCar({
    data: TEAL_CAR, pal: PAL, glass: 3, lamps: [9, 10, 12],
    L: 14, W: 7.1, R: 0.66, tyre: 1.1, lift: 0.21, wheelX: [4.15, -3.4], wheelZ: [-2.81, 2.81], hub: "#bdb4ba",
    sill: 3.39, floor: 0.68, cabin: { x0: -3.4, x1: 3.2, w: 6.0 },
    seats: [{ x: 1.5, z: -1.6, wide: 1.5, heads: [0] }, { x: 1.5, z: 1.6, wide: 1.5, heads: [0] }, { x: -1.8, z: 0, wide: 4.2, heads: [-1.5, 1.5] }],
    wheel: { x: 2.75, y: 3.0, z: 1.6 }, dash: { x: 3.1, y: 3.0, w: 0.7, h: 0.9, d: 6.0 },
    heads: [[6.95, 1.7, -3.0], [6.95, 1.7, 3.0]], tails: [[-6.95, 2.17, -3.15], [-6.95, 2.17, 3.15]],
  });
}
