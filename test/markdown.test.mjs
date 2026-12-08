// Tests for the three functions that stand between the Markdown of a project and innerHTML in the modal:
// esc, safeHref and mdToHtml. They live in the inline script of ProjectModal.astro (the browser runs them as they
// are), so they are cut out of the source and run here in a vm: no copy to keep in step, no dependencies.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs
  .readFileSync(new URL('../src/components/ProjectModal.astro', import.meta.url), 'utf8')
  .replace(/\r\n/g, '\n');

function cut(re, what) {
  const m = source.match(re);
  if (!m) throw new Error(`ProjectModal.astro: cannot find ${what}. If it moved or was renamed, update test/markdown.test.mjs.`);
  return m[0];
}

const code = [
  cut(/^ {2}const esc = .*;$/m, 'esc'),
  cut(/^ {2}const safeHref = .*;$/m, 'safeHref'),
  cut(/^ {2}function mdToHtml\(md\) \{\n[\s\S]*?\n {2}\}$/m, 'mdToHtml'),
].join('\n');
const { esc, safeHref, mdToHtml } = vm.runInNewContext(`${code}\n({ esc, safeHref, mdToHtml })`);

const link = (href, label) => `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;

test('esc escapes & < > and the double quote', () => {
  assert.equal(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  assert.equal(esc(123), '123');
  assert.equal(esc('plain text'), 'plain text');
});

test('safeHref accepts http(s), mailto and relative paths, in any case', () => {
  for (const u of [
    'http://a.com', 'https://a.com/x?y=1', 'HTTPS://A.COM', 'HtTp://a.com', 'mailto:a@b.it', 'MAILTO:a@b.it',
    '/images/a.png', 'a/b.html', 'a/b:c', '#top', '?q=1', '//cdn.example.com/x.js', 'file-name.pdf',
  ]) assert.equal(safeHref(u), true, u);
});

test('safeHref refuses every other scheme, however it is written', () => {
  for (const u of [
    'javascript:alert(1)', 'JavaScript:alert(1)', 'JAVASCRIPT:alert(1)', ' javascript:alert(1)', '\tjavascript:alert(1)',
    'java\tscript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>', 'DATA:text/html;base64,AAAA', 'vbscript:msgbox(1)',
    'file:///etc/passwd', 'ftp://example.com/x', 'blob:https://a.com/uuid',
  ]) assert.equal(safeHref(u), false, JSON.stringify(u));
});

test('mdToHtml: empty input gives an empty string', () => {
  assert.equal(mdToHtml(''), '');
  assert.equal(mdToHtml(undefined), '');
});

test('mdToHtml: paragraphs, bullet lists, bold and italic', () => {
  assert.equal(mdToHtml('one\ntwo\n\nthree'), '<p>one two</p>\n<p>three</p>');
  assert.equal(mdToHtml('- a\n- **b**\n\ntext *i*'), '<ul>\n<li>a</li>\n<li><strong>b</strong></li>\n</ul>\n<p>text <em>i</em></p>');
  assert.equal(mdToHtml('a\r\n\r\n- b\r\n'), '<p>a</p>\n<ul>\n<li>b</li>\n</ul>');
});

test('mdToHtml: a line that is only **bold** becomes a small heading', () => {
  assert.match(mdToHtml('**WORKSTATION 01 – Foo**'), /^<h4 class="[^"]*">WORKSTATION 01 – Foo<\/h4>$/);
});

test('mdToHtml: HTML in the text is shown as typed, never parsed', () => {
  assert.equal(mdToHtml('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
  assert.equal(mdToHtml('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  assert.equal(mdToHtml('- <b onmouseover=alert(1)>x</b>'), '<ul>\n<li>&lt;b onmouseover=alert(1)&gt;x&lt;/b&gt;</li>\n</ul>');
  assert.match(mdToHtml('**<img src=x onerror=alert(1)>**'), /^<h4 class="[^"]*">&lt;img src=x onerror=alert\(1\)&gt;<\/h4>$/);
  assert.equal(
    mdToHtml('[<img src=x onerror=alert(1)>](https://a.com)'),
    `<p>${link('https://a.com', '&lt;img src=x onerror=alert(1)&gt;')}</p>`
  );
});

test('mdToHtml: links to javascript:, data: and the like stay plain text', () => {
  assert.equal(mdToHtml('[x](javascript:alert(1))'), '<p>x</p>');
  assert.equal(mdToHtml('[x](JAVASCRIPT:alert(1))'), '<p>x</p>');
  assert.equal(mdToHtml('[x](JaVaScRiPt:alert(1))'), '<p>x</p>');
  assert.equal(mdToHtml('[x](data:text/html,<script>alert(1)</script>)'), '<p>x</p>');
  assert.equal(mdToHtml('[x](DATA:text/html;base64,AAAA)'), '<p>x</p>');
  assert.equal(mdToHtml('[x](vbscript:msgbox(1))'), '<p>x</p>');
  assert.equal(mdToHtml('[x](  javascript:alert(1)  )'), '<p>x</p>');
});

// what a browser makes of an href: unescape the attribute, then parse it as a URL on some page
const protocolOf = (hrefAttr) => {
  const href = hrefAttr.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return new URL(href, 'https://site.test/').protocol;
};

test('mdToHtml: an entity cannot smuggle a scheme in', () => {
  // the & is escaped, so the browser reads &#106; as the literal text, not as the letter j: the link is a relative one
  for (const md of ['[x](&#106;avascript:alert(1))', '[x](java&#115;cript:alert(1))', '[x](&#x6A;avascript:alert(1))']) {
    const href = mdToHtml(md).match(/<a href="([^"]*)"/)?.[1];
    assert.ok(href === undefined || protocolOf(href) === 'https:', md);
  }
});

test('mdToHtml: quotes in a URL cannot end the href attribute', () => {
  assert.equal(
    mdToHtml('[x](https://a.com/"onmouseover="alert(1))'),
    `<p>${link('https://a.com/&quot;onmouseover=&quot;alert(1)', 'x')}</p>`
  );
  // a space ends the URL: this is not a link at all, and the quotes are escaped in the text
  assert.equal(
    mdToHtml('[x](https://a.com/" onmouseover="alert(1))'),
    '<p>[x](https://a.com/&quot; onmouseover=&quot;alert(1))</p>'
  );
  assert.equal(mdToHtml('[x](https://a.com/?a=1&b="2")'), `<p>${link('https://a.com/?a=1&amp;b=&quot;2&quot;', 'x')}</p>`);
});

test('mdToHtml: http(s), mailto and relative links work', () => {
  assert.equal(mdToHtml('[x](https://example.com/a)'), `<p>${link('https://example.com/a', 'x')}</p>`);
  assert.equal(mdToHtml('[x](HTTP://EXAMPLE.COM)'), `<p>${link('HTTP://EXAMPLE.COM', 'x')}</p>`);
  assert.equal(mdToHtml('[x](mailto:a@b.it)'), `<p>${link('mailto:a@b.it', 'x')}</p>`);
  assert.equal(mdToHtml('[x](/docs/a.html)'), `<p>${link('/docs/a.html', 'x')}</p>`);
  assert.equal(mdToHtml('[x]( https://example.com )'), `<p>${link('https://example.com', 'x')}</p>`);
});

test('mdToHtml: bold and italic never reach inside a URL', () => {
  assert.equal(mdToHtml('[x](https://a.com/a*b*c)'), `<p>${link('https://a.com/a*b*c', 'x')}</p>`);
  assert.equal(mdToHtml('[x](https://a.com/a**b**c)'), `<p>${link('https://a.com/a**b**c', 'x')}</p>`);
  assert.equal(
    mdToHtml('*one* [x](https://a.com/*two*) *three*'),
    `<p><em>one</em> ${link('https://a.com/*two*', 'x')} <em>three</em></p>`
  );
});

test('mdToHtml: bold and italic still work in the link text and around a link', () => {
  assert.equal(mdToHtml('[**b** and *i*](https://a.com)'), `<p>${link('https://a.com', '<strong>b</strong> and <em>i</em>')}</p>`);
  assert.equal(mdToHtml('*see [x](https://a.com) now*'), `<p><em>see ${link('https://a.com', 'x')} now</em></p>`);
});

test('mdToHtml: a URL may hold one level of balanced parentheses', () => {
  assert.equal(
    mdToHtml('[w](https://en.wikipedia.org/wiki/Foo_(bar))'),
    `<p>${link('https://en.wikipedia.org/wiki/Foo_(bar)', 'w')}</p>`
  );
  assert.equal(
    mdToHtml('(see [w](https://x.org/a_(b)) now)'),
    `<p>(see ${link('https://x.org/a_(b)', 'w')} now)</p>`
  );
});

test('mdToHtml: a NUL in the text cannot be mistaken for a link placeholder', () => {
  assert.equal(mdToHtml('\u00000\u0000 [x](https://a.com)'), `<p>0 ${link('https://a.com', 'x')}</p>`);
});

test('mdToHtml: what the converter does not know stays text (no images, no numbered lists, no # headings)', () => {
  assert.equal(mdToHtml('1. one'), '<p>1. one</p>');
  assert.equal(mdToHtml('# Title'), '<p># Title</p>');
  assert.doesNotMatch(mdToHtml('![alt](https://a.com/i.png)'), /<img/);
});

test('mdToHtml: whatever the input, the only tags in the output are the ones it makes', () => {
  const hostile = [
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '[x](javascript:alert(1))',
    '[x](https://a.com/"onmouseover="alert(1))', '[x](https://a.com/" onmouseover="alert(1))',
    '[<b onclick=alert(1)>x</b>](https://a.com)', '**<i onclick=alert(1)>**',
    '- [x](data:text/html,<script>alert(1)</script>)', '*[x](https://a.com/*)*', '"><script>alert(1)</script>',
    '[x](https://a.com/><script>alert(1)</script>)', '[a](b)(c)[d](e)', '[[x]](https://a.com)', '[x](((((', '**', '*', '[', '](',
  ];
  const allowed = /^<(\/?(p|ul|li|strong|em|h4)|h4 class="[^"<>]*"|a href="[^"<>]*" target="_blank" rel="noopener"|\/a)>$/;
  for (const md of hostile) {
    const html = mdToHtml(md);
    for (const tag of html.match(/<[^>]*>/g) ?? []) {
      assert.match(tag, allowed, `${JSON.stringify(md)} produced ${tag}`);
    }
    for (const [, href] of html.matchAll(/<a href="([^"]*)"/g)) {
      assert.ok(['http:', 'https:', 'mailto:'].includes(protocolOf(href)), `${JSON.stringify(md)} made a link to ${href}`);
    }
  }
});
