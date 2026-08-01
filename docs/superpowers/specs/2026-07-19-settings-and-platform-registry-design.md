# Settings tab + platform registry — design

Date: 2026-07-19
Status: approved

## Goal

Add a Settings tab to configure a global default voice and to manage social
networks (platforms) as first-class DB records instead of a hardcoded enum.
Each platform has an enabled switch, and job creation is gated on it: disabled
platforms produce no jobs.

## Decisions (confirmed)

- **Platform storage: relational FK**, implemented by making the existing
  `platform` string column a foreign key to `social_network.slug` (Prisma
  relation `references: [slug]`). Existing values already equal the seeded
  slugs, so there is **no data backfill, no column drop, no rename**, and the
  `@@unique([platform, ...])` constraints stay valid.
- **Platform fields:** `slug` (immutable), `label`, `color` (hex), `enabled`.
- **Remove semantics: disable-only.** No hard delete; "remove" = toggle
  `enabled` off. Registry retains every platform. (Safe-delete-when-unused can
  be added later.)
- **Settings storage:** singleton `app_setting` row (`id = "app"`) with typed
  columns, starting with `default_voice_id`. Replaces the dead `DEFAULT_VOICE_ID`
  env var.
- **Exhaustion + job fan-out** compute over **enabled** networks.
- **Dashboard** shows **all registered** networks (enabled + disabled) so history
  stays visible.

## Data model

```prisma
model social_network {
  id         String   @id @default(uuid())
  slug       String   @unique
  label      String
  color      String
  enabled    Boolean  @default(true)
  created_at DateTime @default(now())
  updated_at DateTime @updatedAt
  video_jobs       video_job[]
  generated_videos generated_video[]
  platform_usages  platform_usage[]
}

model app_setting {
  id               String   @id @default("app")
  default_voice_id String   @default("")
  created_at       DateTime @default(now())
  updated_at       DateTime @updatedAt
}

// on video_job / generated_video / platform_usage:
network social_network @relation(fields: [platform], references: [slug])
```

## Migration (order matters)

1. Create `social_network`, seed kwai `#f59e0b`, shorts `#ef4444`, tiktok
   `#22d3ee` (all enabled) — **before** the FK rebuilds.
2. Create `app_setting`, seed singleton (`default_voice_id = ""`).
3. Rebuild `video_job` / `generated_video` / `platform_usage` with the FK to
   `social_network.slug` (SQLite table-redefinition; data already matches).

Back up the committed db file before applying.

## Behavior changes

- `video-job.service.createBatch`: fan out over **enabled** networks; `400` when
  none enabled.
- `audio-message.service`: `total_platforms` / `exhausted` / `used_platforms`
  over enabled networks.
- `dashboard.service`: platform rows/counts over all registered networks, with
  registry label/color.
- `list-job.dto`: platform filter validated as a string (registered slug), not
  the old enum.

## New modules

- `social-network`: `SocialNetworkService` (registry + in-memory cache warmed at
  boot, refreshed on writes; exposes enabled list + slug->{label,color} lookup),
  controller `GET/POST /api/social-networks`, `PATCH /api/social-networks/:id`.
- `settings`: `SettingsService` (singleton get/upsert), controller renders
  `/settings` and `GET/PATCH /api/settings` (default voice).

## Views / frontend

- Sidebar: new "System" group → Settings (gear icon).
- `views/settings.hbs`: default-voice selector (+ save); platform list with
  color swatch, label, slug, enabled switch, inline label/color edit; add-platform
  form. No delete.
- Dynamic badges: hbs helpers `{{platformColor slug}}` / `{{platformLabel slug}}`
  backed by the registry cache; update `platform-badge.hbs`,
  `dashboard-platform-row.hbs`, `dashboard.hbs` (loop networks),
  `jobs/list.hbs` (dynamic filter options + `data-default-voice`).
- `public/js/settings.js`; `jobs-list.js` preselects the default voice.

## Cleanup / testing / verification

- Remove dead `DEFAULT_VOICE_ID` from `config.schema.ts`.
- Unit tests: `SocialNetworkService` (enabled list, cache), `SettingsService`
  (singleton upsert), `createBatch` gating (enabled-only, 400 when none).
- Verify: `tsc --noEmit`, `prisma migrate` applies against the committed db,
  tests pass, new views template-compile.
```
