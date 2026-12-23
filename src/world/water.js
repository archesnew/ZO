// Same river centre lines as the terrain; clearance includes the street edge.
export function waterAt(x, z, clearance = 0) {
  const main = Math.abs(x - (-10.8 + Math.sin(z * .12) * 2.4)) < 3.8 + clearance;
  const tributary = x >= -15 && Math.abs(z - (-24 - Math.max(0, x + 11) * .56 - Math.sin((x + 11) * .09) * 3.8)) < 3.4 + clearance;
  return main || tributary;
}
