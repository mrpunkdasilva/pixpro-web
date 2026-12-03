import { LANDING_CONTENT } from '@features/public/landing';

const idCollections = {
  metrics: LANDING_CONTENT.metrics,
  steps: LANDING_CONTENT.steps,
  benefits: LANDING_CONTENT.benefits,
  testimonials: LANDING_CONTENT.testimonials,
  plans: LANDING_CONTENT.plans,
  faqs: LANDING_CONTENT.faqs,
  nav: LANDING_CONTENT.nav,
};

const collectTranslationKeys = (node: unknown, out: string[]): void => {
  if (Array.isArray(node)) {
    for (const item of node) {
      collectTranslationKeys(item, out);
    }
    return;
  }
  if (node === null || typeof node !== 'object') {
    return;
  }
  for (const [property, value] of Object.entries(node)) {
    if (property.endsWith('Key') && typeof value === 'string') {
      out.push(value);
    } else if (property.endsWith('Keys') && Array.isArray(value)) {
      out.push(...value.filter((item): item is string => typeof item === 'string'));
    } else {
      collectTranslationKeys(value, out);
    }
  }
};

describe('LANDING_CONTENT invariants', () => {
  it('gives every item of every collection an id', () => {
    for (const items of Object.values(idCollections)) {
      for (const item of items) {
        expect(typeof item.id).toBe('string');
        expect(item.id.length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps ids unique within each collection', () => {
    for (const items of Object.values(idCollections)) {
      const ids = items.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('uses non-empty landing.* keys for every *Key field', () => {
    const keys: string[] = [];
    collectTranslationKeys(LANDING_CONTENT, keys);

    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      expect(key).toMatch(/^landing\./);
    }
  });

  it('marks exactly one plan as featured', () => {
    expect(LANDING_CONTENT.plans.filter((plan) => plan.featured)).toHaveLength(1);
  });

  it('ships the expected amount of content', () => {
    expect(LANDING_CONTENT.faqs).toHaveLength(5);
    expect(LANDING_CONTENT.metrics).toHaveLength(4);
    expect(LANDING_CONTENT.benefits).toHaveLength(6);
    expect(LANDING_CONTENT.steps).toHaveLength(3);
    expect(LANDING_CONTENT.testimonials).toHaveLength(3);
  });

  it('gives every footer column at least three links', () => {
    expect(LANDING_CONTENT.footer.length).toBeGreaterThanOrEqual(1);
    for (const column of LANDING_CONTENT.footer) {
      expect(column.links.length).toBeGreaterThanOrEqual(3);
      for (const link of column.links) {
        expect(link.labelKey).toMatch(/^landing\./);
        expect(link.href).toBeTruthy();
      }
    }
  });

  it('limits ctaLink values to routes, anchors or mailto', () => {
    for (const plan of LANDING_CONTENT.plans) {
      expect(plan.ctaLink).toMatch(/^(\/|#|mailto:)/);
    }
  });

  it('keeps nav links pointing at in-page anchors', () => {
    for (const item of LANDING_CONTENT.nav) {
      expect(item.href).toMatch(/^#/);
    }
  });
});
