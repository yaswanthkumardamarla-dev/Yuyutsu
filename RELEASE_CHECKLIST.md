# Yuyutsu 0.4.0 — Chrome Web Store Release Checklist

## Release package

- Upload `dist/yuyutsu-0.4.0.zip`.
- Confirm the dashboard reads version `0.4.0`.
- Use **Productivity** as the category and **English** as the primary language.
- Choose **Public** visibility when the listing is ready.

## Store listing

- Name: **Yuyutsu**
- Summary: **Draft personalized Gmail replies with private AI that runs directly in Chrome.**
- Paste the detailed description from `STORE_LISTING.md`.
- Upload `store-assets/screenshot-gmail-reply-1280x800.png`.
- Upload `store-assets/promo-small-440x280.png`.
- Use `icons/icon-128.png` as the store icon if the dashboard requests it separately.
- Select a verified support email in the developer account.

## Privacy practices

- Single purpose: **Yuyutsu generates user-reviewed Gmail reply drafts from the email currently visible in the active tab.**
- `sidePanel`: **Displays Yuyutsu beside Gmail and lets the user minimize and restore the assistant.**
- `storage`: **Stores the user's privacy choice, writing preferences, style profile, feedback, and temporary per-tab drafts locally in Chrome.**
- Host access: **Reads the subject, sender, and opened conversation from the Gmail email selected by the user and displays the restore launcher after minimizing. It does not access other websites.**
- Remote code: **No, I am not using remote code.**
- Data types: **Personally identifiable information**, **Personal communications**, **Website content**, and **User-generated content**.
- Data use: **App functionality** only.
- Certify every Limited Use statement.
- Privacy policy: `https://github.com/yaswanthkumardamarla-dev/Yuyutsu/blob/main/PRIVACY.md`

## Reviewer instructions

1. Install on Chrome 141 or newer and open Gmail.
2. Open any Gmail conversation and launch Yuyutsu from the toolbar.
3. Accept the first-run privacy disclosure.
4. Select an opened email from the **Reply to** control.
5. Select **This email only** or **Opened emails (up to 5)**.
6. Select **Reply like me**. The device must support Chrome's built-in Prompt API; Chrome may download its local model on first use.
7. Review, copy, or regenerate the draft. Yuyutsu never sends it automatically.

No login, test account, external API key, or payment is required. If the review device does not support Chrome's built-in AI, the extension displays a clear unavailable-model message; this is expected device behavior.

## Final manual acceptance

- Complete every item in `TESTING.md` on the exact unpacked `0.4.0` files.
- Confirm the first-run disclosure appears before Gmail content is processed.
- Confirm all emails in a collapsed four-email thread appear in the picker.
- Confirm selecting emails 2, 3, and 4 changes the selected preview and reply target.
- Confirm Opened emails includes all four when the thread contains four emails.
- Confirm Cancel forgets the current context and Delete all data restores the consent screen.
- Confirm two Gmail tabs preserve separate temporary drafts.
- Confirm minimize and restore succeeds at least three consecutive times.
- Confirm no extension errors appear in `chrome://extensions`.

## Submission choice

For the safest first release, select **deferred publishing** when submitting for review. After approval, perform one final install from the approved Store package, then publish it manually.
