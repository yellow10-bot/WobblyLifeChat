// The purple van for the winter street: the user's own 3D model (see purpleVanData.ts) with the red button taken off its side, one big rear window
// and see-through glass all round. The shared builder in modelCar.ts gives it wheels that spin, seats behind the glass, a steering wheel on the
// right-hand side, and head and tail light positions that get the soft night-time glow.
import type { Car } from "./cars";
import { buildModelCar } from "./modelCar";
import { PURPLE_VAN } from "./purpleVanData";

// colour slots used by the data: body purple, black, grey trim, (red, no longer used), glass, headlight cream, tail-light red
const PAL = ["#6c34af", "#17181c", "#97acaf", "#da4856", "#a8d4ec", "#f7e6cf", "#e02a26"];

export function buildPurpleVan(): Car {
  return buildModelCar({
    data: PURPLE_VAN, pal: PAL, glass: 4, lamps: [5, 6],
    L: 14, W: 6.7, R: 0.82, tyre: 0.95, wheelX: [5.0, -3.3], wheelZ: [-2.56, 2.56], hub: "#b9c3c6",
    sill: 3.5, floor: 0.9, cabin: { x0: -6.3, x1: 3.3, w: 5.9 },
    seats: [{ x: 1.2, z: -1.65, wide: 1.5, heads: [0] }, { x: 1.2, z: 1.65, wide: 1.5, heads: [0] }, { x: -1.9, z: 0, wide: 4.6, heads: [-1.5, 1.5] }, { x: -4.9, z: 0, wide: 4.6, heads: [-1.5, 1.5] }],
    wheel: { x: 2.5, y: 3.0, z: 1.65 }, dash: { x: 3.15, y: 2.95, w: 0.7, h: 0.9, d: 5.9 },
    heads: [[6.85, 2.55, -2.5], [6.85, 2.55, 2.5]], tails: [[-6.85, 1.8, -3.1], [-6.85, 1.8, 3.1]],
  });
}
