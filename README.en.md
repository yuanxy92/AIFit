<p align="center">
  <img src="docs/assets/icon.png" width="88" height="88" alt="AIFit icon" />
</p>

<h1 align="center">AIFit</h1>

<p align="center"><strong>Your data stays in your own GitHub. Your analysis uses your own LLM API.</strong></p>

<p align="center">
  Fully open source · Lightweight · AI-native<br />
  Drop in a screenshot, voice note or text — it gets logged
</p>

<p align="center">
  <a href="https://github.com/yuanxy92/AIFit/releases"><img src="https://img.shields.io/github/v/release/yuanxy92/AIFit?color=466d89&label=release" alt="GitHub release" /></a>
  <img src="https://img.shields.io/badge/AI-Native-5f9275" alt="AI Native" />
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20macOS%20%7C%20Web-466d89" alt="Supported platforms" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-f5c451" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://aifit.xiaoyunyuan.net"><strong>Website</strong></a> ·
  <a href="https://aifit.xiaoyunyuan.net/#start"><strong>Quick start</strong></a> ·
  <a href="https://github.com/yuanxy92/AIFit/releases/latest"><strong>Download</strong></a> ·
  <a href="CHANGELOG.md"><strong>Changelog</strong></a>
</p>

<p align="center"><strong>English</strong> · <a href="README.md">简体中文</a></p>

---

<p align="center">
  <img src="docs/assets/guide-record.png?v=156" width="260" alt="AIFit log screen" />
  &nbsp;&nbsp;
  <img src="docs/assets/guide-ai.png?v=156" width="260" alt="AIFit model settings" />
  &nbsp;&nbsp;
  <img src="docs/assets/guide-sync.png?v=156" width="260" alt="AIFit GitHub sync settings" />
</p>

<p align="center"><sub>Log training · Configure AI parsing · Sync to your own private GitHub repository</sub></p>

> Models keep shipping new versions. Your body should upgrade too.  
> Leave a stronger body for the next, even stronger model.

AIFit is a **fully open-source, lightweight, AI-native** personal training log. It does not lock you into a platform: training data is stored locally by default and synced to your own private GitHub repository; AI features are not tied to an official account or service and use the LLM API you configure yourself.

Send a screenshot, say a sentence or write a short training note, and AI turns it into structured training records, statistics and coaching suggestions for you to review and save.

**Current version: v1.5.6** · [View changes](CHANGELOG.md) · [Download for Android / macOS](https://github.com/yuanxy92/AIFit/releases/latest)

## Why AIFit

| | |
| :--- | :--- |
| **🗂 Your data in your GitHub**<br>Stored locally and synced as daily JSON and images to your own private repository. Supports backup export and snapshot restore, with no platform lock-in. | **🔑 Your own LLM API**<br>OpenAI-compatible. You choose the model and API key; the key stays on your device, and parsing, analysis and coach chats all use your model. |
| **📸 Screenshot / voice / text input**<br>Drop in a workout screenshot, say a voice note or type a sentence. AI recognizes and structures it into editable records. | **🪶 Fully open source, lightweight**<br>MIT licensed, native HTML/CSS/JavaScript frontend for browser, Android and macOS, with no official account required. |

## What it does

| | |
| :--- | :--- |
| **🤖 AI-native logging**<br>Screenshots, voice and text become strength sets, cardio metrics, body weight/body fat and notes; edit every parsed field before saving. | **📊 Stats and trends**<br>Training volume, weekly frequency, pace/heart rate, cadence, estimated 1RM, PRs, exercise trends, weight/body fat, phase analysis and training distribution. |
| **📝 AI weekly / monthly reports**<br>Generate a Markdown review for the week or month and push it directly to <code>data/reports/</code> in your GitHub repository. | **🧩 Optional widgets**<br>Add focused widgets from Settings. The built-in Half-Marathon Running widget estimates half-marathon time, pace zones and heart-rate zones, plus a race plan and prediction trend; disabled widgets take no space. |
| **🧠 AI coach**<br>Use your own model for parsing, screenshot recognition, stats interpretation, free-form questions, record/snapshot Q&A, AI suggestions and pre-workout prescriptions. Multi-step changes are collected for confirmation; tool calls can be expanded and linked back to source records. | **🔄 Sync and safety**<br>Daily JSON and images sync to your private GitHub repository with merge retries, sync diagnostics, trash, snapshot restore and backup export. |

## Get started in three steps

1. **Log training**  
   Send a workout screenshot, say a voice note or type your training. AI turns it into editable structured records; review and save.
2. **Configure AI**  
   Use an OpenAI-compatible model service for parsing, screenshot recognition, suggestions, prescriptions and coach chat. The API key stays on your device.
3. **Sync across devices**  
   Sync date-based JSON files and images to your private GitHub repository; phone and computer stay aligned through pull and commit.

See the [website quick start](https://aifit.xiaoyunyuan.net/#start) for screenshots and setup steps.

<details>
<summary><strong>Full feature list</strong></summary>

<br />

- **Training log**: strength sets/reps, cardio distance/duration/pace/heart rate/cadence/splits, weight/body fat, notes and original text; supports screenshots, voice, text, manual editing, same-day merging and later AI cleanup for pending records.
- **Search and calendar**: persistent search, strength/cardio/body/image filters, date range, hit highlighting and progressive loading; a compact 12-week training calendar on the Stats tab with a day summary on tap.
- **Stats and trends**: Overview, Cardio, Strength and Body tabs covering training volume, weekly frequency, pace/heart rate, cadence, estimated 1RM, PRs, exercise trends, weight/body fat, phase analysis and training distribution.
- **AI assistance**: local stats summaries and AI interpretation, custom questions, record/snapshot Q&A, AI coach chat, AI suggestions and pre-workout prescriptions using your OpenAI-compatible model. The coach can batch pending changes for confirm/cancel/undo, expand tool-call history and jump to source records; the Stats tab includes a local recovery/load dashboard (7-day/28-day acute:chronic ratio, recent two-day muscle-group sets, running split pace/heart-rate drift).
- **Reviews and widgets**: generate AI weekly/monthly reports and commit them to <code>data/reports/YYYY-Www.md</code> or <code>YYYY-MM.md</code>; widgets use a small registry (<code>app/js/widgets.js</code>) and can be enabled or removed in Settings. The Half-Marathon Running widget combines multiple 3 km+ runs from the last 90 days to estimate half-marathon time, pace and heart-rate zones, with an 8-week trend, 5 km / 10 km best efforts, a race-date training plan and a read-only Agent tool <code>get_running_focus</code>.
- **Sync and data safety**: daily JSON and image GitHub sync, pre-push merge and conflict retry, sync diagnostics, delete trash, short-term undo, automatic snapshot restore, JSON backup import/export and Markdown/CSV export.
- **Cross-platform**: fully open source, native HTML/CSS/JavaScript frontend for browser, Android and macOS (Tauri); dark/light/system themes and a random workout splash screen on cold start.
- **Auto-update**: macOS downloads a signed update through Tauri updater and restarts; Android downloads the APK in-app, verifies SHA-256 and opens the system installer. Startup checks at most once per day; Settings also has a manual check.

</details>

## Install and run

**Direct install**: download the Android APK or macOS (Apple Silicon) DMG from [GitHub Releases](https://github.com/yuanxy92/AIFit/releases/latest). The public build ships without personal training data and starts empty.

**In-app updates**: 1.1.0 and later check once per day on startup; Settings → About → App update also checks manually, downloads and installs. On macOS the first launch may still show a Gatekeeper prompt, and Android needs unknown-source permission for the first install; later updates happen in-app. See [auto-update notes](docs/AUTO_UPDATE.md).

**Run in a browser**: install dependencies and build the `nanoharness` runtime used by the AI coach first (bundling only, no upstream changes; rerun after dependency updates):

```bash
npm install
npm run agent:build
cd app
python3 serve.py
```

**Desktop (Tauri)**:

```bash
npm install
npm run desktop:dev
```

**Tests**:

```bash
npm test
```

## Data and privacy

- Training data and screenshots stay on your device by default and can sync to your own private GitHub repository, with no AIFit account or server.
- AI features use the LLM API you configure; API keys stay in local settings. Remove sensitive values before sharing exported config files.
- Use a private repository and a least-privilege token for GitHub sync.
- Export a backup or confirm sync before clearing app data, uninstalling or changing signing keys.

## Development and reuse

The development process and engineering lessons are captured as reusable Skills:

- [`skills/local-first-ai-app/SKILL.md`](skills/local-first-ai-app/SKILL.md): covers the local-first architecture, AI and sync boundaries, phase gates, release workflow, and open-source distribution checklist, and can serve as a starting point for other local-data apps with bring-your-own LLM APIs and GitHub sync.
- [`skills/bilibili-draft-box/SKILL.md`](skills/bilibili-draft-box/SKILL.md): Bilibili Creator Center draft-box upload tooling for chunked video upload, 16:9 / 4:3 covers, title, description, tags, category and creation statement, plus API notes for article drafts; creates drafts only and never publishes automatically.

## Contributing and feedback

Use [GitHub Issues](https://github.com/yuanxy92/AIFit/issues) for bug reports and suggestions. Remove personal training data, API keys and GitHub tokens from logs, screenshots and config before posting.

## License

This project is open source under the [MIT License](LICENSE). The AI coach tool loop uses [nanoharness](https://github.com/buildwithnikhil/nanoharness) (MIT License) as a dependency and bundles a browser runtime at build time. Built-in dark and light palettes are inspired by public palettes from [Tokyo Night](https://github.com/folke/tokyonight.nvim), [Catppuccin](https://catppuccin.com/palette/), [Nord](https://www.nordtheme.com/), [Dracula](https://draculatheme.com/), [Rosé Pine](https://rosepinetheme.com/), [Kanagawa](https://github.com/rebelot/kanagawa.nvim), [Gruvbox](https://github.com/morhetz/gruvbox) and [Everforest](https://github.com/sainnhe/everforest).

---

<p align="center">
  <a href="https://aifit.xiaoyunyuan.net">Website</a> ·
  <a href="https://github.com/yuanxy92/AIFit/releases">Download</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/yuanxy92/AIFit/issues">Issues</a>
</p>

<p align="center"><sub>Models keep shipping new versions. Your body should upgrade too.</sub></p>
