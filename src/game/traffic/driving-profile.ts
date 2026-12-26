// Gameplay limits in km/h. The traffic solver and signed wheel velocity use m/s.
export const topKmh: Readonly<Record<string, number>> = {
  hilux: 96,
  defender: 108,
  rover: 122,
  cybertruck: 135,
  dodge: 148,
  bmw: 164,
  temerario: 182,
  revuelto: 198,
};
export function manualLimit(id: string) {
  return (topKmh[id] ?? 90) / 3.6;
}
export function brakeSpeed(speed: number, dt: number, held = 0, input = 1) {
  const fast = Math.max(0, Math.min(1, (speed * 3.6 - 20) / 70));
  const ramp = Math.min(1, held / 0.8);
  const deceleration = 16 - fast * (10 - 7 * ramp);
  return Math.max(0, speed - deceleration * dt * input);
}
export function dashboardSpeed(mps: number, unit: "KMH" | "MPH") {
  return Math.round(Math.abs(mps) * (unit === "MPH" ? 2.236936292 : 3.6));
}
