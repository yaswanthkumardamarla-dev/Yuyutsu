# Chrome Web Store Listing Draft

## Name

Yuyutsu

## Short description

Draft personalized Gmail replies with private AI that runs directly in Chrome.

## Detailed description

Yuyutsu helps you reply to Gmail emails in your own writing style without connecting your inbox to an external AI service.

Open an email, click Yuyutsu, and generate a personalized reply beside Gmail. Copy the result when it is ready or regenerate another version. You always review the response and send it yourself.

### Write in your voice

Paste a few examples of emails you wrote and Yuyutsu creates an editable style profile. Quick relationship, tone, and length controls on the reply screen—plus selected-email or opened-email context, one optional signature, and response feedback—help future drafts better match how you communicate.

### Designed for privacy

- AI generation runs through Chrome's built-in language model.
- No external AI API or Yuyutsu backend.
- No Gmail OAuth connection.
- No automatic sending.
- No advertising or analytics.
- Delete all saved Yuyutsu data from Settings at any time.
- Cancel immediately forgets the current email context and temporary draft.

### Works across Gmail tabs

Yuyutsu follows the active Gmail tab and provides an email picker inside multi-email threads. Each selected email keeps a separately identified temporary draft context, preventing one email from being mixed with another.

### Device compatibility

Chrome's built-in AI is available only on supported desktop devices. Yuyutsu requires Chrome 141 or newer. Model availability and first-time download are managed by Chrome.

## Single purpose

Yuyutsu's single purpose is to generate user-reviewed Gmail reply drafts from the email currently visible in the active tab.

## Permission justifications

### `sidePanel`

Displays Yuyutsu beside Gmail and lets the user minimize and restore the assistant.

### `storage`

Stores user-provided writing preferences, style profile, feedback, and temporary per-tab drafts locally in Chrome.

### Host access: `https://mail.google.com/*`

Reads the subject, sender, and visible conversation from the Gmail email the user opens. It also displays the small Yuyutsu restore button after the side panel is minimized. Yuyutsu does not access other websites.

## Data-use disclosure

Yuyutsu handles website content and personal communications solely to provide its user-facing email-drafting feature. Data is processed locally, is not sold or used for advertising, and is not transferred to the developer or third parties.

## Required publication assets

- 128×128 extension icon — included
- At least one 1280×800 or 640×400 screenshot — capture after final visual testing
- 440×280 small promotional tile — create after the UI is finalized
- Public privacy-policy URL — host `PRIVACY.md` as a webpage
- Verified support email — add to the privacy policy and developer dashboard
- Store category — Productivity
- Language — English
