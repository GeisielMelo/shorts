<p align="center">
  <img alt="" src="docs/icon.svg" width="56" />
</p>
<h1 align="center">Shot Fic</h1>
<p align="center">
  Turns a written story into narrated vertical videos with captions, for TikTok, YouTube Shorts and Kwai.
</p>
<p align="center">
  <a href="https://geisiel.com"><b>Portfolio</b></a>
</p>

You add a story and a background video, and Shot Fic makes one video for each platform you enabled. It runs on your computer, and you control it from the browser.

## What it does

1. ElevenLabs reads the story aloud and returns the time of each word.
2. The app takes a part of the background video that it hasn't used yet and crops it to 9:16.
3. It mixes the narration with a soundtrack, if you chose one.
4. It adds the captions, timed word by word, and saves an MP4 in `output/<platform>`.

A story is used only once on each platform, and so is each part of a background video. The narration is cached, so the same text with the same voice doesn't use your ElevenLabs credits twice.

From the browser you can also manage voices, soundtracks and platforms, change the caption font, size and position, and retry a video that failed.

## Limits

- It makes the videos but doesn't post them.
- It renders one video at a time.
- It has no login, so don't open its port to other people.

## Tech stack

- **NestJS** and **TypeScript**, with **Handlebars** pages
- **SQLite** with **Prisma**
- **BullMQ** and **Redis** for the video queue
- **ElevenLabs** for the narration
- **FFmpeg** for cutting, mixing and captions

## Running it

You need Node.js 20.19 or newer, Redis and an [ElevenLabs](https://elevenlabs.io) API key. FFmpeg comes with the libraries.

1. Copy `.env.example` to `.env` and set `ELEVENLABS_API_KEY`. Change `REDIS_URL` if Redis isn't on your computer.
2. Install the libraries, create the database and start the app:

   ```bash
   npm install
   npx prisma migrate deploy
   npx prisma generate
   npm run start:dev
   ```

The app opens at http://localhost:3000.

To use background videos from YouTube, you also need [yt-dlp](https://github.com/yt-dlp/yt-dlp) in `C:\Packages\yt-dlp\bin`. The path is set in `src/common/services/youtube/youtube.service.ts`. Videos from your computer work without it.

The settings, API, database and code structure are in [`docs/reference.md`](docs/reference.md).

## Sample stories

The database comes with a few stories for testing. The personal ones are public, anonymous posts from Reddit, so none of them are about me.

## License

[MIT](LICENSE)
