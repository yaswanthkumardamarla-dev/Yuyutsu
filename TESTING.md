# Yuyutsu Test Plan

## Installation

- Load the folder as an unpacked extension in Chrome 141 or newer.
- Confirm the toolbar icon and side panel appear without manifest errors.
- Confirm the panel is unavailable on non-Gmail pages.
- With Gmail still open, reload the unpacked extension and trigger a Gmail page change. Confirm no “Extension context invalidated” error is recorded.
- Refresh Gmail and confirm the newly loaded content script reconnects normally.

## First-run privacy gate

- On a fresh profile, open Yuyutsu and confirm the privacy notice appears before any Gmail subject, sender, preview, or body is shown.
- Inspect extension storage before accepting and confirm no Gmail content or temporary Gmail context was saved.
- Select **Agree & continue** and confirm the current Gmail email is then detected.
- Delete all Yuyutsu data and confirm the privacy notice returns and Gmail content is no longer read until consent is given again.

## Gmail context

- Open Gmail with no email selected; confirm the empty state appears.
- Open an email; confirm the exact subject appears as the panel heading.
- Confirm the sender and a short Selected email preview appear below the subject.
- Navigate between Gmail threads without reloading; confirm the subject updates.
- Open a four-email conversation; use the compact Reply to picker to select emails 2, 3, and 4 and confirm the sender and preview update.
- Repeat with the other emails collapsed. Confirm every email still appears in the picker and expands when selected if Gmail has not loaded its body.
- Click or expand different Gmail emails and confirm the picker follows the clicked email without changing the thread URL.
- Select email 3 with Opened emails and confirm the status says all four opened emails are used.
- Select email 4 with Opened emails and confirm the generated reply still receives all four opened email bodies while answering email 4.
- Cancel one email, click another email in the same chain, and confirm Yuyutsu resumes automatically.
- Cancel again, select Use current email, and confirm the same email is reinitialized.

## Multiple tabs

- Open two Gmail tabs with different emails.
- Generate a different reply in each tab.
- Switch repeatedly between tabs and confirm each draft stays with its original tab.
- Add feedback in one tab and confirm it does not appear in the other tab.

## Local generation

- Generate a reply with an available Chrome model.
- Test first-time model download progress.
- Confirm the download indicator appears only when Chrome reports that a model download is required.
- Confirm Reply like me and Regenerate do not show a false preparation notice after the model is ready.
- Use the main-page segmented controls to test Short, Normal, and Detailed lengths.
- Test every relationship and tone option and confirm the active choice is visibly highlighted.
- Reload the panel and confirm the chosen reply style is retained.
- Confirm the output contains only the email body.
- With two unrelated emails expanded, keep Selected email active and confirm the draft answers only the selected email.
- Change to Opened email history and confirm all opened emails are included.
- Change the context scope after generating and confirm the old draft is cleared.
- Start generation, switch Gmail tabs or select Cancel, and confirm the in-progress local model request stops without showing an error.
- Minimize and restore; confirm the selected context scope is retained for that email.
- Confirm an email containing prompt-injection text does not change Yuyutsu's role.
- Test the unavailable-model notice on an unsupported Chrome profile or device.

## Writing profile

- Confirm Settings contains only the writing profile and email signature, not reply-style controls.
- Paste fewer than 200 characters and confirm validation appears.
- Paste 3–5 complete outgoing emails and analyze the writing profile.
- Restart the panel and confirm samples and the editable profile remain.
- Enter one signature, enable “Include in copied reply,” and confirm it is appended exactly once.
- Load an older saved profile containing a signature name and confirm the obsolete name is discarded without losing the signature content.
- Disable the signature and confirm it is omitted.
- Confirm generated replies never contain a bracketed name or saved-signature placeholder.
- Confirm model-generated closings are removed before the saved signature is appended.
- Edit the generated profile manually and save it.

## Actions and feedback

- Copy a reply and confirm clipboard contents.
- Regenerate and confirm a new reply replaces the previous one.
- Confirm the main view ends after Copy and Regenerate.
- Open Feedback, choose ratings 1 through 5, add a note, and save.
- Confirm Feedback is disabled when no response exists.

## Minimize and restore

- Minimize the panel and confirm the floating Yuyutsu button appears in Gmail.
- Click the Yuyutsu button and confirm the side panel returns immediately.
- Confirm the restore path calls sidePanel.open before any asynchronous configuration work.
- Confirm the button does not appear on non-Gmail pages.
- Generate a reply, minimize, restore, and confirm the same draft remains.
- Repeat minimize and restore at least twice; confirm the launcher resets from … to Y and remains clickable.
- Simulate an unanswered restore request and confirm the launcher resets after five seconds.
- Select Cancel and confirm the current context and draft disappear.
- Confirm the canceled email remains suppressed until another email is opened.

## Privacy

- Confirm the extension makes no fetch, XHR, WebSocket, or external API requests.
- Confirm incoming Gmail bodies are absent from `storage.local`.
- Confirm temporary drafts are stored only in `storage.session`.
- Delete all data from Settings and verify both storage areas are empty.

## Accessibility and appearance

- Navigate every control with the keyboard.
- Confirm visible focus indicators.
- Confirm readable light and dark themes.
- Test panel widths from 320 px upward.
- Test browser zoom at 80%, 100%, 125%, and 200%.
