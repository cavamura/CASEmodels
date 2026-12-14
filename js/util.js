'use strict';
/* Utilitários gerais: nomes, escape, download, zip */
const U = (() => {
  const CONN = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'o', 'a', 'os', 'as', 'em', 'no', 'na', 'para', 'por', 'com']);
  const strip = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const lowerFirst = s => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');
  const uid = () => Math.random().toString(36).slice(2, 10);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clone = o => JSON.parse(JSON.stringify(o));

  function words(s) {
    return String(s ?? '')
      .replace(/([a-zß-öø-ÿ0-9])([A-ZÀ-ÖØ-Þ])/g, '$1 $2')
      .split(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9_]+/)
      .filter(Boolean);
  }
  const capWord = w => (w.length > 1 && w === w.toUpperCase() ? cap(w.toLowerCase()) : cap(w));

  function pascal(s, dropConnectors = false) {
    let w = words(s);
    if (dropConnectors && w.length > 1) w = w.filter(x => !CONN.has(x.toLowerCase()));
    return w.map(capWord).join('');
  }
  function camel(s, dropConnectors = false) {
    let w = words(s);
    if (dropConnectors && w.length > 1) w = w.filter(x => !CONN.has(x.toLowerCase()));
    if (!w.length) return '';
    const first = w[0] === w[0].toUpperCase() ? w[0].toLowerCase() : lowerFirst(w[0]);
    return first + w.slice(1).map(capWord).join('');
  }
  /* identificadores Java (sem acentos) */
  function jClass(s) {
    let r = pascal(strip(s));
    if (/^[0-9]/.test(r)) r = '_' + r;
    return r || 'Classe';
  }
  function jMember(s) {
    let r = camel(strip(s), true);
    if (/^[0-9]/.test(r)) r = '_' + r;
    return r || 'campo';
  }
  function pluralPt(w) {
    if (!w) return w;
    if (/ao$/.test(w)) return w.slice(0, -2) + 'oes';
    if (/m$/.test(w)) return w.slice(0, -1) + 'ns';
    if (/[rzs]$/.test(w)) return w + 'es';
    if (/al$/.test(w)) return w.slice(0, -1) + 'is';
    if (/el$/.test(w)) return w.slice(0, -1) + 'is';
    if (/ol$/.test(w)) return w.slice(0, -1) + 'is';
    if (/il$/.test(w)) return w.slice(0, -1) + 's';
    return w + 's';
  }
  function uniqueName(base, existing) {
    const set = new Set(existing.map(x => x.toLowerCase()));
    if (!set.has(base.toLowerCase())) return base;
    let i = 2;
    while (set.has((base + i).toLowerCase())) i++;
    return base + i;
  }
  function download(name, data, mime = 'text/plain;charset=utf-8') {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const slug = s => strip(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modelo';

  /* ZIP sem compressão (método STORE) */
  let CRC_T = null;
  function crc32(bytes) {
    if (!CRC_T) {
      CRC_T = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        CRC_T[n] = c >>> 0;
      }
    }
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) crc = CRC_T[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.path), data = enc.encode(f.content), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h, name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true);
      c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, offset, true);
      central.push(c, name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((s, x) => s + x.byteLength, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, e], { type: 'application/zip' });
  }

  return { strip, cap, lowerFirst, uid, esc, clamp, clone, words, pascal, camel, jClass, jMember, pluralPt, uniqueName, download, slug, zip };
})();
if (typeof module !== 'undefined') module.exports = U;
