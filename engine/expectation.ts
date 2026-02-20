export function computeExpectation(opts: Record<string, unknown>): number {
  const pop = (opts.currentPopularity as number) ?? 50;
  const vol = (opts.volatility as number) ?? 1.2;
  const rt = (opts.releaseType as string) ?? 'album';
  const mult = rt === 'single' ? 1.1 : 1;
  return Math.round((pop / 100) * vol * mult * 100) / 100;
}
