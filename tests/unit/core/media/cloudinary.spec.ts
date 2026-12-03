import {
  cloudinaryOptimizedUrl,
  cloudinarySrcSet,
  cloudinaryUploadUrl,
  isCloudinaryConfigured,
  isCloudinaryUrl,
  isHttpUrl,
} from '@core/media';

const IMAGE_URL = 'https://res.cloudinary.com/demo/image/upload/v1720000000/pixpro/sample.jpg';

describe('cloudinary utilities', () => {
  it('detects Cloudinary and HTTP URLs', () => {
    expect(isCloudinaryUrl(IMAGE_URL)).toBe(true);
    expect(isCloudinaryUrl('https://example.com/sample.jpg')).toBe(false);
    expect(isCloudinaryUrl(null)).toBe(false);
    expect(isHttpUrl('https://example.com')).toBe(true);
    expect(isHttpUrl('data:image/png;base64,abc')).toBe(false);
  });

  it('requires a cloud name and upload preset', () => {
    expect(isCloudinaryConfigured(undefined)).toBe(false);
    expect(isCloudinaryConfigured({ cloudName: 'demo' })).toBe(false);
    expect(isCloudinaryConfigured({ cloudName: ' ', uploadPreset: 'unsigned' })).toBe(false);
    expect(isCloudinaryConfigured({ cloudName: 'demo', uploadPreset: 'unsigned' })).toBe(true);
  });

  it('builds the unsigned upload endpoint', () => {
    expect(cloudinaryUploadUrl({ cloudName: 'my cloud', uploadPreset: 'unsigned' })).toBe(
      'https://api.cloudinary.com/v1_1/my%20cloud/image/upload',
    );
    expect(cloudinaryUploadUrl({ cloudName: '', uploadPreset: 'unsigned' })).toBeNull();
    expect(cloudinaryUploadUrl(null)).toBeNull();
  });

  it('adds automatic format and quality plus width transforms', () => {
    expect(cloudinaryOptimizedUrl(IMAGE_URL, { width: 640 })).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1720000000/pixpro/sample.jpg',
    );
  });

  it('supports height, dpr, crop, format and quality overrides', () => {
    expect(
      cloudinaryOptimizedUrl(IMAGE_URL, {
        width: 800.4,
        height: 600.6,
        dpr: 'auto',
        crop: 'fill',
        format: 'webp',
        quality: 75,
      }),
    ).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_webp,q_75,c_fill,w_800,h_601,dpr_auto/v1720000000/pixpro/sample.jpg',
    );
  });

  it('leaves non-Cloudinary URLs untouched', () => {
    expect(cloudinaryOptimizedUrl('https://example.com/image.jpg', { width: 640 })).toBe(
      'https://example.com/image.jpg',
    );
  });

  it('builds a deduplicated, sorted srcset', () => {
    expect(cloudinarySrcSet(IMAGE_URL, [1280, 320, 640, 640], { format: 'auto' })).toBe(
      [
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_320/v1720000000/pixpro/sample.jpg 320w',
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1720000000/pixpro/sample.jpg 640w',
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_1280/v1720000000/pixpro/sample.jpg 1280w',
      ].join(', '),
    );
  });

  it('returns no srcset for unsupported or empty input', () => {
    expect(cloudinarySrcSet('https://example.com/image.jpg')).toBeUndefined();
    expect(cloudinarySrcSet(IMAGE_URL, [])).toBeUndefined();
    expect(cloudinarySrcSet(IMAGE_URL, [0, -10, Number.NaN])).toBeUndefined();
  });
});
