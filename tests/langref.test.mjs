import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  readdir,
  access,
  rm,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { load } from 'cheerio';
import {
  splitLangref,
  translateFragment,
  codeTokens,
  rewriteReferenceLinks,
  extractLangref,
} from '../scripts/lib/langref.mjs';

const fixture =
  '<main><h2 id="One"><a href="#toc-One">First</a> <a class="hdr" href="#One">§</a></h2><p>Read <a href="#nested">nested</a>.</p><h3 id="nested">Nested</h3><pre><code><span class="tok-comment">// first comment</span>\nconst value = "// not a comment";</code></pre><h2 id="Two">Second</h2><table><tbody><tr><td>cell</td></tr></tbody></table></main>';

async function writeVersionedReferenceFixture(t, source, units, translations) {
  const root = await mkdtemp(path.join(tmpdir(), 'zig-langref-examples-'));
  t.after(() => rm(root, { recursive: true }));
  await mkdir(path.join(root, 'upstream/0.17.1'), { recursive: true });
  await mkdir(path.join(root, 'translations/0.17.1'), { recursive: true });
  const sha = (value) => createHash('sha256').update(value).digest('hex');
  await Promise.all([
    writeFile(path.join(root, 'upstream/0.17.1/langref.html'), source),
    writeFile(path.join(root, 'translations/langref.inventory.json'), '[]'),
    writeFile(
      path.join(root, 'translations/langref.source-hashes.json'),
      '{"units":{}}',
    ),
    writeFile(
      path.join(root, 'translations/0.17.1/langref.source-hashes.json'),
      JSON.stringify({
        snapshotSha256: sha(source),
        units: Object.fromEntries(
          Object.entries(units).map(([key, text]) => [key, sha(text)]),
        ),
      }),
    ),
    writeFile(
      path.join(root, 'translations/0.17.1/langref.zh-cn.json'),
      JSON.stringify(translations),
    ),
  ]);
  return root;
}

test('0.17.1 C examples translate comments but preserve line breaks, strings, and code', async (t) => {
  const code = '// Keep this value\nconst char *url = "https://example.org";';
  const source = `<main><h2 id="C">C examples</h2><figure><figcaption class="c-cap"><cite class="file">example.c</cite></figcaption><pre><code>${code}</code></pre></figure></main>`;
  const root = await writeVersionedReferenceFixture(
    t,
    source,
    {
      'reference/C::text:0': 'C examples',
      'reference/C::comment:1': '// Keep this value',
    },
    {
      'reference/C::text:0': 'C 示例',
      'reference/C::comment:1': '// 保留此值',
    },
  );
  const stats = (await extractLangref({ root, version: '0.17.1' })).stats;
  assert.equal(stats.translated, 2);
  assert.equal(stats.missing, 0);
  for (const [locale, expected] of [
    ['en', code],
    ['zh-cn', '// 保留此值\nconst char *url = "https://example.org";'],
  ]) {
    const page = JSON.parse(
      await readFile(
        path.join(root, `content/0.17.1/${locale}/reference/C.json`),
        'utf8',
      ),
    );
    const $ = load(page.html, null, false);
    assert.equal($('pre code').text(), expected);
    assert.equal($('figcaption').text(), 'example.c');
  }
});

test('0.17.1 Appendix reuses the grammar translations without changing rules or links', async (t) => {
  const code =
    '# Look ahead before matching.\n# See https://example.org/peg\n# https://example.org/rules\n# Rule <- verbatim\n\nRule <- [a-z]';
  const source = `<main><h2 id="Appendix">Appendix</h2><figure><figcaption class="peg-cap"><cite class="file">grammar.peg</cite></figcaption><pre><code>${code.replaceAll('<', '&lt;')}</code></pre></figure></main>`;
  const root = await writeVersionedReferenceFixture(
    t,
    source,
    { 'reference/Appendix::text:0': 'Appendix' },
    { 'reference/Appendix::text:0': '附录' },
  );
  await mkdir(path.join(root, 'translations/intro'));
  await writeFile(
    path.join(root, 'translations/intro/grammar.zh-cn.json'),
    JSON.stringify({
      comments: {
        'Look ahead before matching.': '先前瞻再匹配。',
        'See https://example.org/peg': '参见：https://example.org/peg',
      },
      verbatimComments: ['https://example.org/rules', 'Rule <- verbatim'],
    }),
  );
  await extractLangref({ root, version: '0.17.1' });
  for (const [locale, expected] of [
    ['en', code],
    [
      'zh-cn',
      '# 先前瞻再匹配。\n# 参见：https://example.org/peg\n# https://example.org/rules\n# Rule <- verbatim\n\nRule <- [a-z]',
    ],
  ]) {
    const page = JSON.parse(
      await readFile(
        path.join(root, `content/0.17.1/${locale}/reference/Appendix.json`),
        'utf8',
      ),
    );
    const $ = load(page.html, null, false);
    assert.equal($('pre code').text(), expected);
    assert.equal($('figcaption').text(), 'grammar.peg');
  }
});

test('0.17.1 natural-language code captions translate without losing the caption anchor', async (t) => {
  const code = 'const value = 42;';
  const source = `<main><h2 id="comptime">Compile time</h2><figure><figcaption class="zig-cap" id="listing-title"><cite class="file">Emitted print Function</cite></figcaption><pre><code>${code}</code></pre></figure></main>`;
  const root = await writeVersionedReferenceFixture(
    t,
    source,
    {
      'reference/comptime::text:0': 'Compile time',
      'reference/comptime::text:1': 'Emitted print Function',
    },
    {
      'reference/comptime::text:0': '编译时',
      'reference/comptime::text:1': '生成的 print 函数',
    },
  );
  await extractLangref({ root, version: '0.17.1' });
  const page = JSON.parse(
    await readFile(
      path.join(root, 'content/0.17.1/zh-cn/reference/comptime.json'),
      'utf8',
    ),
  );
  const $ = load(page.html, null, false);
  assert.equal($('figcaption#listing-title').text(), '生成的 print 函数');
  assert.equal($('pre code').text(), code);
});

test('0.17.1 alignment paragraphs localize the prose period outside the code tag', async (t) => {
  const source =
    '<main><h2 id="Builtin-Functions">Builtins</h2><p><code>ptr.alignment</code> must be <code>&gt;= <span class="tok-builtin">@sizeOf</span>(T).</code></p></main>';
  const root = await writeVersionedReferenceFixture(
    t,
    source,
    {
      'reference/Builtin-Functions::text:0': 'Builtins',
      'reference/Builtin-Functions::text:1': '<0/> must be <1/>',
    },
    {
      'reference/Builtin-Functions::text:0': '内置函数',
      'reference/Builtin-Functions::text:1': '<0/> 必须 <1/>。',
    },
  );
  await extractLangref({ root, version: '0.17.1' });
  for (const [locale, paragraph, expression] of [
    ['en', 'ptr.alignment must be >= @sizeOf(T).', '>= @sizeOf(T).'],
    ['zh-cn', 'ptr.alignment 必须 >= @sizeOf(T)。', '>= @sizeOf(T)'],
  ]) {
    const page = JSON.parse(
      await readFile(
        path.join(
          root,
          `content/0.17.1/${locale}/reference/Builtin-Functions.json`,
        ),
        'utf8',
      ),
    );
    const $ = load(page.html, null, false);
    assert.equal($('p').text(), paragraph);
    assert.equal($('p code').last().text(), expression);
    assert.equal($('p code span.tok-builtin').text(), '@sizeOf');
  }
});

test('split preserves nested anchors, code, and table cells exactly once', () => {
  const pages = splitLangref(fixture);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].id, 'reference/One');
  assert.deepEqual(
    pages[0].headings.map((h) => h.slug),
    ['One', 'nested'],
  );
  assert.match(pages[0].html, /id="nested"/);
  assert.match(pages[0].html, /const value/);
  assert.match(pages[1].html, /<td>cell<\/td>/);
  assert.doesNotMatch(pages[1].html, /id="nested"/);
});

test('read-only reference validation rejects missing translations without writing generated files', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'zig-langref-validation-'));
  try {
    const source = '<main><h2 id="One">Introduction</h2><p>Text.</p></main>';
    const sha = (value) => createHash('sha256').update(value).digest('hex');
    await mkdir(path.join(root, 'upstream/0.17.0'), { recursive: true });
    await mkdir(path.join(root, 'translations'));
    await writeFile(path.join(root, 'upstream/0.17.0/langref.html'), source);
    await writeFile(
      path.join(root, 'translations/langref.source-hashes.json'),
      JSON.stringify({
        snapshotSha256: sha(source),
        units: {
          'reference/One::text:0': sha('Introduction'),
          'reference/One::text:1': sha('Text.'),
        },
      }),
    );
    const file = path.join(root, 'translations/langref.zh-cn.01.json');
    await writeFile(file, JSON.stringify({ 'reference/One::text:0': '简介' }));
    await assert.rejects(
      extractLangref({ root, write: false }),
      /translations incomplete: 1\/2/,
    );
    await writeFile(
      file,
      JSON.stringify({
        'reference/One::text:0': '简介',
        'reference/One::text:1': '正文。',
      }),
    );
    assert.equal(
      (await extractLangref({ root, write: false })).stats.missing,
      0,
    );
    assert.deepEqual((await readdir(path.join(root, 'translations'))).sort(), [
      'langref.source-hashes.json',
      'langref.zh-cn.01.json',
    ]);
    await assert.rejects(access(path.join(root, 'content')));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('fragment translation protects inline code and validates placeholders', () => {
  const translated = translateFragment(
    'Use <code>const</code> with <a href="#One">a value</a>.',
    '使用 <0/> 声明<1>值</1>。',
  );
  assert.equal(
    translated,
    '使用 <code>const</code> 声明<a href="#One">值</a>。',
  );
  assert.throws(
    () => translateFragment('Use <code>const</code>.', '使用 const。'),
    /placeholder/,
  );
});

test('cross-page references and table-of-contents references retain source anchors', () => {
  const owners = new Map([
    ['One', 'One'],
    ['nested', 'One'],
    ['Two', 'Two'],
  ]);
  const html = rewriteReferenceLinks(
    '<a href="#nested">x</a><a href="#toc-Two">y</a><a href="https://ziglang.org">external</a>',
    'zh-cn',
    owners,
  );
  assert.match(html, /href="\/zig-docs\/zh-cn\/reference\/One\/#nested"/);
  assert.match(html, /href="\/zig-docs\/zh-cn\/reference\/Two\/#Two"/);
  assert.match(html, /href="https:\/\/ziglang.org"/);
});

test('code tokens ignore only comments, preserving comment-like strings', () => {
  assert.deepEqual(
    codeTokens('const s = "// unchanged"; // English\nconst n = 42;'),
    codeTokens('const s = "// unchanged"; // 中文\nconst n = 42;'),
  );
  assert.notDeepEqual(
    codeTokens('const s = "// unchanged";'),
    codeTokens('const s = "// 改动";'),
  );
});

test('0.17.1 reference extraction retains anchors and versioned source links', () => {
  const pages = splitLangref(fixture, '0.17.1');
  assert.equal(
    pages[0].sourceUrl,
    'https://ziglang.org/documentation/0.17.1/#One',
  );
  const html = rewriteReferenceLinks(
    pages[0].html,
    'zh-cn',
    new Map([['nested', 'One']]),
    '/zig-docs',
    '0.17.1',
  );
  assert.match(html, /\/zig-docs\/zh-cn\/0\.17\.1\/reference\/One\/#nested/);
});
