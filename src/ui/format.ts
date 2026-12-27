/** Formats a duration in seconds: under 60 s as "{s} s", otherwise "{m} min {s} s". */
export function formatDuration(seconds: number): string {
  const totalSec = Math.max(0, Math.round(seconds));
  if (totalSec < 60) {
    return `${totalSec} s`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins} min ${secs} s`;
}

/** Formats a distance in metres: under 1000 m as "{n} m", otherwise "{n.n} km". */
export function formatMetres(metres: number): string {
  const clamped = Math.max(0, metres);
  const rounded = Math.round(clamped);
  if (rounded < 1000) {
    return `${rounded} m`;
  }
  return `${(clamped / 1000).toFixed(1)} km`;
}
