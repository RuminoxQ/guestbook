/* "The Call" style: the hosts ring the guest, who answers, dials a question and talks after the beep.
   This file holds its colours, wording in three languages, the rotary dial and the greeting storage.
   Recording, sounds, uploads and QR copies are shared with the other styles (app.js). */
(() => {
  'use strict';
  const D = 740, C = D / 2, R = 287, HOLE = 47, INNER = 212;
  const ANGLE = { 1: 60, 2: 90, 3: 120, 4: 150, 5: 180, 6: 210, 7: 240, 8: 270, 9: 300, 0: 330 };
  const ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  const at = (d) => { const a = ANGLE[d] * Math.PI / 180; return [C + R * Math.cos(a), C - R * Math.sin(a)]; };
  const ring = (x, y, r) => 'M' + (x - r).toFixed(1) + ' ' + y.toFixed(1) + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0z';
  const pct = (v) => (v / D * 100).toFixed(3) + '%';

  function buildDial(el, onDial) {
    const plate = ring(C, C, 362) + ring(C, C, INNER) + ORDER.map((d) => ring(...at(d), HOLE)).join('');
    el.innerHTML = '<div class="dial-pulse" aria-hidden="true"></div><div class="dial-rim" aria-hidden="true"></div><div class="dial-base" aria-hidden="true"></div>'
      + ORDER.map((d) => { const [x, y] = at(d); return '<button type="button" class="hole" data-digit="' + d + '" style="left:' + pct(x - 50) + ';top:' + pct(y - 50) + '">' + d + '</button>'; }).join('')
      + '<svg class="dial-plate" viewBox="0 0 740 740" aria-hidden="true"><path fill-rule="evenodd" d="' + plate + '"/></svg>'
      + '<svg class="dial-stop" viewBox="0 0 740 740" aria-hidden="true"><path d="M722 392l-116-12c-14-1-14-20 0-21l118 4z"/></svg>';
    el.addEventListener('click', (e) => { const b = e.target.closest('.hole'); if (b) onDial(b.dataset.digit); });
  }

  const en = {
    head: (c, many) => c + (many ? ' are' : ' is') + ' calling you',
    sub: 'Tap Answer, then leave a video message.', subPhone: 'Pick up the phone and tap Answer, then leave a video message.', answer: 'Answer',
    remoteTitle: 'Not near the phone?', remoteText: 'Scan to call in from yours', share: (a) => 'Your message goes to ' + a + '. It is deleted from the cloud after 24 hours.',
    greetTitle: 'You’re connected', greetSub: 'Listen to the message first, then it’s your turn.', skip: 'Skip to my turn',
    dialTitle: 'Dial a question', dialSolo: 'Dial 0 when you’re ready', dialHint: 'Check you’re in the picture, then tap a number.', any: 'Say anything you like',
    qs: ['Your best memory together', 'Your best advice', 'How did you first meet?', 'Something funny that happened', 'A wish for the future', 'Sing one line of a song'],
    speak: 'Speak after the beep', beep: 'Beep!', back: 'Choose another question', cancel: 'Cancel',
    online: 'You’re on the line', left: (t) => t + ' left', warn: (n) => n === 1 ? '1 second left' : n + ' seconds left, time to wrap up', hangup: 'Hang up to finish',
    review: 'Happy with your call?', reviewLead: 'Tap the dial to play it back.', name: 'Who was calling?', namePh: 'Your name (optional)',
    consent: 'You can show my call at the event or online', consentHint: (a) => 'Otherwise only ' + a + ' will see it.', send: 'Send my call', again: 'Record again', discard: 'Delete it',
    saved: 'Your call is saved', savedLead: 'Scan the dial with your phone to keep a copy. The link works for 24 hours.', done: 'Done', backIn: (n) => 'Back to the start in ' + n + (n === 1 ? ' second' : ' seconds'),
    upDone: 'Sent', upDoneX: (a) => 'Your call has reached ' + a + '.', up: (p) => 'Sending… ' + p + '%', upX: 'You can scan the code already. It opens once sending finishes.',
    upWait: 'Saved safely on this device', upWaitX: 'No Wi-Fi right now. It sends by itself when the connection is back, and your QR code will work then.', upFail: 'Saved on this device', upFailX: 'It could not be sent yet. Staff can still save it for you.',
    play: 'Play your message', pause: 'Pause', retry: 'Try again', busy: 'Connecting to your camera and microphone…', errs: null, hosts: 'the organisers',
  };
  const ms = {
    head: (c) => c + ' sedang menelefon anda',
    sub: 'Tekan Jawab, kemudian tinggalkan mesej video.', subPhone: 'Angkat telefon dan tekan Jawab, kemudian tinggalkan mesej video.', answer: 'Jawab',
    remoteTitle: 'Jauh dari telefon ini?', remoteText: 'Imbas untuk menelefon dari telefon anda', share: (a) => 'Mesej anda dihantar kepada ' + a + '. Ia dipadam dari storan awan selepas 24 jam.',
    greetTitle: 'Anda telah disambungkan', greetSub: 'Dengar mesej ini dahulu, kemudian giliran anda.', skip: 'Terus ke giliran saya',
    dialTitle: 'Dail satu soalan', dialSolo: 'Dail 0 apabila sedia', dialHint: 'Pastikan anda kelihatan dalam gambar, kemudian tekan satu nombor.', any: 'Cakap apa sahaja',
    qs: ['Kenangan terbaik bersama', 'Nasihat terbaik anda', 'Bagaimana mula-mula berkenalan?', 'Satu kisah yang lucu', 'Harapan untuk masa depan', 'Nyanyikan sebaris lagu'],
    speak: 'Bercakap selepas bunyi bip', beep: 'Bip!', back: 'Pilih soalan lain', cancel: 'Batal',
    online: 'Anda di talian', left: (t) => 'Tinggal ' + t, warn: (n) => 'Tinggal ' + n + ' saat lagi', hangup: 'Letak telefon untuk tamat',
    review: 'Puas hati dengan panggilan anda?', reviewLead: 'Tekan dail untuk memainkannya semula.', name: 'Siapa yang menelefon?', namePh: 'Nama anda (pilihan)',
    consent: 'Panggilan saya boleh ditayangkan di majlis atau dalam talian', consentHint: (a) => 'Jika tidak, hanya ' + a + ' akan menontonnya.', send: 'Hantar panggilan saya', again: 'Rakam semula', discard: 'Padam',
    saved: 'Panggilan anda disimpan', savedLead: 'Imbas dail dengan telefon anda untuk menyimpan salinan. Pautan sah selama 24 jam.', done: 'Selesai', backIn: (n) => 'Kembali ke mula dalam ' + n + ' saat',
    upDone: 'Dihantar', upDoneX: (a) => 'Panggilan anda telah sampai kepada ' + a + '.', up: (p) => 'Menghantar… ' + p + '%', upX: 'Anda boleh imbas kod sekarang. Ia akan dibuka selepas penghantaran selesai.',
    upWait: 'Disimpan dengan selamat pada peranti ini', upWaitX: 'Tiada Wi-Fi buat masa ini. Ia akan dihantar sendiri apabila sambungan pulih, dan kod QR anda akan berfungsi ketika itu.', upFail: 'Disimpan pada peranti ini', upFailX: 'Ia belum dapat dihantar. Petugas masih boleh menyimpannya untuk anda.',
    play: 'Mainkan mesej anda', pause: 'Jeda', retry: 'Cuba lagi', busy: 'Menyambung ke kamera dan mikrofon…', hosts: 'penganjur',
    errs: { denied: ['Kamera atau mikrofon disekat', 'Benarkan kamera dan mikrofon dalam tetapan pelayar, kemudian cuba lagi.'], nodevice: ['Tiada kamera atau mikrofon', 'Kamera dan mikrofon diperlukan. Sila minta bantuan petugas.'], inuse: ['Peranti sedang digunakan', 'Aplikasi lain sedang menggunakan kamera atau mikrofon.'], other: ['Tidak dapat bermula', 'Cuba lagi atau minta bantuan petugas.'] },
  };
  const zh = {
    head: (c) => c + ' 来电',
    sub: '点按“接听”，留下一段视频留言。', subPhone: '拿起电话并点按“接听”，留下一段视频留言。', answer: '接听',
    remoteTitle: '不在电话旁边？', remoteText: '扫码用您的手机拨入', share: (a) => '您的留言会发送给' + a + '，24 小时后从云端删除。',
    greetTitle: '已接通', greetSub: '请先听一段留言，然后轮到您。', skip: '直接开始留言',
    dialTitle: '拨一个号码选题', dialSolo: '准备好后请拨 0', dialHint: '请确认您在画面中，然后点按一个数字。', any: '说什么都可以',
    qs: ['你们最美好的回忆', '您最好的建议', '你们是怎么认识的？', '一件有趣的事', '对未来的祝福', '唱一句歌'],
    speak: '请在提示音后说话', beep: '哔！', back: '换一个问题', cancel: '取消',
    online: '通话中', left: (t) => '剩余 ' + t, warn: (n) => '还剩 ' + n + ' 秒', hangup: '挂断并结束',
    review: '对这段留言满意吗？', reviewLead: '点按拨号盘中央即可回放。', name: '您是哪一位？', namePh: '您的姓名（选填）',
    consent: '可以在活动现场或网上播放我的留言', consentHint: (a) => '否则只有' + a + '能看到。', send: '发送留言', again: '重新录制', discard: '删除',
    saved: '留言已保存', savedLead: '用手机扫描拨号盘中央的二维码保存一份。链接 24 小时内有效。', done: '完成', backIn: (n) => n + ' 秒后返回首页',
    upDone: '已发送', upDoneX: (a) => a + '已收到您的留言。', up: (p) => '正在发送… ' + p + '%', upX: '现在就可以扫码，发送完成后即可打开。',
    upWait: '已安全保存在本设备', upWaitX: '目前没有 Wi-Fi。恢复连接后会自动发送，届时二维码即可使用。', upFail: '已保存在本设备', upFailX: '暂时无法发送，工作人员仍可为您保存。',
    play: '播放留言', pause: '暂停', retry: '重试', busy: '正在连接摄像头和麦克风…', hosts: '主办方',
    errs: { denied: ['摄像头或麦克风被阻止', '请在浏览器设置中允许使用摄像头和麦克风，然后重试。'], nodevice: ['找不到摄像头或麦克风', '需要摄像头和麦克风，请联系工作人员。'], inuse: ['设备正被占用', '另一个应用正在使用摄像头或麦克风。'], other: ['无法启动', '请重试或联系工作人员。'] },
  };

  // The greeting (video or photo) chosen in the staff panel is kept on this device only.
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('guestbook-greeting', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const run = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }); };
  const greeting = { get: () => run('readonly', (s) => s.get('greeting')), set: (blob) => run('readwrite', (s) => s.put(blob, 'greeting')), clear: () => run('readwrite', (s) => s.delete('greeting')) };

  window.GUESTBOOK_CALL = {
    ORDER, buildDial, greeting,
    turn: (d) => ANGLE[d] - 14, // clockwise degrees that bring a hole to the finger stop
    many: (c) => /&|,|\+|\s(and|dan)\s/.test(c) || /^the .*s$/i.test(c),
    colours: { jade: { label: 'Jade', key: '#F4BC3A', shell: 'rgba(10,59,54,0.92)' }, tomato: { label: 'Tomato', key: '#FFD24A', shell: 'rgba(116,24,10,0.92)' }, midnight: { label: 'Midnight', key: '#7FD6F5', shell: 'rgba(12,23,53,0.92)' } },
    strings: { en, ms, zh }, langs: { en: 'English', ms: 'Bahasa Melayu', zh: '中文' },
  };
})();
