'use strict';
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const fonts = require('./fonts');     // DejaVu Sans: fallback, covers Yoruba/Igbo diacritics
const nunito = require('./nunito');   // Nunito (primary font), or null until `npm run font` is run
const logo = require('./logo');       // base64 PNG/JPG, or null

const COMPANY = 'Paralex Logistics Limited';
const LICENSE_NO = '437';
const TAG = 'NIPOST';
const PLUM = '#4C1450', PINK = '#CD2363', INK = '#1A1230', MUTED = '#6B6478', LINE = '#D9D4E0';
const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtShort = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'Africa/Lagos' }).formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return `${p.day} ${MON[Number(p.month) - 1]} ${p.year}`;
};

// u = user, profileUrl = the page the QR code opens (the public profile / verification page)
async function buildCertificate(u, profileUrl) {
  const qr = await QRCode.toBuffer(profileUrl || u.id, { errorCorrectionLevel: 'H', margin: 1, width: 500, color: { dark: INK, light: '#FFFFFF' } });
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `Certificate ${u.id}`, Author: COMPANY } });
  doc.registerFont('R', Buffer.from(fonts.regular, 'base64'));
  doc.registerFont('B', Buffer.from(fonts.bold, 'base64'));
  if (nunito) {
    doc.registerFont('NR', Buffer.from(nunito.regular, 'base64'));
    doc.registerFont('NB', Buffer.from(nunito.bold, 'base64'));
  }
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });

  // Nunito is the primary font. If a string has a character Nunito lacks (for example some Yoruba letters), that string uses DejaVu.
  const face = (bold, text) => {
    if (!nunito) return bold ? 'B' : 'R';
    const n = bold ? 'NB' : 'NR';
    try {
      doc.font(n);
      const fk = doc._font && doc._font.font;
      if (text != null && fk && fk.hasGlyphForCodePoint && ![...String(text)].every((c) => fk.hasGlyphForCodePoint(c.codePointAt(0)))) return bold ? 'B' : 'R';
    } catch (e) { return bold ? 'B' : 'R'; }
    return n;
  };

  const W = doc.page.width, H = doc.page.height, M = 48;
  const active = u.daysLeft > 0;
  const logoBuf = logo ? Buffer.from(logo, 'base64') : null;
  const label = (t, x, y, color = MUTED, w = 220) => doc.font(face(true, t)).fontSize(7.5).fillColor(color).text(t, x, y, { width: w, characterSpacing: 1.2, lineBreak: false });
  const value = (t, x, y, size = 16, w = 230) => { const s = String(t || '—'); doc.font(face(true, s)).fontSize(size).fillColor(INK).text(s, x, y, { width: w, height: size + 6, ellipsis: true }); };

  // Faint watermark, then top colour bars
  if (logoBuf) {
    doc.save();
    doc.opacity(0.05);
    doc.image(logoBuf, W / 2 - 230, 300, { fit: [460, 230], align: 'center', valign: 'center' });
    doc.restore();
  }
  doc.rect(0, 0, W, 10).fill(PLUM);
  doc.rect(0, 10, W, 3).fill(PINK);

  // Header: smaller logo (left), NIPOST tag and licence number (right)
  if (logoBuf) doc.image(logoBuf, M, 38, { fit: [120, 42], align: 'left', valign: 'center' });
  else doc.font(face(true, 'PARALEX')).fontSize(18).fillColor(PLUM).text('PARALEX', M, 50, { characterSpacing: 3 });

  const tw = 96;
  doc.roundedRect(W - M - tw, 42, tw, 20, 3).fill(active ? PINK : '#B3261E');
  doc.font(face(true, TAG)).fontSize(8).fillColor('#FFFFFF').text(TAG, W - M - tw, 48, { width: tw, align: 'center', characterSpacing: 1.5, lineBreak: false });
  doc.font(face(false, 'License No')).fontSize(8).fillColor(MUTED).text(`License No: ${LICENSE_NO}`, W - M - 160, 68, { width: 160, align: 'right', lineBreak: false });
  doc.lineWidth(0.8).strokeColor(LINE).moveTo(M, 100).lineTo(W - M, 100).stroke();

  // Holder name
  label('CERTIFICATE HOLDER', M, 132);
  const name = String(u.name).toUpperCase();
  let fs = 22;
  doc.font(face(true, name));
  while (fs > 12 && doc.fontSize(fs).widthOfString(name) > W - 2 * M) fs -= 1;
  doc.font(face(true, name)).fontSize(fs).fillColor(INK).text(name, M, 146, { width: W - 2 * M, lineBreak: false });

  // Details (left) and QR (right)
  label('VEHICLE PLATE NO.', M, 204, PINK);   value(u.plate, M, 218, 15);
  label('SYSTEM IDENTIFIER', M, 258, PINK);   value(u.id, M, 272, 15);
  label('PHONE', M, 312, PINK);               value(u.phone, M, 326, 13);

  const qs = 150, qx = W - M - qs;
  doc.lineWidth(0.8).strokeColor(LINE).roundedRect(qx - 8, 196, qs + 16, qs + 16, 8).stroke();
  doc.image(qr, qx, 204, { width: qs });
  doc.font(face(true, 'DIGITAL VERIFICATION KEY')).fontSize(7).fillColor(MUTED).text('DIGITAL VERIFICATION KEY', qx - 8, 204 + qs + 18, { width: qs + 16, align: 'center', characterSpacing: 1, lineBreak: false });
  doc.font(face(false, u.id)).fontSize(8).fillColor(MUTED).text(u.id, qx - 8, 204 + qs + 31, { width: qs + 16, align: 'center', lineBreak: false });

  // Dark bar: dates and status
  const by = 420, bh = 92, bw = W - 2 * M;
  doc.roundedRect(M, by, bw, bh, 16).fill(PLUM);
  const colW = bw / 3;
  const cell = (i, lab, val, color = '#FFFFFF') => {
    const x = M + 26 + i * colW;
    doc.font(face(true, lab)).fontSize(7.5).fillColor('#F2A0BF').text(lab, x, by + 26, { width: colW - 30, characterSpacing: 1.2, lineBreak: false });
    let vs = 15;
    doc.font(face(true, val));
    while (vs > 9 && doc.fontSize(vs).widthOfString(val) > colW - 30) vs -= 0.5;
    doc.font(face(true, val)).fontSize(vs).fillColor(color).text(val, x, by + 44, { width: colW - 8, lineBreak: false });
  };
  cell(0, 'REGISTRATION DATE', fmtShort(u.registeredAt));
  cell(1, 'VALID UNTIL', fmtShort(u.expiresAt));
  cell(2, 'STATUS', active ? 'ACTIVE' : 'EXPIRED', active ? '#7CE0A6' : '#FF9A92');

  // Issue date and signatures
  const issued = `Date issued: ${fmt(new Date())}`;
  doc.font(face(false, issued)).fontSize(9).fillColor(MUTED).text(issued, M, by + bh + 18, { lineBreak: false });
  const sy = 660, sw = 200;
  doc.lineWidth(0.9).strokeColor(INK).moveTo(M, sy).lineTo(M + sw, sy).stroke();
  doc.lineWidth(0.9).strokeColor(INK).moveTo(W - M - sw, sy).lineTo(W - M, sy).stroke();
  label('AUTHORISED SIGNATORY', M, sy + 7, MUTED, sw);
  doc.font(face(false, COMPANY)).fontSize(8).fillColor(MUTED).text(`For ${COMPANY}`, M, sy + 19, { width: sw, lineBreak: false });
  label('COMPLIANCE OFFICER', W - M - sw, sy + 7, MUTED, sw);

  // Footer and seal
  const foot = `THIS DOCUMENT IS THE PROPERTY OF ${COMPANY.toUpperCase()}. THE HOLDER IS SUBJECT TO ALL APPLICABLE REGULATORY PROTOCOLS. VALIDITY CAN BE REVOKED WITHOUT PRIOR NOTICE IF ANY AGREEMENT IS BREACHED. TO VERIFY, SCAN THE QR CODE OR ENTER THE ID ON THE ${COMPANY.split(' ')[0].toUpperCase()} NIPOST VERIFICATION PAGE.`;
  doc.font(face(false, foot)).fontSize(7).fillColor(MUTED).text(foot, M, 758, { width: W - 2 * M - 90, lineGap: 2 });
  if (active) {
    const cx = W - M - 32, cy = 778;
    doc.lineWidth(3).strokeColor(PLUM).circle(cx, cy, 30).stroke();
    doc.circle(cx, cy, 23).fill(PINK);
    doc.lineWidth(3.5).lineCap('round').lineJoin('round').strokeColor('#FFFFFF').moveTo(cx - 10, cy).lineTo(cx - 3, cy + 8).lineTo(cx + 11, cy - 8).stroke();
  }
  doc.rect(0, H - 6, W, 6).fill(PINK);

  doc.end();
  return done;
}

module.exports = { buildCertificate };
