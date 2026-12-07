# Zig 0.17.1 中文文档审计验收

范围：`content/0.17.1/zh-cn/` 的语言参考及标准库。修改从版本专属译文、译文来源哈希和提取规则产生；在临时目录重提取双语内容，确认 592 个英文 JSON 与工作区逐字节一致后，只同步有变化的中文输出。另行重提取 0.17.0，确认两种语言各 592 个 JSON、报告、译文清单和代码框样式也与原件逐字节一致。未改动上游快照。

## 修复计数

| 优先级 | 内容 | 实际修复 |
| --- | --- | ---: |
| P0 | `@popCount` 错译 | 1 处 |
| P0 | 中文句号移出外链 | 5 处、4 页 |
| P1 | 中文正文中的外链恢复 | 36 处、23 页 |
| P1 | `////` 不再生成 API 描述，仍保留为普通源码注释 | 3 处、2 页 |
| P1 | 语言参考的语义、站点说明和人称（按实际改动位置计） | 12 处 |
| P2 | 语言参考的标点、空格、图题及示例注释 | 70 处：标点 2、空格 2、图题 1、C 注释 5、PEG 注释 60 |
| P2 | 标准库结构和格式 | Windows 有序列表 1 处、排序参见句 1 处、排序示意图 5 张 |
| P3.1 | 语言参考术语 | 16 处 |
| P3.2 | 标准库正文术语 | 310 处，另有同一语境中 9 处 `tag`；共 54 页、259 个译注单元 |

P3.1：编译时 4、volatile 1、紧凑结构体或紧凑联合 2、词法单元 3、未检查的非法行为 4、底层内置操作 2。

P3.2：编译时 69、载荷 24、字节序 41、目标文件 4、错误联合 15、标记联合 8、无标记联合 4、其他 Zig 联合 145。原清单的「联合体」177 次包含 14 次「错误联合体」和 11 次「标签联合体」；另有两处复合术语跨行，后者还包含不能译成「标记联合」的 untagged 语境。

## 特意保留或按语境处理

- 不替换两处哈希表负载因子、一处系统负载、一处 IOPS 工作负载；不把 `ascon` 的「按大端序列化」拆成「端序」；保留外部 ABI 的 5 处「联合体」（COFF 3 处、Mach-O `lc_str`、Linux BTF）。「编译期间」不改。
- 附录的可译 PEG 注释实为 60 行，不是清单中的 59 行；复用入门译文，保留当前附录自己的 PEG 规则、URL 和 25 行保护注释。排序的 5 张示意图按自托管字体列宽调整中文标签间距，箭头相对对应英文行的横向误差不超过 1/3 个 ASCII 字符列；未改符号、布尔值、索引或框线。
- `std/unicode` 和 `std/fmt` 有 64 个上游 `U+FFFD` 测试字面量；`std/start` 有一个汇编操作数 `4<0>`。它们在英中源码中原样存在，不是乱码或占位符泄漏。其余命中为 0。
- 逐段核对了 `Compile-Variables`、`Source-Encoding`、`Zig-Test` 的指定原值，`Style-Guide` 的 `type`，`@sizeOf`、`@shuffle` 现有纠偏，以及 `renamePreserve`、`LINUX_REBOOT` 的反引号修复，均未回退。

## 验证结果

- Node.js 24.23.0（[官方 SHA-256 清单](https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt)）：54 项 Node 测试通过；Prettier 通过；`astro check` 的 55 个文件无错误、警告或提示。
- `validate:translations` 通过：0.17.0 标准库 21,237/21,237，0.17.1 标准库 21,284/21,284，入门 PEG 注释 60 条。
- `npm run build` 通过，包含两版本的内容及词法校验；`validate:links` 通过，覆盖 2,396 个构建页面和 1,982,640 个站内链接目标。外链在双语内容中按 URL 及出现次数比对，未请求各外部服务器。
- 构建预览的 Chromium Playwright 回归：53/53 通过。可见浏览器初始快照抽查了「简介」和 `std.Random.ziggurat`；随后会话关闭，未能追加控制台、网络记录或截图。
- 一次性验收：`python scripts/audit-0171-zh-cn.py`，退出码 0。

```text
Checked Zig 0.17.1 Chinese content against English:
  reference pages: 53
  headings: 38,713
  symbols: 37,823
  HTML IDs: 495,941
  hrefs: 810,985
  original U+FFFD literal occurrences: 64
  original placeholder-like literal occurrences: 1
  reference translation units: 2,970
  reference code blocks: 833
  standard library pages: 538
  English standard library external links: 279
PASS Invalid JSON: 0
PASS Manifest mismatches: 0
PASS Bilingual file mismatches: 0
PASS Heading depth/slug mismatches: 0
PASS Standard library symbol mismatches: 0
PASS HTML ID mismatches: 0
PASS CJK/full-width characters in href: 0
PASS Missing standard library external links: 0
PASS Extra slash-prefixed documentation paragraphs: 0
PASS Reference tag count mismatches: 0
PASS Code block count mismatches: 0
PASS Code block language mismatches: 0
PASS Non-comment code line differences: 0
PASS Incomplete reference translation coverage: 0
PASS Unexpected replacement characters: 0
PASS Leaked numbered placeholders: 0
PASS English site hrefs in Chinese pages: 0
PASS Known defective wording: 0
```

## 修改文件（120 个）

### 源译文、提取逻辑、测试、清单及报告（21 个）

- `content/0.17.1/zh-cn/manifest.json`
- `reports/0.17.1/coverage.json`
- `reports/0.17.1/zh-cn-audit.md`
- `scripts/audit-0171-zh-cn.py`
- `scripts/extract.mjs`
- `scripts/lib/comments.mjs`
- `scripts/lib/doc-urls.mjs`
- `scripts/lib/grammar.mjs`
- `scripts/lib/langref.mjs`
- `scripts/lib/std-render.mjs`
- `scripts/lib/translations.mjs`
- `scripts/prepare-std-translations.mjs`
- `scripts/validate-content.mjs`
- `tests/langref.test.mjs`
- `tests/std-render.test.mjs`
- `translations/0.17.1/langref.inventory.json`
- `translations/0.17.1/langref.source-hashes.json`
- `translations/0.17.1/langref.status.json`
- `translations/0.17.1/langref.zh-cn.json`
- `translations/0.17.1/protected-exceptions.json`
- `translations/0.17.1/std.zh.json`

### 生成的语言参考（19 页）

- `content/0.17.1/zh-cn/reference/Appendix.json`
- `content/0.17.1/zh-cn/reference/Arrays.json`
- `content/0.17.1/zh-cn/reference/Assembly.json`
- `content/0.17.1/zh-cn/reference/Async-Functions.json`
- `content/0.17.1/zh-cn/reference/Builtin-Functions.json`
- `content/0.17.1/zh-cn/reference/C.json`
- `content/0.17.1/zh-cn/reference/Casting.json`
- `content/0.17.1/zh-cn/reference/Errors.json`
- `content/0.17.1/zh-cn/reference/Illegal-Behavior.json`
- `content/0.17.1/zh-cn/reference/Introduction.json`
- `content/0.17.1/zh-cn/reference/Keyword-Reference.json`
- `content/0.17.1/zh-cn/reference/Memory.json`
- `content/0.17.1/zh-cn/reference/Optionals.json`
- `content/0.17.1/zh-cn/reference/Pointers.json`
- `content/0.17.1/zh-cn/reference/Style-Guide.json`
- `content/0.17.1/zh-cn/reference/Values.json`
- `content/0.17.1/zh-cn/reference/comptime.json`
- `content/0.17.1/zh-cn/reference/struct.json`
- `content/0.17.1/zh-cn/reference/union.json`

### 生成的标准库（80 页）

- `content/0.17.1/zh-cn/std/Build/Configuration.json`
- `content/0.17.1/zh-cn/std/Build/Step/Compile.json`
- `content/0.17.1/zh-cn/std/Build/Step/ObjCopy.json`
- `content/0.17.1/zh-cn/std/Build/abi.json`
- `content/0.17.1/zh-cn/std/Io.json`
- `content/0.17.1/zh-cn/std/Io/Dir.json`
- `content/0.17.1/zh-cn/std/Io/Reader.json`
- `content/0.17.1/zh-cn/std/Io/Writer.json`
- `content/0.17.1/zh-cn/std/Io/net.json`
- `content/0.17.1/zh-cn/std/Progress.json`
- `content/0.17.1/zh-cn/std/Random/ziggurat.json`
- `content/0.17.1/zh-cn/std/SemanticVersion.json`
- `content/0.17.1/zh-cn/std/Target.json`
- `content/0.17.1/zh-cn/std/array_list.json`
- `content/0.17.1/zh-cn/std/ascii.json`
- `content/0.17.1/zh-cn/std/atomic.json`
- `content/0.17.1/zh-cn/std/coff.json`
- `content/0.17.1/zh-cn/std/compress/flate.json`
- `content/0.17.1/zh-cn/std/compress/flate/Decompress.json`
- `content/0.17.1/zh-cn/std/crypto/25519/ed25519.json`
- `content/0.17.1/zh-cn/std/crypto/aegis.json`
- `content/0.17.1/zh-cn/std/crypto/aes/bitsliced.json`
- `content/0.17.1/zh-cn/std/crypto/aes_ccm.json`
- `content/0.17.1/zh-cn/std/crypto/bcrypt.json`
- `content/0.17.1/zh-cn/std/crypto/cbc_mac.json`
- `content/0.17.1/zh-cn/std/crypto/codecs/asn1/der/Decoder.json`
- `content/0.17.1/zh-cn/std/crypto/codecs/base64_hex_ct.json`
- `content/0.17.1/zh-cn/std/crypto/ecdsa.json`
- `content/0.17.1/zh-cn/std/crypto/kangarootwelve.json`
- `content/0.17.1/zh-cn/std/crypto/keccak_p.json`
- `content/0.17.1/zh-cn/std/crypto/ml_dsa.json`
- `content/0.17.1/zh-cn/std/crypto/ml_kem.json`
- `content/0.17.1/zh-cn/std/crypto/timing_safe.json`
- `content/0.17.1/zh-cn/std/debug.json`
- `content/0.17.1/zh-cn/std/debug/Pdb.json`
- `content/0.17.1/zh-cn/std/elf.json`
- `content/0.17.1/zh-cn/std/fmt.json`
- `content/0.17.1/zh-cn/std/fs/path.json`
- `content/0.17.1/zh-cn/std/hash.json`
- `content/0.17.1/zh-cn/std/hash/auto_hash.json`
- `content/0.17.1/zh-cn/std/heap.json`
- `content/0.17.1/zh-cn/std/heap/debug_allocator.json`
- `content/0.17.1/zh-cn/std/http/Client.json`
- `content/0.17.1/zh-cn/std/json.json`
- `content/0.17.1/zh-cn/std/json/Scanner.json`
- `content/0.17.1/zh-cn/std/json/Stringify.json`
- `content/0.17.1/zh-cn/std/json/hashmap.json`
- `content/0.17.1/zh-cn/std/lang.json`
- `content/0.17.1/zh-cn/std/macho.json`
- `content/0.17.1/zh-cn/std/math.json`
- `content/0.17.1/zh-cn/std/math/big/int.json`
- `content/0.17.1/zh-cn/std/math/float.json`
- `content/0.17.1/zh-cn/std/math/gcd.json`
- `content/0.17.1/zh-cn/std/math/isnan.json`
- `content/0.17.1/zh-cn/std/math/lcm.json`
- `content/0.17.1/zh-cn/std/math/modf.json`
- `content/0.17.1/zh-cn/std/mem.json`
- `content/0.17.1/zh-cn/std/meta.json`
- `content/0.17.1/zh-cn/std/multi_array_list.json`
- `content/0.17.1/zh-cn/std/os/linux.json`
- `content/0.17.1/zh-cn/std/os/linux/IoUring.json`
- `content/0.17.1/zh-cn/std/os/linux/bpf.json`
- `content/0.17.1/zh-cn/std/os/linux/seccomp.json`
- `content/0.17.1/zh-cn/std/os/uefi/tables/runtime_services.json`
- `content/0.17.1/zh-cn/std/os/wasi.json`
- `content/0.17.1/zh-cn/std/os/windows.json`
- `content/0.17.1/zh-cn/std/posix.json`
- `content/0.17.1/zh-cn/std/simd.json`
- `content/0.17.1/zh-cn/std/sort.json`
- `content/0.17.1/zh-cn/std/sort/block.json`
- `content/0.17.1/zh-cn/std/static_string_map.json`
- `content/0.17.1/zh-cn/std/tar.json`
- `content/0.17.1/zh-cn/std/tar/Writer.json`
- `content/0.17.1/zh-cn/std/unicode.json`
- `content/0.17.1/zh-cn/std/zig/Ast.json`
- `content/0.17.1/zh-cn/std/zig/AstGen.json`
- `content/0.17.1/zh-cn/std/zig/Zir.json`
- `content/0.17.1/zh-cn/std/zon/Serializer.json`
- `content/0.17.1/zh-cn/std/zon/parse.json`
- `content/0.17.1/zh-cn/std/zon/stringify.json`
