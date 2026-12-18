// The blue three-wheeler for the winter street: the user's own 3D model (see blueTrikeData.ts) with one centred wheel at the front, glass in
// every window and the dashed blocks along its sills taken off. It is a real hollow shell with its own seats, dashboard and steering wheel,
// so the shared builder in modelCar.ts adds nothing inside it (hollow); it gives it wheels that spin and the soft night-time glow.
import type { Car } from "./cars";
import { buildModelCar } from "./modelCar";
import { BLUE_TRIKE } from "./blueTrikeData";

// colour slots used by the data: body blue, black, rear-panel slate, seat grey-blue, frame blue, light grey (unused), grey, dark-blue trim, light blue, steering-wheel grey, glass, headlight cream, tail-light red
const PAL = ["#659ac7", "#17181c", "#2d363b", "#818e9e", "#374f63", "#b4b5b9", "#8d8f93", "#436b8b", "#9eafc6", "#676564", "#a8d4ec", "#f7e6cf", "#e02a26"];

/** the model is shrunk to this much of its length, height and width (shorter, a little lower and a lot thinner); the driver keeps his size and is moved with it (see cars.ts) */
export const TRIKE_SCALE: [number, number, number] = [0.82, 0.88, 0.74];
const [SX, , SZ] = TRIKE_SCALE;

export function buildBlueTrike(): Car {
  return buildModelCar({
    data: BLUE_TRIKE, pal: PAL, glass: 10, lamps: [11, 12], hollow: true, scale: TRIKE_SCALE,
    L: 14 * SX, W: 8 * SZ, R: 0.96, tyre: 0.78, hub: "#b4b5b9",
    wheelPos: [[3.69 * SX, 0], [-3.66 * SX, -2.81 * SZ], [-3.66 * SX, 2.81 * SZ]],       // one wheel in the middle at the front, two at the back (where the model's wheel openings are, after the shrinking)
    heads: [[6.75, 3.25, -1.7], [6.75, 3.25, 1.7]], tails: [[-6.8, 3.25, -3.22], [-6.8, 3.25, 3.22]],
    plates: [
      // the model has holes in its floor where its two rear wheels went: a box over each wheel on the cabin floor, so the top of the wheel does not show through
      { x: -3.9, y: 1.74, z: -2.72, w: 2.6, h: 1.36, d: 1.0, color: "#2d363b" }, { x: -3.9, y: 1.74, z: 2.72, w: 2.6, h: 1.36, d: 1.0, color: "#2d363b" },
    ],
  });
}
