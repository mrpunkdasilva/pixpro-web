import { setupZoneTestEnv } from 'jest-preset-angular/setup-env/zone';

import { environment } from '@env';

setupZoneTestEnv();

environment.cloudinary.cloudName = '';
environment.cloudinary.uploadPreset = '';
