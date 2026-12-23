// Small template renderer: {{name}} holes, <template data-if>, <template data-for as>.
const View = (() => {
  const get = (s, p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), s);
  const HOLE = /\{\{([\w.]+)\}\}/g;
  const parts = (v) => { const whole = v.match(/^\{\{([\w.]+)\}\}$/); return whole ? (s) => get(s, whole[1]) : v.includes('{{') ? (s) => v.replace(HOLE, (_, p) => get(s, p) ?? '') : () => v; };
  function compile(node) {
    const out = [];
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.data.trim()) out.push({ t: 'text', v: parts(n.data) }); continue; }
      if (n.nodeType !== 1) continue;
      if (n.localName === 'template') { out.push({ t: n.dataset.if ? 'if' : 'for', p: n.dataset.if || n.dataset.for, as: n.getAttribute('as'), kids: compile(n.content) }); continue; }
      out.push({ t: 'el', tag: n.localName, ns: n.namespaceURI, at: [...n.attributes].map((a) => [a.name, parts(a.value)]), kids: compile(n) });
    }
    return out;
  }
  function expand(c, s, out = []) {
    for (const n of c) {
      if (n.t === 'text') out.push({ text: String(n.v(s) ?? '') });
      else if (n.t === 'if') { if (get(s, n.p)) expand(n.kids, s, out); else out.push({ none: 1 }); }
      else if (n.t === 'for') { for (const x of get(s, n.p) || []) expand(n.kids, Object.assign(Object.create(s), { [n.as]: x }), out); }
      else out.push({ tag: n.tag, ns: n.ns, at: n.at.map(([k, f]) => [k, f(s)]), kids: expand(n.kids, s) });
    }
    return out;
  }
  const kind = (v) => (v.none ? '#none' : v.text !== undefined ? '#text' : v.tag);
  const make = (v) => { const e = v.none ? document.createComment('') : v.text !== undefined ? document.createTextNode(v.text) : document.createElementNS(v.ns, v.tag); e._k = kind(v); e._a = {}; return e; };
  function patch(parent, list) {
    let cur = parent.firstChild;
    for (const v of list) {
      let e = cur; if (!e || e._k !== kind(v)) { e = make(v); if (cur) parent.replaceChild(e, cur); else parent.appendChild(e); }
      cur = e.nextSibling;
      if (v.text !== undefined) { if (e.data !== v.text) e.data = v.text; continue; } if (v.none) continue;
      const seen = {};
      for (const [k, x] of v.at) {
        seen[k] = 1;
        if (k.startsWith('on')) { if (!e._a[k]) e.addEventListener(k.slice(2) , (ev) => e._a[k] && e._a[k](ev)); e._a[k] = x; }
        else if (k === 'value') { if (e.value !== String(x)) e._later = String(x); }
        else if (k === 'disabled') e.disabled = !!x;
        else if (e._a[k] !== x) { e._a[k] = x; e.setAttribute(k, x); }
      }
      for (const k in e._a) if (!seen[k]) { if (k.startsWith('on')) e._a[k] = null; else { delete e._a[k]; e.removeAttribute(k); } }
      patch(e, v.kids); if (e._later !== undefined) { e.value = e._later; e._later = undefined; }
    }
    while (cur) { const n = cur.nextSibling; cur.remove(); cur = n; }
  }
  class Base {
    constructor(root, tpl) { this.root = root; this.c = compile(tpl.content); }
    setState(o, f) { Object.assign(this.state, o); this.draw(); if (f) f(); }
    draw() { if (this.q) return; this.q = true; queueMicrotask(() => { this.q = false; patch(this.root, expand(this.c, this.renderVals())); }); }
  }
  return { Base };
})();
