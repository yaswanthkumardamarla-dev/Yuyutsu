# Chrome Web Store Listing Draft

## Name

Yuyutsu

## Short description

Draft personalized Gmail replies with private AI that runs directly in Chrome.

## Detailed description

Yuyutsu helps you reply to Gmail emails in your own writing style without connecting your inbox to an external AI service.

Open an email, click Yuyutsu, and generate a personalized reply beside Gmail. Copy the result when it is ready or regenerate another version. You always review the response and send it yourself.

Before accessing Gmail content, Yuyutsu shows a clear first-run notice and waits for your agreement. It reads only the subject, sender, and opened email text needed for the reply feature.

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

## Privacy practices dashboard answers

- Data types handled: Personally identifiable information, Personal communications, Website content, and User-generated content.
- Data use: App functionality only.
- Data sale or transfer: No.
- Advertising, creditworthiness, or lending use: No.
- Human access to user data: No.
- Remote code: No. All executable code is included in the extension package.
- Limited Use certification: Certify all statements.
- Privacy policy URL: `https://github.com/yaswanthkumardamarla-dev/Yuyutsu/blob/main/PRIVACY.md`

## Required publication assets

- 128×128 extension icon — included
- 1280×800 screenshot — `store-assets/screenshot-gmail-reply-1280x800.png`
- 440×280 small promotional tile — `store-assets/promo-small-440x280.png`
- Public privacy-policy URL — use the public GitHub policy link above
- Verified support email — select the verified address in the developer dashboard (account action required)
- Store category — Productivity
- Language — English
