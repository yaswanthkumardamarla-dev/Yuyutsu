# Yuyutsu Privacy Policy

**Effective date:** July 23, 2026

Yuyutsu is designed to process email text locally on the user's device. Yuyutsu does not operate a backend server and does not send email content to the developer or to an external AI service.

## Information Yuyutsu accesses

When the user opens an email in Gmail, Yuyutsu can access the following information visible on that page:

- Email subject
- Sender name and email address
- Visible email conversation text

This access is used only to generate the reply requested by the user.

## Information stored locally

Yuyutsu stores the following information in Chrome's extension storage on the user's device:

- Relationship, tone, and length preferences
- The temporary selected-message or conversation-history scope
- A customizable email signature intentionally provided by the user
- Writing samples intentionally provided by the user
- The editable writing-style profile created from those samples
- High-rated generated replies used as preferred style examples
- Feedback notes describing writing patterns to avoid

Temporary generated drafts and their ratings can be stored in Chrome session storage so separate Gmail tabs retain separate drafts. Chrome clears session storage when the browser session ends.

Yuyutsu does not persist the incoming Gmail message body.

## On-device processing

Reply generation and writing-profile analysis use Chrome's built-in language model. Chrome manages the model installation. Yuyutsu does not transmit the prompt or generated response to the developer or an external AI provider.

## Data sharing and sale

Yuyutsu does not:

- Sell user data
- Share user data with advertisers or data brokers
- Use email content for advertising
- Use analytics or tracking SDKs
- Allow the developer or another person to read user emails
- Use user data to train a shared model

## Permissions

Yuyutsu requests access only to `https://mail.google.com/*` so it can read the email currently visible in Gmail and show the minimized launcher. It requests the Side Panel permission to display the assistant next to Gmail and the Storage permission to save user preferences locally.

Yuyutsu does not request Gmail API access, Google OAuth scopes, browser history, cookies, or access to non-Gmail websites.

## Data deletion

Users can delete writing samples, style profiles, feedback, settings, and temporary drafts using **Settings → Delete all saved Yuyutsu data**. Removing the extension also removes its locally stored extension data.

## Changes

If this policy changes, the effective date above will be updated and the revised policy will be made available with the extension and on its public privacy-policy page.

## Contact

For privacy questions, open an issue in the [Yuyutsu GitHub repository](https://github.com/yaswanthkumardamarla-dev/Yuyutsu/issues).
