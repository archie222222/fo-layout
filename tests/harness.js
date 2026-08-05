const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const FILE = path.join(__dirname, '..', 'index.html');

/* Boots index.html in jsdom with the browser bits the app touches but jsdom
   does not implement. Returns handles plus ev(), which reaches into the
   script's top level scope. Top level let/const do not land on window, so
   window.eval is the only way to read S, dots, crystals and friends. */
function boot(opts) {
  opts = opts || {};
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push('jsdomError: ' + e.message));
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));

  const dom = new JSDOM(fs.readFileSync(FILE, 'utf8'), {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc,
    url: opts.url || 'https://local.test/index.html',
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.SVGElement.prototype.setPointerCapture = function () {};
      w.SVGElement.prototype.releasePointerCapture = function () {};
      w.HTMLElement.prototype.setPointerCapture = function () {};
      w.URL.createObjectURL = () => 'blob:test';
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () { (w.__downloads = w.__downloads || []).push(this.download); };
      w.document.execCommand = () => true;
      /* jsdom 24 ships Blob without arrayBuffer(), but its FileReader can
         read one, so route through that rather than reaching inside. */
      if (!w.Blob.prototype.arrayBuffer) {
        w.Blob.prototype.arrayBuffer = function () {
          return new Promise((res, rej) => {
            const fr = new w.FileReader();
            fr.onload = () => res(fr.result);
            fr.onerror = () => rej(fr.error);
            fr.readAsArrayBuffer(this);
          });
        };
      }
    }
  });

  const win = dom.window;
  return {
    dom, win,
    doc: win.document,
    errors,
    ev: code => win.eval(code),
    $: id => win.document.getElementById(id),
    qs: sel => win.document.querySelector(sel),
    qsa: sel => [...win.document.querySelectorAll(sel)],
    /* the app renders on rAF, so give it a beat after firing an event */
    settle: (ms) => new Promise(r => setTimeout(r, ms === undefined ? 90 : ms)),
    fire: (id, type) => {
      const el = win.document.getElementById(id);
      el.dispatchEvent(new win.Event(type || 'input'));
    }
  };
}

/* waits for init() to finish its first generate and render */
function ready(h, ms) {
  return new Promise(r => setTimeout(() => r(h), ms === undefined ? 400 : ms));
}

module.exports = { boot, ready };
