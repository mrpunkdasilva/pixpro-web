import { expect, test } from '@playwright/test';

interface Vitals {
  fcp: number;
  lcp: number;
  cls: number;
  tbt: number;
  ttfb: number;
}

declare global {
  interface Window {
    __vitals: Vitals;
  }
}

const THRESHOLDS = {
  fcp: 2000,
  lcp: 2500,
  cls: 0.1,
  tbt: 300,
  ttfb: 800,
  jsTransferBytes: 750 * 1024,
};

const installVitalsObservers = (): void => {
  window.__vitals = { fcp: 0, lcp: 0, cls: 0, tbt: 0, ttfb: 0 };

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__vitals.lcp = Math.max(window.__vitals.lcp, entry.startTime);
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean }>) {
      if (!entry.hadRecentInput) {
        window.__vitals.cls += entry.value;
      }
    }
  }).observe({ type: 'layout-shift', buffered: true });

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__vitals.tbt += Math.max(0, entry.duration - 50);
    }
  }).observe({ type: 'longtask', buffered: true });

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.name === 'first-contentful-paint') {
        window.__vitals.fcp = entry.startTime;
      }
    }
  }).observe({ type: 'paint', buffered: true });
};

test.describe('core web vitals', () => {
  test('landing page meets the performance budgets', async ({ page }) => {
    await page.addInitScript(installVitalsObservers);
    await page.goto('/', { waitUntil: 'load' });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(750);

    const vitals = await page.evaluate((): Vitals => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      return { ...window.__vitals, ttfb: nav ? nav.responseStart : 0 };
    });

    expect
      .soft(vitals.fcp, `FCP was ${vitals.fcp.toFixed(0)}ms (budget ${THRESHOLDS.fcp}ms)`)
      .toBeLessThan(THRESHOLDS.fcp);
    expect
      .soft(vitals.lcp, `LCP was ${vitals.lcp.toFixed(0)}ms (budget ${THRESHOLDS.lcp}ms)`)
      .toBeLessThan(THRESHOLDS.lcp);
    expect.soft(vitals.cls, `CLS was ${vitals.cls.toFixed(4)} (budget ${THRESHOLDS.cls})`).toBeLessThan(THRESHOLDS.cls);
    expect
      .soft(vitals.tbt, `TBT was ${vitals.tbt.toFixed(0)}ms (budget ${THRESHOLDS.tbt}ms)`)
      .toBeLessThan(THRESHOLDS.tbt);
    expect
      .soft(vitals.ttfb, `TTFB was ${vitals.ttfb.toFixed(0)}ms (budget ${THRESHOLDS.ttfb}ms)`)
      .toBeLessThan(THRESHOLDS.ttfb);
  });

  test('initial JavaScript transfer stays within budget', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await page.waitForLoadState('networkidle');

    const jsTransferBytes = await page.evaluate((): number => {
      return performance
        .getEntriesByType('resource')
        .filter((entry) => entry.name.endsWith('.js'))
        .reduce((total, entry) => {
          const resource = entry as PerformanceResourceTiming;
          return total + (resource.encodedBodySize || resource.transferSize || 0);
        }, 0);
    });

    expect
      .soft(
        jsTransferBytes,
        `JS transfer was ${(jsTransferBytes / 1024).toFixed(1)}kB (budget ${THRESHOLDS.jsTransferBytes / 1024}kB)`,
      )
      .toBeLessThan(THRESHOLDS.jsTransferBytes);
  });
});
