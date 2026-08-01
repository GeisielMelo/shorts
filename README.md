# Shot Fic

Shot Fic turns a written message into a vertical short video and renders one copy for every
enabled platform. For each job it narrates the text with ElevenLabs, reserves an unused segment
of a background video, converts that segment to 9:16, mixes the narration with an optional
soundtrack, burns word level captions into the frame and writes the file to
`output/<platform>/<job id>.mp4`.

Everything runs locally behind a server rendered web UI. There is no separate frontend build:
the views are Handlebars, the styling comes from the Tailwind v4 browser CDN and the page
scripts are plain JavaScript under `public/js`.

The npm package name is `scrolling-down`; the product name used in the UI and logs is Shot Fic.

## Stack

| Area | Choice |
| --- | --- |
| Runtime | Node.js, NestJS 11, TypeScript |
| Database | SQLite through Prisma 7 with the `better-sqlite3` adapter |
| Queue | BullMQ on Redis |
| Speech | ElevenLabs (`@elevenlabs/elevenlabs-js`) |
| Media | `ffmpeg-static` and `ffprobe-static`, plus an external `yt-dlp` binary |
| Views | Handlebars (`hbs`), Tailwind v4 via CDN, vanilla JS |
| Validation | `zod` for env config, `class-validator` for request DTOs |

## How a job runs

Creating a job from the Jobs page takes one audio message and fans it out into one `video_job`
row per enabled platform. Each row is pushed to the `narrated-queue` BullMQ queue and picked up
by `NarratedManagementProcessor`, which runs at concurrency 1 and walks through five steps.

| Step | What happens |
| --- | --- |
| `audio` | Picks a message that was never used on the target platform, resolves the voice, synthesizes the narration and returns word level timings. Output is cached on disk under `TEMP_DIR/tts-cache` keyed by sha256 of text plus voice, so a repeated text never hits the API twice. |
| `background` | Reserves the next unused interval of a video source inside a transaction, downloads the source with yt-dlp if the local file is missing, then cuts the segment with ffmpeg. |
| `aspect` | Converts the clip to 9:16. A previous conversion is reused when its file is still on disk. |
| `mount` | Merges clip, narration and optional soundtrack, with the soundtrack at `SOUNDTRACK_VOLUME`. |
| `subtitles` | Builds an ASS file from the word timings using the configured font, size and position, burns it in with libass and writes the final MP4 to `OUTPUT_DIR/<platform>`. |

When the last step succeeds, one transaction creates the `generated_video` row, records a
`platform_usage` row and marks the job `completed`. Any failure stores the error message on the
job and leaves it in `failed`, where it can be requeued from the UI.

Two rules keep the output free of repeats. `platform_usage` has a unique index on
`(platform, audio_message_id)` and another on `(platform, video_clip_id)`, so a message and a
clip are each used at most once per platform. Background footage is never reused either: every
source tracks `next_offset_seconds` and is marked `exhausted` once the leftover falls below
`MIN_CLIP_SECONDS`.

At boot the processor repairs interrupted state. Jobs still marked `processing` are failed with
`interrupted by shutdown`, and `pending` jobs with no matching entry in Redis are enqueued again.

## Requirements

- Node.js 20.11 or newer.
- A reachable Redis instance.
- An ElevenLabs API key.
- `yt-dlp`, only needed to add sources from YouTube. `YoutubeService` looks for the binary in
  `C:\Packages\yt-dlp\bin` (`yt-dlp.exe` on Windows, `yt-dlp` elsewhere). Importing local video
  files works without it.

ffmpeg and ffprobe come from the `ffmpeg-static` and `ffprobe-static` packages, so no system
install is required.

## Setup

```bash
npm install
cp .env.example .env          # then fill in ELEVENLABS_API_KEY
npx prisma migrate deploy     # creates the SQLite file and seeds platforms and settings
npx prisma generate
npm run start:dev
```

The app listens on `PORT` (3000 by default). On startup it runs health checks against the
database and `TEMP_DIR`, and exits with code 1 if either fails.

Migrations seed the `kwai`, `shorts` and `tiktok` networks plus the single `app_setting` row, so
the UI is usable right after `migrate deploy`.

For a production run:

```bash
npm run build
node dist/src/main
```

The compiled entry point is `dist/src/main.js`, because `prisma.config.ts` at the repository root
widens the TypeScript root directory. The `start:prod` script still points at `dist/main`.

## Configuration

Environment variables are parsed and validated by `src/config/config.schema.ts` at boot. An
invalid or missing value stops the process before the server starts.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `production` or `test`. |
| `PORT` | `3000` | HTTP port. |
| `ELEVENLABS_API_KEY` | required | ElevenLabs key used for narration and for listing voices. |
| `DATABASE_URL` | `file:./src/database/data/scrolling-down.db` | SQLite file. |
| `REDIS_URL` | `redis://localhost:6379` | BullMQ connection. |
| `REDIS_PREFIX` | `shortfic` | Key prefix for the queue. |
| `TEMP_DIR` | `<cwd>/.temp` | Working files: downloads, clips, audio, ASS, TTS cache, uploads. |
| `OUTPUT_DIR` | `<cwd>/output` | Rendered videos, one subfolder per platform. |
| `FFMPEG_TIMEOUT_MS` | `300000` | Timeout applied to every ffmpeg invocation. |
| `MIN_CLIP_SECONDS` | `30` | Leftover footage below this marks a source as exhausted. |
| `CLIP_PADDING_SECONDS` | `2` | Extra seconds reserved beyond the narration length. |
| `SOUNDTRACK_VOLUME` | `0.15` | Soundtrack gain in the mix. |
| `LOG_LEVEL` | `info` | Accepted values: `trace`, `debug`, `info`, `warn`, `error`, `fatal`. |
| `WORKER_CONCURRENCY` | `2` | Declared in the schema but not read yet; the processor is fixed at 1. |
| `JOB_POLL_INTERVAL_MS` | `3000` | Declared in the schema but not read yet; the UI sets its own polling interval. |

## Scripts

| Command | Description |
| --- | --- |
| `npm run start:dev` | Nest in watch mode. |
| `npm run start` | Nest without watch. |
| `npm run build` | Compiles to `dist`. |
| `npm test` | Unit tests (`*.spec.ts` under `src`). |
| `npm run test:cov` | Unit tests with coverage. |
| `npm run test:e2e` | End to end tests using `test/jest-e2e.json`. |
| `npm run lint` | ESLint with `--fix`. |
| `npm run format` | Prettier over `src` and `test`. |

## Pages

| Route | Content |
| --- | --- |
| `GET /` | Dashboard with counters and recent jobs. |
| `GET /jobs`, `GET /jobs/:id` | Job list with filters, and the step by step detail of one job. |
| `GET /results` | Rendered files grouped by platform, with playback and deletion. |
| `GET /results/files/:platform/:filename` | Streams a rendered MP4. |
| `GET /video-sources` | Background sources, with YouTube registration and local file import. |
| `GET /audio-messages`, `GET /audio-messages/:id` | Message library and editor. |
| `GET /voices` | Voice catalog, including the ElevenLabs premade voices. |
| `GET /soundtracks`, `GET /soundtracks/:id` | Soundtrack library and editor. |
| `GET /settings` | Font, subtitle size and position, premium voices switch, platform registry. |
| `GET /health` | JSON health check for the database and `TEMP_DIR`. |

## HTTP API

The pages are driven by a JSON API under `/api`. Every payload is validated by a DTO with
`whitelist` and `forbidNonWhitelisted` enabled, so unknown fields are rejected.

| Resource | Endpoints |
| --- | --- |
| Dashboard | `GET /api/dashboard/summary.json`, `GET /api/dashboard/recent-jobs.json` |
| Jobs | `GET /api/jobs`, `GET /api/jobs/active.json`, `GET /api/jobs/:id`, `GET /api/jobs/:id/status.json`, `POST /api/jobs`, `POST /api/jobs/:id/requeue` |
| Audio messages | `GET /api/audio-messages`, `POST /api/audio-messages`, `GET /api/audio-messages/:id`, `PATCH /api/audio-messages/:id`, `DELETE /api/audio-messages/:id` |
| Video sources | `GET /api/video-sources`, `POST /api/video-sources`, `POST /api/video-sources/import` (multipart), `GET /api/video-sources/:id`, `PATCH /api/video-sources/:id`, `DELETE /api/video-sources/:id` |
| Voices | `GET /api/voices`, `GET /api/voices/premade`, `POST /api/voices`, `DELETE /api/voices/:id` |
| Soundtracks | `GET /api/soundtracks`, `POST /api/soundtracks`, `GET /api/soundtracks/:id`, `PATCH /api/soundtracks/:id`, `DELETE /api/soundtracks/:id` |
| Platforms | `GET /api/social-networks`, `POST /api/social-networks`, `PATCH /api/social-networks/:id` |
| Settings | `GET /api/settings`, `PATCH /api/settings` |
| Results | `GET /api/results`, `DELETE /api/results/:platform/:filename`, `DELETE /api/results/:platform` |

Deleting a whole platform folder is refused while that platform is enabled, so an active library
cannot be wiped by accident.

## Data model

Schema at `src/database/prisma/schema/schema.prisma`, migrations next to it under `migrations/`.

| Table | Role |
| --- | --- |
| `audio_message` | The text to narrate, its expected voice gender and a `queued` flag. |
| `video_source` | A background video, its duration, the reservation cursor and the `exhausted` and `quarantined` flags. |
| `video_clip` | One reserved interval of a source, with the cut and 9:16 file paths. |
| `soundtrack` | Optional background music. |
| `voice` | Local ElevenLabs voice catalog. |
| `video_job` | One render for one platform, with `status` and `current_step`. |
| `generated_video` | A finished render and its output path. |
| `platform_usage` | The per platform uniqueness ledger for messages and clips. |
| `social_network` | Registered platforms: slug, label, badge color and enabled flag. |
| `app_setting` | Single row holding font, subtitle size and position, and the premium voices switch. |

SQLite has no enum type, so those columns are plain strings backed by the const objects in
`src/database/enums.ts` and enforced at the API boundary with `@IsEnum`.

## Project structure

```
src/
  common/          shared services (ffmpeg, ffprobe, tts, caption, youtube) and hbs helpers
  config/          zod schema and the global ConfigModule
  database/        Prisma service, schema, migrations, Redis and BullMQ wiring
  ioC/             root AppModule
  jobs/narrated/   queue processor, saga steps and selectors
  modules/         one folder per feature: controller, service, DTOs
views/             Handlebars layouts, pages and partials
public/            static assets, page scripts and the bundled fonts
test/              end to end specs
```

The path aliases `@common`, `@config`, `@database`, `@ioC`, `@jobs` and `@modules` are declared in
`tsconfig.json` and mirrored in the Jest `moduleNameMapper`.

## Fonts and subtitles

Any font family dropped into `public/assets/fonts/<Family>/` as a `.ttf` is discovered at startup
and becomes selectable in Settings. `FontService` prefers the variable file, then Regular, then
whatever it finds. The selected file is copied next to the generated ASS so libass can resolve it
through a relative `fontsdir`, which avoids escaping Windows paths inside the ffmpeg filtergraph.
Inter ships with the repository.

## Notes

- There is no authentication. Run it on a machine you control and do not expose the port.
- SQLite serializes writers and the processor runs one job at a time, which is what keeps the
  clip reservation transaction safe.
- The yt-dlp location is hardcoded in `src/common/services/youtube/youtube.service.ts`. Change it
  there if your binary lives somewhere else.
- With premium voices disabled, a job enqueued with a catalog voice falls back to an ElevenLabs
  premade voice of the same gender at processing time, so jobs that failed with a quota error can
  be requeued without editing.
