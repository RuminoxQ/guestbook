# Moments — the event video guestbook

A browser-based **video guestbook** for any kind of event — conferences, parties, weddings. Guests record a short video message (camera + microphone) on a kiosk, tablet or laptop, or on their own phone by scanning a QR code.

**Event types (themes):** `corporate` (clean, logo lower third, feedback questions), `party` (bright and playful, sticker banner, fun questions), `wedding` (warm and elegant, names and date), `custom` (neutral). Each sets the look, wording, question cards and what is saved into every video.

- **Guestbook:** `https://ruminoxq.github.io/guestbook/`
- **Remote guests (own phone):** `https://ruminoxq.github.io/guestbook/?remote=1` (the QR code on the start screen)
- **Host gallery:** `https://ruminoxq.github.io/guestbook/gallery.html`
- **Storage:** Cloudinary (`whgs8x00`, preset `guestbook_kiosk`). Every upload is **deleted automatically 24 hours after upload** by `.github/workflows/cloudinary-cleanup.yml`.


## The Call style

Pick **The Call** in **Staff panel → Event type** (saved on that device), or set `theme: 'call'` in `config.js` for every device. The hosts ring the guest: Answer → greeting → dial a question → beep → record → check → QR copy. Sounds, uploads, the offline queue and the 24-hour delete are the same as in the other styles.

- **Staff panel → The Call:** who is calling, telephone colour (jade, tomato, midnight), first language (English, Bahasa Melayu, Chinese), an optional ring sound, and the greeting video or photo.
- The greeting chosen in the staff panel stays on that device. To use one everywhere, including guests' phones, upload it to `assets/` and set `call.greetingUrl` in `config.js`.
- Built-in questions appear in all three languages. Questions you type yourself (the first 9 are used, one per dial number) are shown as written.
- The code and wording live in `call.js`.

## Before the event

1. Edit **`config.js`** on GitHub: `theme`, event name, who messages are for (`audience`), subtitle, date, brand colour, optional `logoUrl` and questions. These apply to every device, including guests’ phones. (Staff can also change them per device in **Staff panel → Event type / Event details / Branding**; a logo uploaded there stays on that device only.)
2. On each guestbook device, open the guestbook, tap **Record video & audio** once and choose **Allow** for the camera and microphone. In Chrome/Edge also set Camera and Microphone to **Allow** in the site settings; on iPad, Settings → Apps → Safari → Camera / Microphone → Allow.
3. Open the **Staff panel**: tap the **gear button** (top right of the controls) — or press and hold the top-left corner for 3 seconds — then enter the PIN (default `2580` — change it straight away under Kiosk & security; each device keeps its own PIN).
4. In the Staff panel, run the **Device check** (camera, microphone, speaker, storage, internet, test upload).

## During the event

- Messages are saved on the device first and uploaded in the background. If the Wi-Fi drops, they wait and upload when it’s back. The Staff panel shows how many are waiting and lets you save any file directly.
- After saving, guests get a QR code to watch or download their own copy for 24 hours.

## After the event

Open the **host gallery**, enter the gallery code (the part after `guestbook-` in the tag on the Cloudinary upload preset; keep it in a password manager) and use **Download all (.zip)** **within 24 hours**.

## Using a DSLR, external webcam or separate microphone

iPads with USB-C (iPadOS 17 or later) can use a USB webcam or an HDMI capture card (DSLR → HDMI → capture card → USB-C hub with power pass-through → iPad). Open **Staff panel → Camera & microphone**, choose the camera and microphone once, and the device remembers them. If a remembered device is unplugged, the guestbook falls back to the default and switches back when it is plugged in again. Bluetooth microphones (for example a Bluetooth handset) depend on Safari support — test with **Device check** before the event.

Using a handset or phone? **Staff panel → Recording → “Pick up the phone” before the message** shows a “Pick up the phone” screen after guests press Start recording, so they hear “please leave your message after the beep” through the handset. Choose **Until they tap** (guests tap “I’m holding the phone”), a 3 s or 5 s wait, or **Off**.

## Staff settings (per device)

Event type, event details, logo, brand colour, questions, time limit, time-left reminder, video quality (Saver / Standard / High), host messages, overlay on/off, kiosk mode, idle timeout, thank-you time and PIN. Settings are stored in that device’s browser.

## 24-hour clean-up

Repository secrets `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `GUESTBOOK_TAG` are needed. `GUESTBOOK_TAG` must be a **secret**, not a variable, because it contains the gallery code and the logs here are public. The job is scheduled hourly, but GitHub often runs it only every several hours, so files can stay online well past 24 hours. To test: Actions → **Delete guestbook files after 24 hours** → Run workflow → tick **Only list what would be deleted**.

- GitHub pauses scheduled jobs in a repository with no activity for 60 days. Re-enable it from the Actions tab before your next event.
- Never put the API secret in any web page or commit it to this repository.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `app.js` | The guestbook (kiosk and remote) |
| `gallery.html`, `gallery.js` | Host gallery |
| `copy.html` | Page guests open from their QR code |
| `config.js` | Shared event settings |
| `themes.js` | Event types: wording, colours and question packs |
| `styles.css` | Shared styles |
| `assets/fonts/` | The fonts, stored here so the look doesn't depend on the venue's internet (Open Font License) |
| `assets/audio/` | Host messages: “please leave your message after the beep” and closing |
| `og-image.jpg`, `favicon.png`, `apple-touch-icon.png`, `assets/brand/` | Moments logo and link-preview image |
| `vendor/` | QR code (qrcode-generator, MIT) and zip (JSZip, MIT) libraries |
| `scripts/cleanup.mjs` | The 24-hour clean-up job |
