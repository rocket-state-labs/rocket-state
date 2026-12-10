/**
 * The land of the globe, as dots.
 *
 * The continents are rough outlines in longitude and latitude. They are never
 * drawn as outlines: the globe is covered with an even scatter of points, and
 * the points that fall on land are kept. Each is stored as a place on a ball of
 * radius 1, so turning the world is turning those points, and the picture has
 * real depth: dots crowd together toward the edge and pass out of sight behind it.
 */

type Outline = Array<[longitude: number, latitude: number]>;

// prettier-ignore
const CONTINENTS: Outline[] = [
  // North America
  [[-166, 66], [-150, 71], [-120, 71], [-95, 74], [-80, 68], [-62, 58], [-56, 50], [-70, 43],
   [-76, 35], [-81, 27], [-90, 29], [-97, 27], [-97, 20], [-88, 16], [-84, 10], [-79, 9],
   [-92, 15], [-105, 20], [-112, 30], [-123, 37], [-125, 48], [-135, 58], [-152, 59], [-166, 60]],
  // Greenland
  [[-52, 82], [-25, 80], [-22, 72], [-42, 60], [-52, 66], [-58, 76]],
  // South America
  [[-80, 10], [-62, 10], [-50, 0], [-35, -7], [-39, -18], [-48, -27], [-58, -38], [-66, -48],
   [-70, -54], [-74, -45], [-71, -30], [-70, -18], [-78, -8], [-81, -2]],
  // Africa
  [[-17, 21], [-8, 33], [10, 37], [22, 32], [33, 31], [37, 20], [43, 11], [51, 11], [42, -2],
   [40, -15], [35, -24], [27, -34], [19, -34], [13, -20], [9, -2], [5, 5], [-8, 5], [-16, 12]],
  // Europe
  [[-10, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [10, 58], [5, 61], [12, 66],
   [24, 71], [40, 68], [45, 60], [40, 48], [30, 46], [28, 41], [20, 39], [14, 44], [8, 44],
   [3, 42], [-2, 37]],
  // Asia
  [[40, 68], [60, 70], [80, 74], [105, 78], [130, 72], [160, 70], [178, 66], [162, 60],
   [156, 52], [142, 53], [135, 44], [128, 36], [122, 30], [120, 23], [110, 20], [106, 10],
   [100, 13], [98, 8], [92, 21], [88, 22], [80, 13], [77, 8], [72, 20], [67, 24], [57, 26],
   [51, 29], [48, 30], [56, 22], [52, 14], [44, 12], [35, 28], [36, 36], [28, 41], [30, 46],
   [40, 48], [45, 60]],
  // Australia
  [[114, -22], [122, -18], [130, -12], [136, -12], [142, -11], [146, -19], [153, -27],
   [150, -37], [144, -38], [136, -34], [129, -32], [116, -34]],
  // The British Isles, Japan, the Indonesian islands, Madagascar, New Zealand
  [[-6, 50], [1, 51], [-2, 57], [-7, 57]],
  [[130, 32], [136, 35], [141, 40], [143, 44], [140, 44], [138, 37], [131, 34]],
  [[96, 4], [105, -5], [118, -8], [121, -2], [112, 2], [103, 1]],
  [[44, -14], [50, -15], [47, -25], [44, -22]],
  [[167, -46], [172, -41], [178, -38], [174, -36], [171, -42]],
];

/** Is a place inside an outline? Counted by the edges a line running east from it crosses. */
function isInside(outline: Outline, longitude: number, latitude: number): boolean {
  let isInsideOutline = false;
  let previous = outline.length - 1;
  for (let index = 0; index < outline.length; index += 1) {
    const [longitudeA, latitudeA] = outline[index];
    const [longitudeB, latitudeB] = outline[previous];
    const straddles = latitudeA > latitude !== latitudeB > latitude;
    const crossing =
      ((longitudeB - longitudeA) * (latitude - latitudeA)) / (latitudeB - latitudeA) + longitudeA;
    if (straddles && longitude < crossing) {
      isInsideOutline = !isInsideOutline;
    }
    previous = index;
  }
  return isInsideOutline;
}

/** A dot of land: a point on a ball of radius 1 (y up, z toward the reader), and its shade. */
export interface LandDot {
  x: number;
  y: number;
  z: number;
  isLight: boolean;
}

/**
 * The dots of land, `spacing` degrees apart. Rows of latitude are evenly spaced,
 * and each row has fewer dots the nearer it is to a pole, so the scatter is even
 * on the ball and not on the map.
 */
export function sampleLandDots(spacing: number): LandDot[] {
  const dots: LandDot[] = [];
  let row = 0;
  for (let latitude = -56; latitude <= 80; latitude += spacing) {
    const latitudeRadians = (latitude * Math.PI) / 180;
    const dotsInRow = Math.max(1, Math.round((360 * Math.cos(latitudeRadians)) / spacing));
    for (let column = 0; column < dotsInRow; column += 1) {
      // Every other row is shifted half a step, so the dots sit like bricks, not like a grid
      const longitude = -180 + ((column + (row % 2) * 0.5) * 360) / dotsInRow;
      if (!CONTINENTS.some((outline) => isInside(outline, longitude, latitude))) {
        continue;
      }
      const longitudeRadians = (longitude * Math.PI) / 180;
      dots.push({
        x: Math.cos(latitudeRadians) * Math.sin(longitudeRadians),
        y: Math.sin(latitudeRadians),
        z: Math.cos(latitudeRadians) * Math.cos(longitudeRadians),
        // A scatter of lighter dots, the same every time
        isLight: (row * 7 + column * 13) % 5 === 0,
      });
    }
    row += 1;
  }
  return dots;
}
