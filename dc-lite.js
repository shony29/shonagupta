/* Tiny runtime for the site's pages: {{holes}}, sc-for, sc-if, events and refs. */
(function () {
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  const get = (scope, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
  const evalHole = (scope, expr) => (expr === 'true' ? true : expr === 'false' ? false : get(scope, expr));
  window.DCLogic = class {
    constructor(props) { this.props = props || {}; this.state = this.state || {}; }
    setState(o) { Object.assign(this.state, typeof o === 'function' ? o(this.state) : o); window.__dcSchedule && window.__dcSchedule(); }
  };
  function bind(root, comp) {
    const binds = [];
    const walk = (node, extra) => {
      if (node.nodeType === 3) {
        if (HOLE.test(node.data)) { HOLE.lastIndex = 0; const tpl = node.data; binds.push({ extra, run: (s) => { node.data = tpl.replace(HOLE, (_, e) => { const v = evalHole(s, e); return v == null ? '' : v; }); } }); }
        HOLE.lastIndex = 0; return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      if (tag === 'sc-for') {
        const m = node.getAttribute('list').match(/\{\{\s*(.+?)\s*\}\}/), as = node.getAttribute('as');
        const tplNodes = Array.from(node.childNodes); const anchor = document.createComment('for');
        node.replaceWith(anchor);
        const list = evalHole(Object.assign({}, comp.__vals, extra), m[1]) || [];
        let after = anchor;
        list.forEach((item, n) => {
          const ex = Object.assign({}, extra, { [as]: item });
          // keep each row's item up to date when the page's state changes
          binds.push({ extra, run: (s) => { const l = evalHole(s, m[1]); if (l && l[n] !== undefined) Object.assign(ex, extra, { [as]: l[n] }); } });
          tplNodes.forEach((t) => { const c = t.cloneNode(true); after.after(c); after = c; walk(c, ex); });
        });
        return;
      }
      if (tag === 'sc-if') {
        const m = node.getAttribute('value').match(/\{\{\s*(.+?)\s*\}\}/);
        const kids = Array.from(node.childNodes); const anchor = document.createComment('if');
        node.replaceWith(anchor); let shown = false;
        kids.forEach((k) => walk(k, extra));
        binds.push({ extra, run: (s) => {
          const v = !!evalHole(s, m[1]);
          if (v && !shown) { let a = anchor; kids.forEach((k) => { a.after(k); a = k; }); shown = true; }
          else if (!v && shown) { kids.forEach((k) => k.remove()); shown = false; }
        } });
        return;
      }
      Array.from(node.attributes).forEach((at) => {
        const name = at.name, val = at.value;
        if (!val.includes('{{')) return;
        node.removeAttribute(name);
        const single = val.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
        if (name === 'ref' && single) { binds.push({ extra, once: true, run: (s) => { const f = evalHole(s, single[1]); if (f) f(node); } }); return; }
        if (name.startsWith('on') && single) {
          let ev = name.slice(2).toLowerCase(); if (ev === 'change' && /^(input|textarea)$/.test(tag)) ev = 'input';
          node.addEventListener(ev, (e) => { const f = evalHole(Object.assign({}, comp.__vals, extra), single[1]); if (f) f(e); });
          return;
        }
        binds.push({ extra, run: (s) => {
          const v = single ? evalHole(s, single[1]) : val.replace(HOLE, (_, e) => { const x = evalHole(s, e); return x == null ? '' : x; });
          if (name === 'value') { if (document.activeElement !== node && node.value !== (v == null ? '' : String(v))) node.value = v == null ? '' : v; return; }
          if (name === 'disabled') { node.disabled = !!v && v !== 'false'; return; }
          if (v === false || v == null) node.removeAttribute(name); else node.setAttribute(name, v);
        } });
      });
      Array.from(node.childNodes).forEach((c) => walk(c, extra));
    };
    Array.from(root.childNodes).forEach((c) => walk(c, {}));
    return binds;
  }
  window.mountDC = function (root, Comp) {
    const comp = new Comp({});
    comp.__vals = comp.renderVals();
    const binds = bind(root, comp);
    let queued = false;
    const update = () => {
      queued = false; comp.__vals = comp.renderVals();
      binds.forEach((b) => { if (b.once && b.done) return; b.run(Object.assign({}, comp.__vals, b.extra)); b.done = true; });
    };
    window.__dcSchedule = () => { if (!queued) { queued = true; Promise.resolve().then(update); } };
    update();
    if (comp.componentDidMount) comp.componentDidMount();
    return comp;
  };
})();
