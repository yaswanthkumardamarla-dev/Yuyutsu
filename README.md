# Yuyutsu — Reply Like Me

Yuyutsu is a privacy-first Chrome extension that drafts Gmail replies in the user's writing style. It reads only the email currently visible in the active Gmail tab and generates the response with Chrome's built-in language model.

No Gmail OAuth connection, external AI service, account, analytics, or backend is required.

## Features

- Reads the subject, sender, and selected email from the active Gmail conversation.
- Shows a first-run privacy disclosure and does not read Gmail content until the user explicitly agrees.
- Provides a compact email picker for choosing Email 2, 3, or any other opened email in a Gmail thread.
- Tracks clicks between opened emails as a shortcut and previews the selected email in the panel.
- Defaults every reply to Selected email so unrelated expanded emails are excluded.
- Loads Opened email history for the selected reply target plus all opened emails, up to five total, with an exact included-email status.
- Keeps generated drafts and feedback separate when multiple Gmail tabs are open.
- Generates replies with Chrome's on-device Prompt API.
- Stops an in-progress local generation when the selected tab or email context changes.
- Builds an editable style profile from user-provided writing samples.
- Stores settings, samples, profile, and feedback only in Chrome local storage.
- Provides colorful quick controls for relationship, tone, and length directly on the reply screen.
- Keeps only the writing profile and one optional, unnamed email signature inside Personalization.
- Provides Copy and Regenerate actions for each draft.
- Uses a compact control bar without repeating the Chrome side-panel title.
- Collects a five-point rating and optional note inside Feedback.
- Minimizes to a reusable Yuyutsu launcher inside Gmail, restores on the original click gesture, and reloads the tab's saved draft.
- Cancel clears only the selected email context and temporary draft; opening another email in the chain resumes automatically.
- The cleared screen provides a Use current email action to reinitialize the same email.
- Never sends email automatically.
- Safely stops stale Gmail observers when the unpacked extension is reloaded.

## Technology

- Chrome Extension Manifest V3
- Chrome Side Panel API
- Chrome Prompt API and Gemini Nano
- Chrome Storage API (`storage.local` and `storage.session`)
- Gmail content script with DOM observation
- Plain HTML, CSS, and modern JavaScript modules
- Zero runtime dependencies and no build framework

## Architecture

```text
Active Gmail tab
    │
    ├── gmail-content.js
    │     Reads visible subject, sender, and email body
    │
    ├── background.js
    │     Coordinates active tabs, panel state, and launcher behavior
    │
    └── sidepanel.html / sidepanel.js
          ├── prompt-engine.js → fresh local AI session per generation
          ├── context-scope.js → safe selected-email or opened-email scope
          ├── storage.local → preferences and writing profile
          └── storage.session → temporary draft state per Gmail tab
```

Email content is held in memory while the panel is being used. It is not written to persistent storage. Temporary generated drafts are stored in `storage.session` so each tab keeps its draft when the user switches tabs; Chrome clears this storage when the browser session ends.

## Local installation

1. Use Chrome 141 or newer on a supported desktop computer.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose this `Yuyutsu` folder.
6. Open Gmail, open an email, and click the Yuyutsu toolbar icon.

The first generation may require Chrome to download its built-in model. Chrome controls model eligibility and download availability.

## Local AI requirements

Chrome's built-in language model is available only on supported desktop hardware. Chrome currently requires a supported operating system, sufficient memory or GPU capacity, and sufficient free disk space. If the model is unavailable, Yuyutsu shows an explanation and does not fall back to a cloud service.

## Development

Yuyutsu has no runtime dependencies.

```bash
npm run check
npm test
npm run package
```

`npm test` runs the pure-function regression suite. `npm run check` validates the manifest, required assets, JavaScript syntax, content-script order, and the absence of external network calls. `npm run package` runs both gates and creates the Chrome Web Store ZIP in `dist/`.

## Privacy

See [PRIVACY.md](PRIVACY.md) for details about local processing, storage, permissions, and data deletion.

## Known limitations

- Gmail does not provide a stable public DOM contract, so Gmail interface changes can require selector updates.
- The current Prompt API configuration generates English responses.
- Availability and output quality depend on Chrome's built-in model and the user's device.
- Yuyutsu deliberately does not send, label, archive, or modify email.

## License

Released under the [MIT License](LICENSE).
