/** Polish formatting for the `reason` texts. */

const numberFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });

export function kg(value: number): string {
  return `${numberFormat.format(value)} kg`;
}

export function range(min: number, max: number): string {
  return min === max ? String(min) : `${min}–${max}`;
}

/** "6 powt. przy RIR 2", or "6 powt." when RIR was not logged. */
export function setSummary(reps: number, rir: number | null): string {
  return rir === null ? `${reps} powt.` : `${reps} powt. przy RIR ${rir}`;
}
