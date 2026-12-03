# PixPro Web

Frontend for the PixPro platform. Standalone Angular application (Angular 20) with Tailwind CSS, NgRx SignalStore, Jest, and Playwright. The app includes a client-side image pipeline for compression, Cloudinary upload/delivery, and IndexedDB caching.

## Prerequisites

| Tool    | Version | Installation                                                  |
| ------- | ------- | ------------------------------------------------------------- |
| Node.js | 20.19+  | [nodejs.org](https://nodejs.org)                              |
| npm     | 10.x+   | Included with Node.js                                         |
| Git     | 2.x+    | [git-scm.com](https://git-scm.com)                            |
| Docker  | 24.x+   | [docker.com](https://docker.com) (only for image/local stack) |

The `.nvmrc` pins the runtime version used in CI:

```bash
nvm use
```

## Commands

| Command                  | Description                                                     |
| ------------------------ | --------------------------------------------------------------- |
| `npm install`            | installs dependencies and Husky hooks                           |
| `npm run start`          | dev server at http://localhost:4200 with proxy to API           |
| `npm run build`          | production build (`dist/web/browser`)                           |
| `npm run build:prod`     | same as above, explicit for CI and Docker                       |
| `npm run watch`          | build in watch mode for development                             |
| `npm run test`           | unit + component tests (Jest, single run)                       |
| `npm run test:unit`      | only `tests/unit`                                               |
| `npm run test:load`      | Cloudinary upload/delivery load test (10 uploads, 3 concurrent) |
| `npm run test:component` | only `tests/component`                                          |
| `npm run test:watch`     | Jest in watch mode                                              |
| `npm run test:coverage`  | Jest with coverage and thresholds                               |
| `npm run test:e2e`       | Playwright journeys (Chromium, Firefox, WebKit)                 |
| `npm run lint`           | ESLint on TypeScript, templates, and styles                     |
| `npm run lint:fix`       | ESLint with auto-fix                                            |
| `npm run format`         | Prettier on the entire project                                  |
| `npm run format:check`   | Prettier check mode (used in CI)                                |
| `npm run typecheck`      | `tsc --noEmit` for application and tests                        |

## Environment

`src/environments/` provides the three environments from US-020:

| File                     | Use        | API                                  | WebSocket                  |
| ------------------------ | ---------- | ------------------------------------ | -------------------------- |
| `environment.ts`         | local      | `/api`                               | `ws://localhost:3001`      |
| `environment.staging.ts` | staging    | `https://staging-api.pixpro.app/api` | `wss://staging.pixpro.app` |
| `environment.prod.ts`    | production | `https://api.pixpro.app/api`         | `wss://ws.pixpro.app`      |

`angular.json` swaps files via _file replacement_ in `staging` and `production` configurations.

`npm run start` uses `proxy.conf.json`, which forwards `/api` to `https://localhost:3000` and `/ws` to `http://localhost:3001`, avoiding CORS in development. The API proxy accepts the local self-signed certificate.

Path aliases (`tsconfig.json`): `@core/*`, `@shared/*`, `@features/*`, `@layout/*`, `@store/*`, and `@env`.

### Cloudinary and image cache

Each environment exposes a `cloudinary` block:

| Field          | Purpose                                                    |
| -------------- | ---------------------------------------------------------- |
| `cloudName`    | Cloudinary cloud name used by the unsigned upload endpoint |
| `uploadPreset` | Unsigned upload preset created in the Cloudinary dashboard |
| `folder`       | Base folder for uploaded assets (defaults to `pixpro`)     |

```ts
cloudinary: {
  cloudName: 'dqfskeyhk',
  uploadPreset: 'vividchan_preset',
  folder: 'pixpro',
},
```

With `cloudName` and `uploadPreset` filled in, uploads go to Cloudinary and images are delivered through `f_auto,q_auto,c_limit` transformations with responsive `srcset`. With either value empty, the app keeps the local mock upload flow and does not call Cloudinary. The image cache uses IndexedDB (7-day TTL) plus an in-memory session cache; both are cleared on logout.

The web app only uses the cloud name and an **unsigned upload preset**. Cloudinary API key and API secret are server-side credentials and must never be added to this frontend or committed to the repository.

### Cloudinary load test

`npm run test:load` uploads 10 generated PNGs with 3 concurrent workers, then fetches each image through a Cloudinary delivery URL. It reports success rate, upload latency, delivery latency, throughput and p50/p95 values, failing the command when the configured budgets are exceeded.

| Variable                        | Default             | Purpose                              |
| ------------------------------- | ------------------- | ------------------------------------ |
| `LOAD_TEST_UPLOADS`             | `10`                | number of uploads                    |
| `LOAD_TEST_CONCURRENCY`         | `3`                 | concurrent workers                   |
| `LOAD_TEST_IMAGE_SIZE`          | `128`               | generated PNG width/height in pixels |
| `LOAD_TEST_FOLDER`              | `pixpro/load-tests` | Cloudinary folder prefix             |
| `LOAD_TEST_MAX_UPLOAD_P95_MS`   | `8000`              | upload p95 budget                    |
| `LOAD_TEST_MAX_DELIVERY_P95_MS` | `3000`              | delivery p95 budget                  |
| `LOAD_TEST_MIN_SUCCESS_RATE`    | `95`                | minimum success percentage           |
| `LOAD_TEST_SKIP_DELIVERY`       | unset               | set `1` to skip the delivery check   |
| `LOAD_TEST_CLEANUP`             | unset               | set `0` to keep test assets          |

Cleanup runs automatically when `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` are present in the **server-side shell environment**. These values are only used by the load-test script to delete generated assets and are never bundled into the app.

## Image Pipeline

- **Compression:** raster uploads are decoded in the browser, resized to at most `2560px`, encoded as WebP, and re-encoded with lower quality when the result exceeds `1.5 MB`. GIF, SVG, PSD, and TIFF files are left untouched.
- **Upload:** `src/app/core/media/media-upload.ts` sends compressed files to the Cloudinary unsigned endpoint with progress, folder, tags, and context; without credentials it simulates progress for the local mock flows.
- **Delivery:** Cloudinary URLs are rewritten with `f_auto`, `q_auto`, `c_limit`, width variants, and `srcset`. `img[dsOptimizedImage]` applies this automatically in image and project galleries.
- **Cache:** `ImageCacheService` stores fetched image blobs in IndexedDB (`pixpro-media-cache`) and keeps object URLs in memory for the current session. Expired entries are removed when the database opens.

## Local API integration

### Testar os modelos de IA no Docker

Com `api` e `web` em pastas irmãs, execute `docker compose up -d --build --wait`
na pasta `api` para atualizar a stack completa. Abra
[Enviar imagens](http://localhost:4200/images/upload) e entre com sua conta.

Selecione **Detectar objetos**, **Remover fundo** ou **Aumentar resolução**.
O seletor mostra o modelo escolhido automaticamente para cada efeito. Envie uma
foto por efeito e confira, respectivamente, as detecções, o fundo transparente
e o WebP com largura e altura dobradas e nitidez reforçada. O teste de ampliação
aceita fotos de até 2,1 megapixels.

Start the API and its MongoDB, Redis, and Kafka services before running
`npm run start`. Open `http://localhost:4200`, create an account, and sign in
with the credentials you just registered. The dashboard loads and updates your
profile. An account seeded with `ADMIN_EMAIL` and `ADMIN_PASSWORD` also gets a
link to manage users at `/admin`.

To test password recovery locally, set `LOCAL_PASSWORD_RESET_INBOX=.local-mail`
in the API's `.env` and run it in development mode. Request a reset from the
Web and open the link written to the API's `.local-mail` directory.

The Playwright API scenarios are opt-in. Run them against an isolated
development database with a seeded admin and a local reset inbox. Set
`PIXPRO_E2E_API=1`, `PIXPRO_E2E_ADMIN_EMAIL` and `PIXPRO_E2E_ADMIN_PASSWORD` to
the test admin credentials, and `PIXPRO_E2E_RESET_INBOX` to the inbox's absolute
path. Then run `npm run test:e2e -- --project=chromium api-integration`.
Set `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome` to use an installed Chrome.

## Tests and Coverage

All tests live in `tests/`, at the same level as `src/`:

| Folder             | Type       | Runner     | Convention                                    |
| ------------------ | ---------- | ---------- | --------------------------------------------- |
| `tests/unit/`      | unit       | Jest       | services, stores, guards, interceptors, pipes |
| `tests/component/` | component  | Jest       | `TestBed` on components and templates         |
| `tests/e2e/`       | end-to-end | Playwright | full journeys, per browser                    |
| `tests/load/`      | load       | Node       | Cloudinary upload/delivery throughput         |

- Unit and component: `npm run test`, or `test:unit` / `test:component` for a single type. `test-setup.ts` sits at the project root (it's a harness, not a test) and registers the Angular test environment.
- Coverage: `npm run test:coverage` measures `src/app/` with global thresholds of 75% statements, 60% branches, 85% functions, and 75% lines. `src/app/core` requires 90/80/90/90 and `src/app/shared` requires 85/65/85/85 (statements/branches/functions/lines). Layers only count toward the gate when they have code. The command exits non-zero when a threshold is violated.
- E2E: `npm run test:e2e`. Install browsers once with `npx playwright install`. Fixtures in `tests/e2e/fixtures/`.

## Production Image

```bash
docker build -t pixpro-web .
docker run --rm -p 8080:8080 pixpro-web
```

Multi-stage build (`node:20-alpine` → `nginx:1.25-alpine`), final image ~49 MB running as non-root user, SPA fallback, hashed asset caching, and `/api` proxied to the API service. Healthcheck at `http://localhost:8080/health`.

Two variables control the proxy, with defaults ready for Docker Compose:

| Variable         | Default           | Purpose                                        |
| ---------------- | ----------------- | ---------------------------------------------- |
| `API_UPSTREAM`   | `http://api:3000` | API service proxied by nginx                   |
| `NGINX_RESOLVER` | `127.0.0.11`      | runtime DNS; in Kubernetes use the cluster DNS |

## Git Hooks

Husky installs three hooks on `npm install`:

| Hook         | Runs                                                      |
| ------------ | --------------------------------------------------------- |
| `pre-commit` | `lint-staged` (ESLint + Prettier) and the fast Jest suite |
| `pre-push`   | `lint`, `typecheck`, and `test`                           |
| `commit-msg` | `commitlint` (Conventional Commits)                       |

To skip a hook: `git commit --no-verify`. CI still blocks the merge, so bypass is safe only for local commits. In git-less environments (e.g., container installs), hooks are not installed.

## Branches

`main` and `develop` are protected branches. Work happens in `feature/US-xxx-slug` and merges to protected branches are squashed.

## Pipeline

`.gitlab-ci.yml` runs `lint` → `test` (coverage + e2e) → `build` (bundle and image) → `deploy-staging` (auto on `develop`) → `deploy-production` (manual on tags) → `pages`. `npm ci` is cached by lockfile and coverage is published as a merge request artifact.

The `pages` job publishes reports to GitLab Pages on merge to the default branch: root shows the Jest HTML coverage report and `/e2e/` shows the Playwright report.

Expected GitLab variables: `KUBECONFIG` (staging), `KUBECONFIG_PROD` (production), and `API_URL`.

The `notify:mr-cat-gif` job posts or updates a cat GIF comment on every merge request. Configure `GITLAB_BOT_TOKEN` as a masked CI/CD variable with the `api` scope and Developer access or higher. Without it, the job skips the comment. Override the default source with `CAT_GIF_URL` (`https://cataas.com/cat/gif`).

## Structure

```
src/
├── app/
│   ├── core/        # singletons: auth, media pipeline/cache, guards, interceptors, sockets
│   ├── shared/      # reusable components, directives, and services
│   ├── features/    # domain pages with lazy loading
│   ├── layout/      # app shell, navigation, badges
│   ├── store/       # shared NgRx SignalStore stores
│   ├── app.component.ts
│   ├── app.config.ts
│   └── app.routes.ts
├── assets/
├── environments/
├── styles/globals.scss
└── main.ts

tests/
├── unit/            # service, store, guard, interceptor, pipe tests
├── component/       # component tests with TestBed
└── e2e/             # Playwright journeys
    └── fixtures/
```

Root configuration: `angular.json`, `tsconfig*.json`, `jest.config.ts`, `playwright.config.ts`, `tailwind.config.ts`, `.postcssrc.json`, `eslint.config.js`, `.prettierrc`, `proxy.conf.json`, `Dockerfile`, `nginx.conf`, and `.gitlab-ci.yml`.

## Editor

`.vscode/` includes tasks (`start`, `test`, `test:watch`, `test:e2e`, `lint`), debug configs (`ng serve`, current test file in Jest and Playwright), and recommended extensions (Angular Language Service, ESLint, Prettier, Tailwind CSS IntelliSense, Playwright).

## Spec Notes

- Angular 20 (spec requires 17+); `jest-preset-angular@14` keeps Jest 29.
- ESLint 9 with flat config (`eslint.config.js`) instead of `.eslintrc.json`, because `angular-eslint` v20 builder uses flat config. Team rules follow the style guide.
- Tests are centralized in `tests/` rather than co-located with code, per the code style guide; coverage is still measured against `src/app/`.
- Storybook and `docker-compose.yml` appear in `Used-Technologies.md` or the repo skeleton, but no user story requires them, so they are not part of the scaffold.
