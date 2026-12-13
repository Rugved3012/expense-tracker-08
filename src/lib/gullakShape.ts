// The gullak's outline, shared by the on-screen gullak and the Wrapped story cards.
export const BODY = 'M 80 46 C 42 52, 16 82, 16 116 C 16 154, 54 180, 100 180 C 146 180, 184 154, 184 116 C 184 82, 158 52, 120 46 Z';
const CRACK = '100,46 92,70 106,92 94,118 108,142 98,180';
export const LEFT = `0,0 100,0 ${CRACK} 98,200 0,200`;
export const RIGHT = `100,0 200,0 200,200 98,200 ${CRACK.split(' ').reverse().join(' ')}`;
export const TOP = 52;
export const BOTTOM = 180;

// points along the painted band (a quadratic curve), one dot per category colour
export const band = (t: number, dy = 0) => {
  const [x0, y0, x1, y1, x2, y2] = [10, 104 + dy, 100, 128 + dy, 190, 104 + dy];
  const u = 1 - t;
  return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2];
};
