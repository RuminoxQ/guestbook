// Shared guestbook settings. Every device reads these, including guests' phones that arrive from the QR code.
// Edit this file on GitHub to change them for everyone. Staff can also override them on one device from the
// hidden Staff panel → Event setup (press and hold the top-left corner for 3 seconds).
window.GUESTBOOK_CONFIG = {
  // Cloudinary (no secret keys here — this file is public)
  cloudName: 'whgs8x00',
  uploadPreset: 'guestbook_kiosk',

  // Event type: 'corporate' | 'party' | 'wedding' | 'call' | 'custom'
  theme: 'corporate',

  // Event details shown on screen and saved into each video
  eventName: '[Event name]',        // e.g. "TechSummit 2026", "Mei's 30th", "Mei & Daniel"
  audience: 'the organisers',       // who messages are for: "the team", "Mei", "the couple"
  subtitle: '[Session · Hall A]',   // corporate/custom: second line on the video (session, venue or hashtag)
  eventDate: '',                    // e.g. "12 December 2026"; leave empty to show today's date
  accent: '',                       // brand colour, e.g. "#2459D6"; leave empty for the theme's colour
  logoUrl: '',                      // e.g. "assets/logo.png" after uploading a logo to this repository

  // Leave empty to use the theme's built-in questions, or write your own list
  prompts: [],

  // Only used by the style called "The Call"
  call: {
    caller: '',            // who is ringing, e.g. "Aina & Daniel"; empty = same as audience
    colour: 'jade',        // 'jade' | 'tomato' | 'midnight'
    language: 'en',        // first language: 'en' | 'ms' | 'zh' (guests can switch)
    greetingUrl: '',       // e.g. "assets/greeting.mp4" to use one greeting on every device and phone
  },

  // Defaults for each device. Staff can change these per device in the Staff panel.
  defaults: {
    maxSeconds: 90,        // recording time limit
    pickup: 'tap',         // "Pick up the phone" step before the message: 'off' | 'tap' | 3 | 5 (seconds)
    remindAt: 10,          // seconds before the end to remind guests (0 = off)
    quality: 'standard',   // 'saver' | 'standard' | 'high'
    sounds: true,          // start beep, time-left chime, last-seconds ticks and end tone
    hostMessages: true,    // "please leave your message after the beep" and the closing message
    prompts: true,         // prompt cards during recording
    overlay: true,         // event name / logo saved into videos
    kiosk: true,           // full screen, camera kept on, return to start when idle
    idleSeconds: 90,       // go back to the start after this long with no taps
    thanksSeconds: 25,     // how long the thank-you screen (with its QR code) stays up
    pin: '2580',           // staff PIN — change it in the Staff panel on each device
  },
};
