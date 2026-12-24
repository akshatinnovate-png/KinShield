/* Save a file. In a browser that is a download. The Android app has no downloads, so Android asks the person where to put it. */
(function () {
  'use strict';
  const N = window.RakshakNative; window.RK = window.RK || {};
  RK.saveFile = async (name, type, data) => {
    const b = data instanceof Blob ? data : new Blob([data], { type });
    if (N && N.save) { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); N.save(name, type, btoa(s)); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
})();
