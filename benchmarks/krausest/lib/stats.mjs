// Summary statistics for benchmark samples. The 95% confidence interval uses
// Student's t-distribution (two-sided), which matters for the small run counts used here.

// Two-sided 95% critical values of Student's t for 1..30 degrees of freedom
const T_95 = [
  12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145,
  2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048,
  2.045, 2.042,
];

export const CI_METHOD =
  'two-sided 95% Student t: t(0.975, n-1) * stddev / sqrt(n); 1.96 for n > 31';

function tCritical(degreesOfFreedom) {
  return T_95[degreesOfFreedom - 1] ?? 1.96;
}

export function summarize(samples) {
  const count = samples.length;
  if (count === 0) {
    return { count, mean: NaN, median: NaN, stddev: NaN, ci95: NaN, min: NaN, max: NaN };
  }
  const mean = samples.reduce((total, sample) => total + sample, 0) / count;
  const sorted = [...samples].sort((first, second) => first - second);
  const middle = Math.floor(count / 2);
  const median = count % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const variance =
    count > 1
      ? samples.reduce((total, sample) => total + (sample - mean) ** 2, 0) / (count - 1)
      : 0;
  const stddev = Math.sqrt(variance);
  const ci95 = count > 1 ? (tCritical(count - 1) * stddev) / Math.sqrt(count) : NaN;
  return { count, mean, median, stddev, ci95, min: sorted[0], max: sorted[count - 1] };
}

/** `true` when the two 95% intervals overlap (the difference is not clearly significant). */
export function intervalsOverlap(first, second) {
  return Math.abs(first.mean - second.mean) <= first.ci95 + second.ci95;
}
