# The Lin Programming Language Specification

> **Status**: Draft for the Lin `0.23` series · **Authoritative text**: [spec.md](spec.md) (Chinese) · **English mirror**: this document
>
> **Related**: [Design Decisions & Rationale](decisions.md) · [Compiler Architecture](architecture.md) · [Roadmap](roadmap.md)

This specification defines tokens, grammar, static semantics and execution for Lin source files. Sections 2–8 cover tokens through control flow. Sections 9–12 define concurrency, low-level operations, compile-time configuration and runtime boundaries. Appendix A collects the grammar, Appendix B indexes diagnostics, and Appendix C defines program specifications and verification in Lin Spec. Ordinary Lin programs require no `.lins` files.

---

## 1. Overview and Notation

### 1.1 Positioning and Core Model

Lin combines static checking, local type inference, value semantics and explicit references. Three aspects determine how a program is checked.

- **Memory model**: Combines default value types (`struct`, `enum`, `Array[T, N]`) with tracing GC-managed references (`^T`). Non-memory resources are released explicitly with `defer`. Low-level code is isolated behind `unsafe`, unmanaged raw pointers (`*T`), `fixed`, `@NoGc`, and `bare` runtime-free mode.
- **Generics and polymorphism**: Declarative, 100% invariant generics `[T]`, `trait` bounds, and `dyn Trait` dynamic dispatch. Generic bodies are type-checked once at their declaration site against declared constraints.
- **Compile-time boundary**: Strongly typed attributes (`@Attr`), conditional compilation (`@When`), compile-time asset embedding (`@Embed`), and standalone-subprocess Source Generators.

### 1.2 Normative Terms

- **must / must not**: Mandatory rules; violations are compile-time errors or undefined behavior.
- **may**: Optional behavior.
- **Undefined behavior (UB)**: Triggered only by `unsafe` code or violated runtime preconditions; the compiler makes no guarantee about the result.
- **Implementation notes** describe the reference compiler. Cache layouts, concrete addresses, diagnostic wording and optimization choices are outside the cross-version interface. Examples take their omitted context from the surrounding rules.

### 1.3 EBNF Notation

Grammar productions use Extended Backus-Naur Form (EBNF) aligned with the Go Language Specification for straightforward extraction by external tools:

```ebnf
Production  = name "=" [ Expression ] "." .
Expression  = Term { "|" Term } .
Term        = Factor { Factor } .
Factor      = name | token [ "…" token ] | Group | Option | Repetition .
Group       = "(" Expression ")" .
Option      = "[" Expression "]" .
Repetition  = "{" Expression "}" .
```

- `name`: Non-terminal symbol.
- `token` (written `"..."`): Terminal symbol representing a literal character sequence in source code (keyword, operator, punctuation, or single character).
- `|`: Alternation (lowest precedence).
- `(...)`: Grouping; `[...]`: optional (0 or 1); `{...}`: repetition (0 or more).
- `(* ... *)`: Grammar comment.
- `…`: Inclusive character range (e.g., `"0" … "9"`).
- `sep`: Statement or item separator (Section 2.6).

### 1.4 Scope and compilation context

Interpret a source file in the context of its entry module, target, build mode, enabled package features and build parameters. These inputs select the files, imports and declarations to check before resolving names, types and reachable calls. Ordinary and test builds can expose different declarations from the same file. Comparisons between two checks must identify these inputs.

Paths under `core` and `std` refer to the libraries shipped with the toolchain. The text identifies interfaces that affect built-in types, language lowering and runtime behavior. Independently distributed community libraries such as Grove participate through ordinary dependencies and imports.

---

## 2. Source Representation and Lexical Elements

### 2.1 Encoding and Line Endings

- Source files are encoded in **UTF-8 (without BOM)** with the `.lin` extension.
- The canonical line ending is LF (`U+000A`); the lexer recognizes and normalizes CRLF (`\r\n`) at line ends and inside multiline strings.
- Whitespace consists of space (`0x20`), horizontal tab (`0x09`), carriage return (`0x0D`), and newline (`0x0A`). Except where it separates tokens or triggers automatic separation (Section 2.6), whitespace is ignored.

### 2.2 Comments

Lin supports four comment forms:

- **Line comments**: `//` through end of line (excluding the newline).
- **Item doc comments**: `///` (exact three slashes, not `////`) through end of line, attached to the immediately following declaration, field, variant, or method.
- **File/module doc comments**: `//!` through end of line; must precede all other tokens in the file.
- **Block comments**: delimited by `/*` and `*/`; **nesting is supported** (e.g., `/* a /* b */ c */`).

### 2.3 Identifiers

Identifiers name modules, types, traits, functions, variables, fields, variants, and labels:

```ebnf
ident       = ident_start { ident_cont } .
ident_start = "_" | "A" … "Z" | "a" … "z" | unicode_xid_start .
ident_cont  = ident_start | "0" … "9" | unicode_xid_continue .
```

Non-ASCII code points follow **Unicode UAX #31** (`XID_Start` and `XID_Continue` from Unicode 15.0.0), rejecting invalid UTF-8, surrogates, full-width punctuation, zero-width/bidi control characters, and emoji. Identifiers are compared by raw code points (no NFC/NFKC normalization), are case-sensitive, and must not be reserved keywords.

**Escaped identifiers**: A valid identifier may be wrapped in backticks (e.g. `` `match` ``, `` `in` ``, `` `true` ``) to use a name that collides with a reserved keyword (such as Protobuf / JSON / FFI fields and parameters). An escaped identifier lexes as a normal `ident` (whose text excludes the backticks), must satisfy the same ASCII / Unicode XID rules, cannot be empty or contain newlines/whitespace, and may not escape `self`, `Self`, or `_` (otherwise `LEX001`). `lin fmt` adds backticks around reserved words automatically and strips redundant backticks from ordinary identifiers.

### 2.4 Keywords

**Hard keywords (32)** are recognized by the lexer and cannot serve as unescaped identifiers. `is` introduces a pattern test. `as` introduces a cast or an import alias. Escape a field or variable with the same spelling as described in §2.3, for example `` `is` `` or `` `as` ``. `self` cannot be escaped.

```text
as        asm       box       break     const     continue  def
defer     else      enum      fixed     for       fun       if
import    in        internal  is        let       match     panic
pub       recover   return    select    self      spawn     struct
trait     try       unsafe    var
```

**Boolean literals** `true` and `false` produce boolean tokens and are excluded from the hard keyword count. Identifiers with these names also require escaping.

**Contextual keywords** (lexed as `ident`, recognized only in specific syntactic positions):

| Token | Valid Positions |
|---|---|
| `alias` | Top-level unified symbol alias declaration when followed by `ident` (covers types, traits, functions, constants, and globals) |
| `where` | Generic constraint clause on `trait`, `def`, `fun` (forbidden on `struct` / `enum`) |
| `dyn` | Trait object type `dyn Trait` |
| `file` | File-level attribute prefix `@file:Attr` |
| `out` | Output operand before an identifier in inline assembly, as in `asm(out x)` |
| `_` | Discard statement `_ = expr`, default `select` arm, wildcard pattern, ignored sequence rest `..._`, inferred `Array[T, _]` length |

> `Self` is a reserved type name (lexed as `ident`, referring to the enclosing `trait`/`def` receiver type; declaring `struct`/`enum`/`trait`/`alias` or a generic type parameter named `Self` is forbidden and reports `SEM060`). `null`, `nil`, and `none` are **not** keywords; they are ordinary identifiers.

### 2.5 Operators and Punctuation

**Punctuation (9)**: `(` `)` `{` `}` `[` `]` `,` `:` `@`

**Separators (2)**: `;` and `\n` when triggering automatic separation (Section 2.6).

**Operators (42, matched by longest prefix)**:

- 3-char: `<<=` `>>=` `...` `..=`
- 2-char: `..` `=>` `==` `->` `-=` `!=` `<=` `<<` `<-` `>=` `>>` `&&` `||` `??` `?.` `?[` `+=` `*=` `/=` `%=` `&=` `|=` `^=`
- 1-char: `+` `-` `*` `/` `%` `=` `<` `>` `!` `&` `|` `^` `~` `.` `?`

`?.` and `?[` are single tokens. In type position, `??T` is split by the parser into `Optional(Optional(T))`.

`#` is only valid as the delimiter of extended strings (`#"..."#`, `#"""..."""#`) or byte strings (`b#"..."#`); elsewhere it is a lex error.

### 2.6 Separators and Automatic Separation

1. **Automatic Separator Insertion (ASI)**: When `\n` immediately follows one of the tokens below, the lexer emits a logical separator `sep`:
   - an identifier or any literal (integer, float, string/interpolation end, char, bool, byte, byte string);
   - a closing delimiter `)`, `]`, or `}`;
   - a keyword `return`, `break`, `continue`, or `self`.
2. **Explicit semicolons**: `;` always emits `sep`. Consecutive `sep` tokens are deduplicated.
3. **Blocks and brace item lists**:
   - All item lists inside `{ ... }` (named `struct` fields, `enum` variants, named variant fields, `import { ... }`, anonymous `struct { ... }` types, `match` arms, `select` arms, struct/variant literals and patterns) **must be separated by newline or `;`**; trailing separators are allowed, and **`,` is forbidden**.
   - In a code block `{ stmt ... }`, a trailing expression produces the block's value iff it is **not** followed by an explicit `;`.
4. **Parenthesized and bracketed lists**: Lists inside `(...)` and `[...]` use `,` as separator; trailing commas are allowed.

**Continuation and branch boundaries.** An expression can continue onto a line beginning with `.` or `?.` when the operator starts strictly to the right of the current statement's initial column. A member name or tuple index must follow. An explicit `;` ends the statement. Recognizable next-arm patterns such as `.Variant =>`, `.Variant if` and `.Variant |` do not extend the chain. Place `else` on the same line as the preceding `}`. A line break produces `SYN014`.

```lin
fun Label(input: String) -> I64 {
    let n = input
        .Len()
    if n == 0 { 0 } else { n }
}
```

### 2.7 Literals

#### 2.7.1 Integer Literals

```ebnf
int_lit     = ( dec_lit | bin_lit | oct_lit | hex_lit ) [ int_suffix ] .
dec_lit     = dec_digit { dec_digit | "_" } .
bin_lit     = "0b" bin_digits .
oct_lit     = "0o" oct_digits .
hex_lit     = "0x" hex_digits .
int_suffix  = "i8" | "i16" | "i32" | "i64" | "i128" | "isize"
            | "u8" | "u16" | "u32" | "u64" | "u128" | "usize" .
```

- Radix prefixes are **strictly lowercase** (`0B`, `0O`, `0X` are lex errors).
- `0b`, `0o`, and `0x` require at least one valid digit; `_` separators may appear inside digit runs and are ignored.
- Decimal integers without `.`, `e`, or `E` may carry `f16`, `f32`, or `f64` (e.g., `1f16`, `1f32`), promoting them to float literals. Non-decimal integers cannot take float suffixes.
- Unsuffixed integer literals default to `I64`; when an explicit integer expected type is present, they adapt to the target type with compile-time range checking.

> **Implementation note.** The lexer checks whether binary and octal literals fit in `U128`. Later stages check hexadecimal and decimal text against the target type up to 128 bits.

#### 2.7.2 Floating-Point Literals

```ebnf
float_lit     = ( dec_float | hex_float ) [ float_suffix ] .
dec_float     = dec_lit "." dec_digits [ dec_exponent ]
              | dec_lit dec_exponent .
dec_exponent  = ( "e" | "E" ) [ "+" | "-" ] dec_digits .
hex_float     = "0x" hex_digits [ "." hex_digits ] bin_exponent .
bin_exponent  = ( "p" | "P" ) [ "+" | "-" ] dec_digits .
float_suffix  = "f16" | "f32" | "f64" .
```

- A decimal point `.` must be followed immediately by a digit, so `1.` lexes as `1` `.` and `1..2` lexes as `1` `..` `2`.
- Hexadecimal floats containing `.` must also include a binary exponent `p` or `P` (e.g., `0x1.8p-1`).
- Unsuffixed floating-point literals default to `F64`.

#### 2.7.3 String Literals and Interpolation

Single-line `"..."` and multiline `"""..."""` strings both support symmetric extended delimiters with any `N >= 0` `#` characters (e.g., `#"..."#`, `#"""..."""#`):

- **Single-line strings**: Must not contain unescaped `\n` or `\r\n`.
- **Multiline strings**:
  - The opening `"""` must be followed immediately by `\n` or `\r\n`.
  - The closing `"""` (and `N` `#`s) must stand alone on its line (only leading spaces or tabs). The newline immediately preceding the closing line is stripped, and `\r\n` is normalized to `\n`.
  - The leading whitespace of the closing line is stripped as the required common indentation prefix from every non-blank content line; blank lines emit `\n`.
  - A trailing `\` + `N` `#`s + optional horizontal whitespace + newline suppresses the newline.
- **Escape sequences** (triggered by `\` + `N` `#`s; when `N > 0`, a lone `\` is literal):
  - `\n`, `\r`, `\t`, `\\`, `\"`, `\'`, `\$`, `\0`
  - `\xHH`: 2 hex digits emitting a **raw `U8` byte** in strings
  - `\u{H...}`: 1–6 hex digits representing a Unicode scalar value (`<= 0x10FFFF`, non-surrogate), UTF-8 encoded
- **Interpolation** (triggered by `$` + `N` `#`s + `{expr}`, e.g., `${expr}`, `$#{expr}`):
  - Bare `$` (e.g., `"$100"`, `"$HOME"`) is kept verbatim.
  - `expr` must be `String`, `Bool`, `Char`, a built-in integer/float, `dyn ToString`, or a type implementing `ToString(self) -> String` (otherwise `SEM057`).
  - Forbidden inside `@NoGc` functions (`SEM041`).


#### 2.7.4 Character and Byte Literals

- **Character `'...'`**: Type `Char` (32-bit Unicode scalar value). Single-line, non-empty, holding one valid UTF-8 character or string escape (`\xHH` encodes as a Unicode code point).
- **Byte `b'...'`**: Type `U8`. Holds one ASCII byte (`< 0x80`) or byte escape (`\n`, `\r`, `\t`, `\\`, `\"`, `\'`, `\$`, `\0`, `\xHH`). `\u{...}`, non-ASCII bytes, and unknown escapes are lex errors.
- **Byte strings `b"..."` / `b#"..."#`**: Default type is read-only `Slice[U8]` (static-data zero-copy, `@NoGc`-compatible); conforms to `Array[U8, N]` or `Array[U8, _]` when expected. Supports `\` + `N` `#`s byte escapes; no interpolation, `\u{...}`, non-ASCII bytes, or `b"""..."""`. Raw newlines are permitted when `N > 0` and rejected when `N == 0`.

---

## 3. Modules, Packages, and Scope

### 3.1 Source Files and Directory-as-Module

- **Directories and modules.** The selected `.lin` files in one module directory share module-level declarations and need no module header. Subdirectories in the same package are distinct modules. Section 3.2 defines imports through package aliases and module paths.
- Directory discovery ignores entries starting with `.` or `_`. Ordinary builds skip `*_test.lin`. Commands that collect tests, including `lin check --include-tests`, can also load test sources and the current package’s development dependencies.
- A file consists, in order, of file documentation, file attributes, imports and top-level declarations, any of which may be absent. A late `@file:` or an `import` after an ordinary declaration produces `SYN003`. Use `@file:When` to exclude a whole file together with its imports.

```ebnf
SourceFile = { FileAttr sep } { ImportDecl sep } { TopItem sep } .
```

### 3.2 Imports and Same-Package Re-exports (`pub import`)

```ebnf
ImportDecl  = { Attr } [ "pub" ] "import" ModulePath [ "as" ident | "{" ImportItems "}" ] .
ModulePath  = ident { "." ident } .
ImportItems = ImportItem { sep ImportItem } [ sep ] .
ImportItem  = ident [ "as" ident ] .
```

- Supports namespace imports (`import std.os`), aliased imports (`import std.os as o`), and explicit selective imports (`import std.os { Args; Exit as OsExit }`).
- Selective import of a missing symbol reports `SEM032`; inaccessible symbols report `SEM031`.
- **Same-package explicit re-exports (`pub import mod.sub { A; B as C }`)** lower into the same unified `AliasMeta` resolution model as `alias` and enforce five hard boundaries:
  1. **Same-package explicit list only**: `pub import` is permitted only between submodules within the same `[package]` using an explicit symbol list (`pub import pkg.sub { A; B as C }`); cross-package re-exports are rejected (`SEM031`), and whole-module `pub import mod.sub`, `pub import mod.sub as m`, wildcard `*`, and `internal import` are rejected (`SYN001`).
  2. **Generic function forwarding boundary**: forwarding an unapplied generic function (without `[...]`, preserving polymorphism) is allowed; declaring `[T]` or partially applying type arguments to functions or constants is forbidden (`SEM032`).
  3. **Module-level symbols only**: only module top-level declarations (types, traits, functions, constants, globals, and aliases) may be re-exported; member paths such as `Enum.Variant`, `Struct.Method`, and `Struct.Field` are forbidden (`SEM032`).
  4. **Cycle detection and canonical identity erasure**: Pass 1 runs cross-file / cross-submodule DFS cycle detection and rejects any direct or indirect alias / re-export cycle (`SEM065`); semantic analysis erases every alias / re-export to its canonical target identity (`TypeId`, canonical trait, canonical symbol name), preserving the orphan rule (`SEM052`), duplicate trait impl checks (`SEM062`), `dyn Trait` identity equivalence, and `--hot-update` baseline compatibility with zero wrapper codegen.
  5. **No privilege escalation, `@When` guard compatibility, and extension-method isolation**: re-exporting a private or `internal` target as `pub` is forbidden (`SEM031`); re-exporting a `@When(...)`-gated target requires a compatible `@When(...)` guard (`SEM065`); `pub import` is treated as public module API and is exempt from `WARN004`; and `pub import` never implicitly leaks extension methods defined in the source submodule (callers must still explicitly import the extension module).
- The first path component can be the current package name or a dependency alias. A hyphen in a manifest name becomes an underscore in its import spelling. For example, package `my-kit` can use `import my_kit.sub` for its `src/sub` module. An import alias changes the local name without changing visibility.

### 3.3 Packages and Manifest (Summary)

A package is defined by `lin.toml`. The `[package]` table supplies `name` and an `entry` that defaults to `src`. Multiple `[[bin]]` tables can supply individual command names and entry points. Shared library modules remain importable through the package name. The following inputs affect resolution and conditional compilation.

- The `lin` field in `[package]` constrains the compiler version. A plain version specifies a minimum and an `=` prefix requires an exact match. A plain version in a dependency entry is exact.
- `[dependencies]` specifies ordinary dependencies. `"owner/name" = "^1.2.3"` uses the short name by default. `alias = { pkg = "owner/name", version = "1.2.3" }` selects an alias. A `path` is relative to its declaring manifest. `registry` selects a named index. Tables such as `[target.windows.dependencies]` apply only to matching targets.
- `[dev-dependencies]` applies to builds of the declaring package with development dependencies enabled. These edges are non-transitive. A workspace can declare entries under `[workspace.dependencies]` for members to adopt with `alias = { workspace = true }`. Members share the root `lin.lock`.
- `[features]` entries expand to local features and optional dependencies. `default` supplies the initial set. Explicit `--features` replaces the root set and `--features=` selects the empty set. A dependency selects features via its own `features` field. Matching root feature names do not propagate automatically. `BuildTarget.Feature("name")` queries the current package.
- One import name must resolve to a compatible package and version. Conflicts produce `PKG007`. Constraints include exact versions, `^`, `~`, `*` and comparator ranges. The lockfile records resolved sources and versions. `--locked` requires a matching lock, `--offline` disables network access and `--frozen` combines both.
- `bare`, `unsafe`, `shared`, `static`, `no_libc`, `hot_update` and `sourcemap` affect the runtime, default package checking context or output. Package-level `unsafe = true` leaves public function signatures unchanged. Section 10.5 describes bare-mode dependency checking.

### 3.4 Visibility

| Modifier | Visibility |
|---|---|
| *(none)* | Current module only |
| `internal` | Across subdirectories within the same `[package]`; hidden across packages |
| `pub` | Public across modules and packages |

- `struct` fields are module-private by default. Reading, writing, or directly constructing (by literal or positional syntax) a named `struct` containing non-public fields from another module reports `SEM031`.
- Anonymous `struct` fields are always public.
- Any visibility violation reports `SEM031`.
- `alias` follows the same three visibility levels: module-private (default), `internal alias` (accessible across submodules within the same `[package]`, hidden across packages), and `pub alias` (public). Escalating a private or `internal` target to `pub` via `pub alias` or `pub import`, or escalating a module-private target to `internal` via `internal alias`, is forbidden (`SEM031`).

### 3.5 Scope and Shadowing

- Local scope takes precedence over module and imported scopes.
- Local `let`, `var`, and `const` may shadow outer locals and parameters. Duplicate binding names within a single `let` destructuring pattern are forbidden.

Rebinding in the same block shadows the previous binding from the new binding onward. The new binding determines mutability. Leaving a block or loop restores outer bindings. Duplicate module functions, duplicate inherent blocks in a file and conflicting trait implementations produce `SEM062`. Duplicate integer enum discriminants produce `SEM075`.

> **Implementation note.** The reference compiler treats duplicate declaration kinds inconsistently. A later struct, enum, type alias or module constant may replace an earlier one. Programs should not rely on replacement.

### 3.6 Naming and Receiver Conventions

Casing follows syntactic role and does not change with `pub`:

- **Types, `trait`s, `enum` variants, functions, and methods**: always `PascalCase` (external platform or C ABI symbol names belong in the `@Extern("...")` string argument; Lin-side function identifiers must use `PascalCase` without underscores).
- **`struct` fields, parameters, local variables, and function-value bindings**: `camelCase`.
- **Constants (`const`)**: `SCREAMING_SNAKE_CASE`.
- **Acronyms and abbreviations**: Public identifiers use `PascalCase` for abbreviations (`Fs`, `Os`, `Io`, `Ip`, `Url`, `Utf8`, `Ascii`, `Http`, `Tcp`, `Udp`, `Dns`, `Gc`, `Cpu`, `Crc`, `Sha`, `Fnv`, `Irq`, `Eof`, `Wasi`, `Ios`, `Ohos`), except C ABI scalar prefixes `C*` (`CChar`, `CInt`, `CVoid`, `CFunc`, `CStr`) and compiler-builtin `BuildTarget.*` / `TargetOS` (`.MacOS`, `.FreeBSD`).
- **No module-prefix stuttering**: Regular core types and package-level functions omit the enclosing module name prefix (e.g., `json.Value`, `tls.Config`, `tls.Stream`, `gen.Phase`, `cpu.Feature`, `hot.Report`, `rand.Bytes`). Only error types (`*Error` / `*ErrorKind`, such as `IoError`, `JsonError`, `HttpError`) retain their module prefix so errors compose cleanly across modules.
- **Config structs vs builders**: Plain data configuration structs with default field values end in `*Config` (e.g., `fs.OpenConfig`, `http.ClientConfig`, `net.ListenConfig`, `json.ParseConfig`, `tls.Config`, `testing.PropConfig`) to avoid visual/completion confusion with `Option[T]`. Only stateful builders that assemble incrementally before `.Build()` use `*Builder` (e.g., `StringBuilder`).
- **Codecs vs streaming readers/writers**: Format codecs implementing `std.serde` are named `Encoder` / `Decoder`; low-level zero-DOM streaming token readers/writers are named `Reader` / `Writer` (e.g., `json.Reader` / `json.Writer`).
- **Receiver convention (`self` vs `var self`)**:
  - Read-only methods and GC heap-handle types whose outer handle fields are not reassigned (`List.Push`, `Map.Set`, `std.sync.{Once, Lazy, WaitGroup, RwLock}`) take `self`.
  - Methods that mutate value fields in place, advance cursors, write to backing buffers, perform state transitions/idempotent close, or operate on value types embedding atomic cells in place (`Close.Close`, `List.Pop`, `List.Set`, `io.Reader.Read`, `io.Writer.Write`, `std.bytes.Buffer` I/O, and `core.sync.{SpinLock, OnceFlag}`) take `var self`.

---

## 4. Types

### 4.1 Type Syntax and Precedence

```ebnf
Type        = PrefixType [ "!" PrefixType ] .
PrefixType  = ( "^" | "*" | "?" ) PrefixType | PrimaryType .
PrimaryType = TypeName [ "[" TypeArgList "]" ]
            | "dyn" TypeName [ "[" TypeArgList "]" ]
            | "(" Type ")"
            | "(" [ ParamTypeList ] ")" "->" Type
            | "struct" "(" [ TypeList ] ")"
            | "struct" "{" [ AnonFieldDecls ] "}" .
```

Precedence from highest to lowest:

1. Primary types (named, generic instantiation, `dyn Trait`, grouping `(T)`, function types, anonymous structs).
2. Prefix types (right-associative): `^T`, `*T`, `?T` (`??T` desugars to `?(?T)`).
3. `Result` type (**non-associative**): `T ! E`.

Thus `?T ! E` parses as `(?T) ! E`, `T ! ?E` as `T ! (?E)`, and `(A) -> B ! C` as `(A) -> (B ! C)`. Use `(T)` for grouping (e.g., `?(I64 ! String)`, `(A ! B) ! C`).

### 4.2 Primitive Scalars and `Unit`

- **Boolean**: `Bool` (`true`, `false`).
- **Signed integers**: `I8`, `I16`, `I32`, `I64`, `I128` (16 bytes, 8-byte aligned; provides `@NoGc` `FromParts(lo: U64, hi: I64) -> I128`, `Low() -> U64`, `High() -> I64`), `ISize` (pointer width, 32 or 64 bits); each provides built-in associated constants `MIN` and `MAX` (e.g. `I64.MAX`, `I128.MIN`, `ISize.MIN`).
- **Unsigned integers**: `U8`, `U16`, `U32`, `U64`, `U128` (16 bytes, 8-byte aligned; provides `@NoGc` `FromParts(lo: U64, hi: U64) -> U128`, `Low() -> U64`, `High() -> U64`), `USize` (pointer width, 32 or 64 bits); each provides built-in associated constants `MIN` and `MAX` (e.g. `U64.MAX`, `U128.MAX`, `USize.MAX`).
- **Floating-point**: `F16` (IEEE-754 binary16 half-precision, 2 bytes; provides `@NoGc` `FromBits(U16) -> F16` and `ToBits() -> U16`), `F32` (IEEE-754 binary32), `F64` (IEEE-754 binary64); each provides built-in associated constants `MIN`, `MAX`, and `EPSILON`.
- **Character**: `Char` (32-bit Unicode scalar value).
- **Unit**: `Unit` (sole value `.()` / `.{}`).
- **C ABI types** (`core.ffi`): `CVoid`, `CChar`, `CShort`, `CUShort`, `CInt`, `CUInt`, `CLong`, `CULong`, `CLongLong`, `CULongLong`, `CSize`, `CSSize` (mapped to native target ABI width).

### 4.3 `String`

`String` is a two-word read-only byte view `{ data, len }` (16 bytes on 64-bit, 8 bytes on 32-bit), layout-identical to `Slice[U8]`, UTF-8 by convention, and **not guaranteed to be NUL-terminated**.

- Slicing is O(1) zero-copy, indexed by byte, and does not panic on UTF-8 code-point boundaries.
- `Chars()` replaces invalid UTF-8 sequences with `U+FFFD`; strict validation and deep cloning live in `std.strings`.

### 4.4 Structs and Anonymous Structs

`struct` is a **value type**, copied by value by default:

```ebnf
StructDecl  = [ Vis ] "struct" ident [ TypeParams ] ( StructBody | TupleBody ) .
StructBody  = "{" [ StructField { sep StructField } [ sep ] ] "}" .
StructField = { Attr } [ Vis ] [ "let" ] ident ":" Type [ "=" Expr ] .
TupleBody   = "(" [ TupleField { "," TupleField } [ "," ] ] ")" .
TupleField  = { Attr } [ Vis ] [ "let" ] Type [ "=" Expr ] .
```

- **Named structs** (`struct Point { x: I64; y: I64 = 0 }`) and **tuple structs** (`struct Pair(I64, String)`, accessed via `.0`, `.1`) are nominal types.
- Empty named structs (`struct Empty {}`) require braces and remain distinct nominal types.
- Fields inherit mutability from their host binding by default; `let` (`let id: I64`) forbids mutating the field individually or passing it to a `var` parameter after construction (whole-struct reassignment on a `var` host remains allowed). Explicit `var` on fields is forbidden.
- **Anonymous structs** (`struct(I64, String)`, `struct { a: I64; b: String }`) use **structural equivalence** (named anonymous structs match field names and types in declaration order). Fields are always `pub` and disallow `let`/`var`, defaults, and attributes.
- Zero-field anonymous structs `struct()` and `struct {}` normalize to `Unit`.
- Value structs whose fields all support equality automatically support `==` and `!=`; named structs may override this via `def T: Eq`.

Explicit initializers take priority during construction. Omitted fields must have an applicable default. Immutability of a `let` field after initialization is independent of whether the containing binding can be reassigned. A `var p` may receive an entirely new value, but this does not permit writes to an individual `let` field of `p`.

### 4.5 Enumerations (`enum`)

`enum` is a value-type algebraic data type (ADT):

```ebnf
EnumDecl    = [ Vis ] "enum" [ "(" Type ")" ] ident [ TypeParams ] "{" [ EnumVariant { sep EnumVariant } [ sep ] ] "}" .
EnumVariant  = ident [ TupleVariant | StructBody | "=" Expr ] .
TupleVariant = "(" [ Type { "," Type } [ "," ] ] ")" .
```

- Supports unit variants (`Quit`), tuple variants (`Resize(I64, I64)`), and struct variants (`Click { x: I64; y: I64 = 0 }`, with optional defaults).
- **Fieldless integer-backed enums**: `enum(U32) FileMode { Read = 1; Write = 2 }`. The underlying integer type must be 64-bit or smaller (`enum(I128)` and `enum(U128)` are rejected with `SEM075`). Discriminants auto-increment from `0` and must be compile-time constants within range and unique (`SEM075`). Generic parameters and payloads are forbidden when a base type is specified. Extract via `mode as U32`; construct safely via the compiler-generated `E.FromRaw(n: Int) -> ?E`.
- Enums whose payloads all support equality automatically support `==` and `!=`.

### 4.6 Arrays `Array[T, N]` and Slices `Slice[T]`

- **`Array[T, N]`**: Fixed-length value array, stack/inline allocated, `@NoGc`-compatible. `N` must be a non-negative compile-time integer constant (literal or simple `const` arithmetic, `SEM072`). In local bindings initialized by a collection literal, annotations may omit args as `Array[T, _]` or `Array`.
- **`Slice[T]`**: Strictly read-only two-word `{ data, len }` contiguous view without capacity; cannot grow or mutate elements in place. Supports `[a..b]` sub-slicing and is `@NoGc` / `bare` compatible. See Section 9.3 for escape rules.
- **Views and copies.** Copying an `Array` copies its element values. Copying a `Slice` copies only the view. Read-only access through that view does not freeze the underlying storage through other aliases. With unchanged backing storage, after `let a = [1, 2, 3]`, `let b = a[0..2]` and `a[1] = 10`, the value of `b[1]` is `10`. An independent snapshot requires copying elements.

### 4.7 `Option[T]` (`?T`) and `Result[T, E]` (`T ! E`)

- `?T` is equivalent to `Option[T]` (`Some(T)` / `None`).
- `T ! E` is equivalent to `Result[T, E]` (`Ok(T)` / `Err(E)`).
- Construct the appropriate variant when assigning or returning a value, for example `let value: ?I64 = .Some(3)`. A bare `3` is not implicitly wrapped in `.Some(3)`. Logical semantics are independent of the encodings below.
- **Built-in `Option` niche layout optimizations**:

| Type | Size (64-bit) | `None` Encoding | FFI-safe |
|---|---|---|---|
| `?*T` / `?core.ffi.CFunc[F]` | 8 bytes | Null pointer `0` | Yes |
| `?^T` / managed container handles | 8 bytes | Null pointer `0` | No |
| `?String` / `?Slice[T]` | 16 bytes | `len = -1` | No |
| `?dyn Trait` | 16 bytes | Null `vtable` pointer `0` (`data` zeroed) | No |
| `?((A) -> B)` | 16 bytes | Null `fn` pointer `0` (`env` zeroed) | No |
| `?Enum` (payload-less, no base type) | 4 bytes | Variant-count sentinel | No |
| `?Char` | 4 bytes | Invalid scalar bit pattern | — |
| `?Bool` | 1 byte | Non-`0`/`1` bit pattern | — |

### 4.8 References, Pointers, and Function Types

- **GC-managed reference `^T`**: Non-null reference to a GC heap object created via `box Expr`. Supports single-level automatic dereferencing (`StripRef`) for field access and method calls. `def ^T` and pointer arithmetic are forbidden.
- **Unmanaged raw pointer `*T`**: Non-null raw pointer (nullable form `?*T`), never scanned by GC, with zero methods. `*Unit` and `*core.ffi.CVoid` correspond to C `void*`.
- **C function pointer `core.ffi.CFunc[F]`**: Constructed via `core.ffi.CFunc.Of(MyFn)`, nullable form `?core.ffi.CFunc[F]`, invoked inside `unsafe` (also provides `Addr(self) -> USize` and compile-time NUL-terminated literal `core.ffi.CStr(s)`).
- **Function and closure types**: `(P1, P2) -> Ret`. Parameters may carry `var` (e.g., `(var I64) -> Unit`), distinct from non-`var` signatures. Closures are GC-managed and share the same function type.

### 4.9 `trait` and `dyn Trait`

- `trait` declares a behavioral contract with optional supertraits (`trait Sub: Super1, Super2 {}`; cycles report `SEM073`), generic parameters (`trait Iter[T]`), and default method bodies.
- `dyn Trait` is a dynamically dispatched fat pointer (data pointer + vtable pointer); `dyn Sub` flattens supertrait methods.
- Conversion of a concrete value to `dyn Trait` is disallowed if a method of the trait or any supertrait mentions `Self` in a result or non-receiver parameter type. A `self` receiver alone does not impose this restriction. Static generic bounds can still use these methods.
- An associated function without a `self` receiver can be called through a type parameter under the corresponding bound. In this example the caller’s choice of `T` determines the result of `Make`.

```lin
trait FromInt {
    fun FromInt(n: I64) -> Self
}

fun Make[T](n: I64) -> T where T: FromInt {
    T.FromInt(n)
}
```

- `Any` is the built-in empty marker trait satisfied by all concrete types. Every `dyn` value supports `d.Is[T]() -> Bool` and `d.Downcast[T]() -> ?^T` via O(1) vtable `type_id` comparison; target type `T` must be a concrete type (cross-interface `dyn Trait` downcasting is rejected at compile time with `SEM050`).

### 4.10 Unified Symbol Aliases (`alias`)

```ebnf
AliasDecl = [ Vis ] "alias" ident [ TypeParams ] "=" Type .
```

`alias` is a contextual keyword (recognized at top-level declaration position when followed by `ident`, while remaining usable as an ordinary variable or field name). It shares the unified `AliasMeta` resolution model with `pub import mod.sub { A; B as C }` under three hard constraints:

1. **Right-hand side strictly reuses `Type` grammar (`ParseType()`)**: zero grammar ambiguity. A bare path (e.g. `sub.Foo` or `Bar`) transparently resolves to a type, trait, function, generic function, constant, or module-level global; a compound or generic type expression (e.g. `^T`, `?T`, `(I64) -> I64`, `List[T]`, `dyn Reader`) resolves strictly as a type or trait alias.
2. **Unified `AliasMeta` and canonical identity erasure**: all `alias` and `pub import` declarations register into `AliasMeta` in Pass 1, undergo cross-file / cross-submodule DFS cycle detection (`SEM065`), and erase to the target's canonical identity (`TypeId`, canonical trait, and canonical symbol name) in O(1) with zero wrapper functions. Member paths (`Enum.Variant`, `Struct.Method`, `Struct.Field`) are rejected (`SEM032`), `def Alias` is forbidden (`SEM066`), privilege escalation is forbidden (`SEM031`), and public/internal re-exports of `@When(...)`-gated targets require a compatible `@When(...)` guard (`SEM065`).
3. **Type parameters `[T]` restricted to types and traits**: only type aliases and trait aliases may declare `[T]` or supply generic arguments on the right-hand side (e.g. `pub alias StrMap[V] = Map[String, V]`). Functions, generic functions, and constants forbid `[T]` parameters and partial specialization (`SEM032`); generic functions are forwarded unapplied via bare path (e.g. `pub alias Id = sub.Identity`).

**`internal alias` visibility rules**: `internal alias` is visible across submodules within the same `[package]`, may target `pub` or `internal` symbols in the same package, is inaccessible across packages, and cannot be escalated to `pub` via `pub alias` or `pub import` (`SEM031`).

### 4.11 Generics and Invariance

- `struct`, `enum`, `trait`, `def`, and `fun` accept `[T, U]` generic parameters.
- Type parameters are invariant. Even when `T` implements a trait, `List[T]` cannot be implicitly treated as `List[dyn Trait]`.
- `where` clauses are allowed only on `trait`, `def`, and `fun` (forbidden on `struct` / `enum` / `alias`); inline bounds such as `[T: A]` are not supported, and multiple bounds are joined only with `&` (e.g., `where T: A & B`).
- Generic bodies are type-checked once at declaration; call sites instantiate signatures and verify bounds (`SEM061`).
- Receiver types and methods can declare separate type parameters. For `fun With[U](self, note: U) -> struct(T, U)` in `def[T] Reading[T]`, the call `r.With[String]("ok")` selects `U` while the receiver supplies `T`.
- A conditional implementation is available only if its `where` bounds hold after substitution. With `def[T] Wrap[T]: Tag where T: Tag`, the bound restricts the implementing instances of `Wrap`. Constraints do not circumvent implementation uniqueness checks.

---

## 5. Type Inference and Conversions

### 5.1 Propagating expected types

An annotated binding, parameter, field initializer, return position, branch or assignment destination can supply an expected type. The checker propagates this type to the expression being checked. Equality comparisons can also take context from a typed operand. When a `^U` is expected, `box` propagates `U` to its operand.

- **Value literals** `.{ ... }` / `.( ... )`: conform to named/generic/anonymous `struct` or `Unit` (filling default fields). Without an expected type, non-empty literals infer anonymous structs and empty `.()`/`.{}` infer `Unit`.
- **Implicit enum members** `.Variant` / `.Variant(...)` / `.Variant { ... }`: conform to the expected `enum`; error `SEM048` without an expected type.
- **Sequence literals** `[e1, e2, ...]`: conform to `List[T]`, `Set[T]`, `Slice[T]`, or `Array[T, N]` (length checked at compile time). Without context, non-empty defaults to `List[T]`; empty `[]` requires context (`SEM059`).
- **Map literals** `["k": v, ...]`: empty `[:]` requires `Map[K, V]` context (`SEM059`).
- **Unsuffixed numeric literals**: adapt to the expected numeric type with overflow checking (`SEM010`).
- **Container constructors**: `Array.Zero()`, `List.New()`, `Map.New()`, `Set.New()`, `Channel.New(...)`, `atomic.Ptr.Null()` infer type args from expected type; `alloc.Free(p)` and `Mutex.New(val)` infer from arguments.
- **Omitted local annotations**: `let s: Set = [1, 2]`, `let sl: Slice = [1, 2]`, `let arr: Array = [1, 2]`, `let buf: Array[U8, _] = [1, 2]`, `let mp: Map = ["a": 1]` are allowed only on local bindings initialized by a collection literal (`SEM059` elsewhere).

### 5.2 Implicit Conversions

Only the following controlled implicit conversions are permitted:

1. Structural equivalence between anonymous `struct` types.
2. When `dyn Trait` is expected, a value `T` or reference `^T` can convert implicitly if the concrete type implements the trait and the dynamic dispatch conditions of section 4.9 hold. `Any` accepts any concrete non-`dyn` type.
3. Unsuffixed integer/float literals (and pure-literal unary/binary expressions) adapting to an in-range target integer or float type; typed numeric values require explicit `as` casts.

### 5.3 Explicit `as` and Library Conversion Matrix

Every valid `expr as T` is a pure value or bit-pattern conversion; it **never accesses memory, never fabricates `^T`, and does not require `unsafe`**. Invalid casts report `SEM050`.

| Source | Target | Form | Notes |
|---|---|---|---|
| Numeric scalar (fixed-width int incl. `I128`/`U128` / `ISize` / `USize` / C int / `F16` / `F32` / `F64`) | Numeric scalar | `x as T` | Two's-complement truncation/extension and single-rounded IEEE-754 rounding (`F64 <-> F16` without double rounding) |
| `Bool` | Integer (`<Int>`) | `b as T` | `false -> 0`, `true -> 1` (any integer type, e.g. `I64`, `U8`) |
| Integer (`<Int>`) | `Bool` | **Forbidden** | Write `x != 0` (`SEM050`) |
| `Char` | Integer (`<Int>`) | `c as T` | Reads `U32` Unicode scalar value and truncates/zero-extends (e.g. `U32`, `I64`, `U8`) |
| `U8` | `Char` | `b as Char` | `0..255` are always valid Unicode scalars |
| `U32` (or integer cast `as U32`) | `Char` | `Char.FromCode(n)` | `as` forbidden (`SEM050`); returns `?Char` (`std.strings`) |
| Fieldless `enum` | Integer (`<Int>`) | `e as T` | Extracts discriminant with two's-complement truncation/extension (e.g. `U32`, `I64`) |
| Integer (`<Int>`) | `?enum(Int)` | `E.FromRaw(n)` | `as` forbidden; checked constructor returning `?E` |
| Payload `enum` / `struct` | Integer (`<Int>`) | **Forbidden** | Use `match` or field access (`SEM050`) |
| `T` / `^T` | `dyn Trait` | `x as dyn Trait` | Subject to section 4.9. A value is boxed, an existing reference can reuse its object |
| `dyn Trait` | `?^T` / `Bool` | `d.Downcast[T]()` / `d.Is[T]()` | O(1) vtable `type_id` check |
| `*T` / `CFunc[F]` | `*U` / `CFunc[G]` | `p as *U` / `p as CFunc[G]` | Bit-pattern reinterpret; deref/call requires `unsafe` |
| `*T` / `CFunc[F]` | Integer (`<Int>`) | `p as T` | Reads numeric address and truncates/extends, `@NoGc`-safe (`USize` recommended) |
| Integer (`<Int>`) | `*T` / `CFunc[F]` | `a as *T` / `a as CFunc[F]` | Bit-pattern construction; deref/call requires `unsafe` |
| `*T` / Integer | `^T` | **Forbidden** | Isolates managed and unmanaged heaps (`SEM050`) |
| Lvalue (stack var/field/array element) | `*T` | `unsafe &x` | Zero-allocation address, valid for current stack frame only |
| `^T` / `String` / `List[T]` / `Slice[T]` | `*...` | `fixed (x) { unsafe x.AsPtr() }` | Managed objects and slices require both `fixed` and `unsafe` |
| `Array[T, N]` | `Slice[T]` | `arr.AsSlice()` | Zero-copy view, `@NoGc`-safe |
| `String` | `?*U8` (NUL-terminated) | `std.ffi.ToCString(s)` | Heap-allocated copy with `\0` (`.None` on `\0` or OOM); free with `unsafe core.alloc.Free` |
| `*U8` / `*CChar` | `String` | `unsafe std.ffi.StringFromC(p)` | Copies into GC-managed `String` |
| Scalar | `String` | `x.ToString()` / `"${x}"` / `DebugString(x)` | No implicit `ToString` |
| `String` | `I64` / `U64` / `F64` | `I64.Parse(s)`, etc. | Strict parse returning `?T` (`std.strings`, no implicit `Trim()`) |

### 5.4 `?.`, `?[i]`, `??`, and `try`

- **Optional access.** The receiver of `expr?.field`, `expr?.Method(...)`, `expr?[i]` or `expr?[a..b]` must have type `?T` or the checker reports `SEM063`. Access short-circuits on `.None`. Access to a value of type `U` yields `?U`. A field already of type `?U` retains one optional layer under `?.`. An index into a present receiver is still bounds-checked.
- **`lhs ?? rhs`**: Requires `lhs` of type `?T` or `T ! E` (`SEM063`); right-associative, evaluates `rhs` lazily only on `None` / `Err`.
- **`try expr`**: Requires `expr` of type `?T` or `T ! E` matching the enclosing function's return type (`?U` or `U ! E`, `SEM064`). Unwraps `T` or returns early. Forbidden to exit `defer` or `recover` (`SEM055`).

```lin
struct Params { value: ?String }
fun Read(p: ?Params) -> ?String { p?.value }
```

`Read` yields `.None` both for a missing `p` and for an absent `p.value`. To distinguish these cases, match on the outer option first.

---

## 6. Declarations and Bindings

### 6.1 Constants and Variable Bindings

| Keyword | Scope | Mutability | Rules |
|---|---|---|---|
| `const` | Top level, `def` block, local | Compile-time constant | A constant expression can supply the type. An explicit annotation constrains it. `@Embed` and required `@BuildParam` use typed top-level declarations without an initializer (section 11.4) |
| `let` | Local | Runtime immutable | Forbids reassignment and mutating value fields/elements (`SEM016`); `let _ = expr` forbidden (`SEM070`); supports irrefutable destructuring `let .(a, b)` / `let .{ x }` / `let [a, b]` (`Array[T, N]` only) |
| `let` | Module top-level | Non-rebindable | Thread-safe sync types only (`core.atomic.*`, `Mutex[T]`, `Channel[T]`, `SpinLock`, `OnceFlag`, `Once[T]`, `Lazy[T]`, `WaitGroup`, `RwLock[T]`, or structs thereof; otherwise `SEM047`) |
| `var` | Local | Runtime mutable | **Bare `var` forbidden at module top level** |
| `unsafe var` | Module top-level | Runtime mutable | Read/write requires `unsafe` (`SEM040`); accepts `@ThreadLocal` |

`let` restricts reassignment of a binding. A copy of a `^T`, `List[T]` or another shared handle retains access to the same object or storage. Operations provided by such types can mutate shared state. A `let` field of a value type remains subject to section 4.4.

### 6.2 Functions and Parameters

```ebnf
FuncDecl    = [ Vis ] [ "unsafe" ] "fun" ident [ TypeParams ] "(" [ ParamList ] ")" [ "->" Type ] [ WhereClause ] [ Block ] .
ParamList = Param { "," Param } [ "," ] .
Param     = [ "var" ] ( "self" | ident ":" [ "..." ] Type ) | "..." .
```

- Only `@Extern` and `@Intrinsic` functions may omit their body.
- Omitting `-> Type` defaults to `Unit`.
- **Parameter mutability**: Immutable by default (explicit `let` forbidden). Use `var x: T` or `var self` for in-place mutation.
  - Non-`self` `var` parameters **must** be passed as `var <lvalue>` at the call site; non-`var` parameters **must not** (`SEM056`).
  - The argument must be a mutable lvalue (`SEM016`).
  - `var` parameters cannot be captured by closures or `spawn` (`SEM074`).
- **Typed variadics (`name: ...T`)**: Last parameter only on functions, methods, generic functions, and trait methods (cannot combine with `var` or lambdas, `SEM058`). Equivalent to `Slice[T]` inside the body. Call sites pack arguments into a stack-allocated read-only `Slice[T]`, or forward an existing `Slice[T]` in O(1) via `...expr` as the sole variadic argument.
- **C variadics (`, ...`)**: Last parameter only on bodyless `@Extern` functions with at least one fixed parameter; `...expr` spread is forbidden, and all arguments must be FFI-safe (`SEM043` / `SEM058`).
- Default parameter values and named call arguments are not supported.

### 6.3 `def` Blocks, Orphan Rule, and Extension Methods

```ebnf
DefDecl = "def" [ TypeParams ] TypeName [ "[" TypeArgList "]" ] [ ":" TraitList ] [ WhereClause ] "{" [ DefMember { sep DefMember } [ sep ] ] "}" .
TraitList = TraitRef { "," TraitRef } .
```

- **Inherent `def Type { ... }`**: Defines instance methods, associated functions, and associated `const`s. Unique per type within a single file (`SEM062`).
- **Trait `def Type: Trait1, Trait2 { ... }`**: Allows implementing multiple traits in one block. Each `(Type, Trait)` pair is globally unique (`SEM062`). Checked at declaration for missing methods, signatures, and supertraits (`SEM073`). A type's method namespace is flat; defining conflicting method names across `def Type`, `def Type: Trait`, or distinct generic trait instantiations (e.g., `ConvertTo[I64]` vs `ConvertTo[String]`) reports `SEM062` (rename or wrap in a newtype struct).
- **Orphan rule**: `def Type: Trait` must reside in the module defining either `Type` or `Trait`; blanket overrides are forbidden (`SEM052`). Types and traits imported via `alias` or `pub import` erase to their canonical identities first and cannot circumvent orphan-rule or duplicate-implementation checks (`SEM062`).
- **Extension methods**: Plain `def Type { ... }` may extend external or primitive types. Extensions are visible **only** within their defining module or modules that explicitly `import` it (`pub import` re-exports only the explicitly listed module-level symbols and never implicitly leaks extension methods from the source submodule). Inherent methods win; conflicting imports report `SEM051`.

### 6.4 Operator Traits

Only the following built-in, zero-type-parameter, homogeneous operator traits are exposed (those taking `Self` cannot be boxed as `dyn`):

| Trait | Operators | Notes |
|---|---|---|
| `Eq` | `==`, `!=` | Named `struct`/`enum` may override default structural equality |
| `Ord: Eq` | `<`, `<=`, `>`, `>=` | `Cmp(self, other: Self) -> Ordering`; implies `Eq` |
| `Add` / `Sub` / `Mul` / `Div` / `Rem` | `+` `-` `*` `/` `%` | Compound assignments desugar to these |
| `Neg` | unary `-` | — |
| `BitAnd` / `BitOr` / `BitXor` / `BitNot` | `&` `\|` `^` `~` | Compound assignments desugar to these |

`<<` and `>>` apply only to built-in integers (signed `>>` is arithmetic; unsigned `>>` is logical). Custom `Index` is not provided.

---

## 7. Expressions

### 7.1 Operator Precedence and Associativity

Highest to lowest (larger numbers bind tighter; values indicate relative order only):

| Prec | Assoc | Operators / Forms |
|---:|---|---|
| 17 | Left | Postfix: `.field`, `.0`, `.0.1`, `?.field`, `?.0`, `?[...]`, `(...)`, `[...]`, postfix `{...}` |
| 16 | Right | Unary symbols & value prefixes: `-`, `!`, `~`, `&`, `*`, `<-` (channel receive), `try`, `box` |
| 15 | Left | `as Type` |
| 14 | Left | `*`, `/`, `%` |
| 14 | Right | Scope prefixes: `unsafe`, `recover`, `spawn`, `fixed(...)` |
| 13 | Left | `+`, `-` |
| 12 | Left | `<<`, `>>` |
| 11 | Left | `&` (bitwise AND) |
| 10 | Left | `^` (bitwise XOR) |
| 9 | Left | `\|` (bitwise OR) |
| 8 | Left | `..` (half-open range), `..=` (inclusive range) |
| 7 | **Right** | `??` (null coalescing) |
| 6 | Left | `<`, `<=`, `>`, `>=` |
| 5 | Left | `==`, `!=`, `is Pattern` |
| 4 | Left | `&&` (short-circuit logical AND) |
| 3 | Left | `\|\|` (short-circuit logical OR) |
| 2 | Left | `<-` (channel send) |
| 1 | Right | `panic expr`, `return [expr]`, lambdas `=> expr` / `x => expr` / `(params) => expr` |

Assignment (`=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `|=`, `^=`, `<<=`, `>>=`) is a **statement**, not an expression, and cannot be chained.

### 7.2 Composite Literals and Construction

- **Value literals**: `.{ field: expr; ... }` and `.(e1, e2, ...)` (not restricted by header `suppressStructLit`).
- **Named struct/variant literals**: `Point { x: 1; y: 2 }`, `Event.Click { x: 1; y: 2 }` (no field-init shorthand `Point { x }`). Disallowed bare in `if`/`for`/`match` headers and `select` arms to avoid `{` ambiguity; wrap in parentheses or use `.{}`.
- **Collection and map literals**: `[e1, e2]`, `[]`, `["k": v]`, `[:]`. Mixing key-value pairs and plain elements in `[...]` is a syntax error.
- **Heap allocation (`box`)**: `box Expr` allocates on the GC heap and returns `^T`; expected type `^U` propagates into `Expr`.

### 7.3 Member Access, Auto-Deref, and Bracket Disambiguation

- **Single-level auto-deref (`StripRef`)**: `^T` and `*T` automatically dereference once for `p.field` and `p.Method()` (`*T` requires `unsafe`). `^^T` and `**T` do not auto-deref multiple levels; write `(*pp).field`.
- **Outer meta-method precedence**: Built-in methods on `^T` (e.g., `p.AsPtr()`) take precedence over inner `T` methods; write `(*p).Method()` to invoke the inner method explicitly.
- **Chained tuple indices**: `.0.1` splits into consecutive tuple index operations.
- **Bracket disambiguation (type args vs indexing/slicing)**: `base[...]` does not depend on identifier casing. When followed by a struct literal `{ ... }`, or when the top level of the brackets contains type-only syntax (`,`, `?`, `??`, `->`, prefix `^`, infix `!`, `dyn`, `struct`), it parses directly as explicit type arguments; `..` / `..=` parses as slicing. All other single-argument `base[X]` forms are disambiguated semantically from `base`'s resolved symbol: types, generic functions, and methods treat `X` as a type argument, while values (variables, constants, fields) treat `X` as an index (so Unicode identifiers such as `排序[I64](xs)` / `列表[i].name` and uppercase constants such as `TABLE[i].name` / `OPS[i](x)` are all unambiguous).

### 7.4 Lambdas and Trailing Lambdas

- **Arrow lambdas**: `=> expr`, `x => expr`, `var x => expr`, `(x: I64, y: I64) => expr`, `(x) => { ... }`.
- **Trailing lambdas**: `{ ... }` immediately after a call (empty `()` may be omitted when it is the sole argument, e.g., `Run { => ... }`, `Fold(0) { acc, x => ... }`); `=>` is required, supporting 0 parameters `{ => ... }` and any number of parameters `{ [var] x, [var] y => ... }` (no bare `{ body }` without `=>`).
- Closures capture outer variables lexically in a GC-managed environment; capturing `var` parameters (`SEM074`) or stack/parameter `Slice[T]` (`SEM077`) is forbidden.

### 7.5 Evaluation Order

- `&&` and `||` short-circuit.
- `??`, `?.`, and `?[` short-circuit / evaluate lazily.
- `if`, `match`, and `select` evaluate only the chosen arm.
- All other binary operators, call arguments, struct field initializers, and collection literals evaluate **left to right** in source order.

---

## 8. Statements and Control Flow

### 8.1 Expression Statements and Explicit Discard

- Any **non-`Unit`, non-diverging** expression used as a standalone statement (or as the tail of a `Unit` block) must be explicitly discarded with `_ = expr` (otherwise `SEM071`).
- `let _ = expr` is a semantic error (`SEM070`).

### 8.2 Conditionals (`if`), Pattern Expressions (`is`), and Deprecated `if let`

```ebnf
IfExpr = "if" ( "let" Pattern "=" Expr | Expr ) Block [ "else" ( IfExpr | Block ) ] .
```

- The condition must have type `Bool` (`SEM012`).
- When used as a value expression, all non-diverging branches must be compatible and an `else` branch is required.
- **Boolean pattern matching expression (`expr is Pattern`)**:
  - Has equality precedence (Section 7.1, level 5: tighter than `&&` / `||`, looser than `<` / `..` / `??` / `as` / `!`) and evaluates to `Bool`. Its right-hand side parses a full `Pattern` (including `|` or-patterns), so `a is .A | .B && cond` parses unambiguously as `(a is (.A | .B)) && cond`.
  - **Refutability (`SEM010`)**: `expr is Pattern` requires a **refutable** pattern; irrefutable patterns (such as `opt is x`, `x is _`, or `pair is .(a, b)`) report `SEM010`.
  - **Header `{` disambiguation (Rule 1)**: In `if`, `for`, and `select` headers (where bare named struct literals are suppressed via `suppressStructLit`), a named variant tail `.Variant { ... }` / `Enum.Variant { ... }` is not consumed after `is` so `{` unambiguously starts the block; wrap the expression in parentheses (e.g., `if (e is .Point{ x; y }) { ... }`, `if (e is .Point{ x: 1 }) && x > 0 { ... }`) or use an anonymous struct pattern `.{ ... }`. Inside parenthesized/delimited subpatterns (e.g., `.Some(.Point{ x; y })`) and in `match` guards (`pat if e is .Point{ x: 1 } => body`), no extra parentheses are needed.
  - **Flow-sensitive truthy binding scope**: All bindings introduced by `expr is Pattern` are immutable (shadowing an outer `var` yields an immutable binding) and propagate strictly along **truthy** paths:
    1. Right-hand side of `&&`: `a is .Some(x) && x > 0` and chained `a is .Some(x) && b is .Some(y) && x < y`;
    2. The `then` block of `if cond { ... }` (not `else` or `else if`);
    3. The body of a condition loop `for cond { ... }` (freshly re-bound on each iteration);
    4. The RHS of `&&` inside a `match` arm guard `pat if guard => body` and the arm's result expression `body`.
  - `||` and `!` keep bindings strictly internal to nested `&&` sub-expressions and **never export bindings outward** (no negated/falsy binding escape).
  - Duplicate binding names within a single pattern, across `&&` (e.g., `a is .Some(x) && b is .Some(x)`), or colliding with a `match` arm pattern `pat` in `pat if guard` report `SEM010`.
- **Deprecated `if let` (`WARN007`)**: `if let pat = expr { ... }` is deprecated and emits `WARN007` (prefer `if expr is pat { ... }`, safely auto-migrated by `lin fix`). During the transition period its semantics remain unchanged: bindings are immutable and scoped to the `then` block, and both `if let` and `for let` require **refutable** patterns (`SEM010`).

### 8.3 Pattern Matching (`match`)

```ebnf
MatchExpr = "match" Expr "{" [ MatchArm { sep MatchArm } [ sep ] ] "}" .
MatchArm  = Pattern [ "if" Expr ] "=>" Expr .
Pattern   = SinglePat { "|" SinglePat } .
SinglePat = "_"
          | [ "-" ] int_lit | str_lit | bool_lit | char_lit | byte_lit
          | ident
          | "." ident [ "(" [ PatList ] ")" | "{" [ NamedPatList ] "}" ]
          | ident "." ident [ "(" [ PatList ] ")" | "{" [ NamedPatList ] "}" ]
          | "." "(" [ TuplePatList ] ")"
          | "." "{" [ NamedPatList ] "}"
          | "[" [ SeqPatList ] "]" .
```

- Supports literals (no float or byte-string patterns), `_`, variable bindings, `|` or-patterns, `if` guards (`Bool`, `SEM012`), nested enum/tuple/struct patterns, and sequence patterns (`[a, b, ...rest]`, `[a, ...]`, `[a, ..._]`).
- Tuple and struct patterns match all fields strictly unless a trailing `...` is given. In irrefutable `let` destructuring, `[a, b]` applies only to `Array[T, N]`.
- Enum variant paths allow `Enum.Variant` or implicit `.Variant` (not `mod.Enum.Variant`).
- Pattern bindings are immutable.
- `match` must be **exhaustive** (`SEM076`); guarded arms do not count toward unconditional exhaustiveness.
- If several arms can match, the first arm in source order whose pattern matches and whose guard holds is selected. Pattern bindings are visible to that arm's guard and result; truthy bindings introduced by `expr is Pattern` in the guard are also visible in the arm's result and must not collide with the arm pattern (`SEM010`). A false guard continues to the next arm.
- Sequence elements match from the left. Without `...` the length must match exactly. A final `...` or `..._` ignores the remainder, while `...rest` binds it. Use `match` or `is` when the length depends on runtime data.

### 8.4 Loops (`for`) and Labels

```ebnf
ForExpr = [ ident ":" ] "for" ( Block
                              | "let" Pattern "=" Expr Block
                              | ident [ "," ident ] "in" Expr Block
                              | Expr Block ) .
```

- Supports infinite loops (`for { ... }`), condition loops (`for cond { ... }`, `Bool`, supporting truthy `is` bindings re-bound each iteration such as `for iter.Next() is .Some(v) { ... }`), deprecated `for let pat = expr { ... }` (emits `WARN007`, safely auto-fixable to `for expr is pat { ... }` via `lin fix`), and iteration (`for x in iter` / `for i, v in iter` over `List`, `Slice`, `Array`, `Set`, `Map`, and `Iter[T]`).
- Only `for` loops may be labeled (`label: for ...`). `break [label]` and `continue [label]` target the innermost or named loop (`SEM067` if undefined).
- `match` and `select` do not intercept `break` or `continue`.
- `lo..hi` excludes the upper bound, `lo..=hi` includes it. Iteration over an `Iter[T]` repeatedly calls `Next` for a `?T` and stops at `.None`. Both `for cond { ... }` (including `for expr is pat { ... }`) and deprecated `for let` re-evaluate their condition/scrutinee on each iteration and stop on the first false result or failed match.

### 8.5 Divergence, `return`, `panic`, and `recover`

- Control flow diverges on `return [expr]`, `break [label]`, `continue [label]`, `panic expr` (`expr` must be `String`, `SEM011`), and calls to `@NoReturn` functions.
- Diverging branches are skipped during `if`/`match` type merging; code after a diverging statement emits `WARN001`.
- `recover { ... }` and `recover expr` return `T ! String`, catching inner `panic` messages as `Err(String)` (zero GC closure allocation, `@NoGc`-safe).
- `return`, `break`, `continue`, and `try` are forbidden from exiting `recover` (`SEM055`).
- **Implementation limit**. The current `wasm32-wasi` backend can skip calls inside `recover` even when no `panic` occurs. Programs that rely on recovery need a target that implements this operation.

### 8.6 `defer`

- `defer expr`, including `defer { ... }`, registers an action for the current function. Repeated executions register separate actions.
- Deferred actions execute deterministically in **LIFO** order on normal return or `panic` unwinding.
- A `panic` inside a `defer` is caught by the outer unwind while remaining deferred actions continue to run.
- `return`, `break`, `continue`, and `try` are forbidden from exiting `defer` (`SEM055`).

In a loop, each execution of `defer` registers another action. Leaving one iteration does not run these actions. The example prints `done` followed by `2`, `1` and `0`. For cleanup at the end of every iteration, place the work of one iteration in its own function.

```lin
fun Visits() {
    for i in 0..3 {
        defer { Println("${i}") }
    }
    Println("done")
}
```

---

## 9. Concurrency and Memory Model

### 9.1 `spawn` and `Task[T]`

- `spawn expr` and `spawn { ... }` execute concurrently in a new coroutine and return `Task[T]`.
- `t.Join() -> T` waits for completion and returns the value; uncaught panics are rethrown at `Join`.
- `spawn recover { ... }` returns `Task[T ! String]`.
- `spawn` creates a task boundary. Captures obey closure and slice escape rules. Spawning does not wait for completion or guarantee completion in creation order. Code that depends on a result must synchronize, for example through `Join()` or a channel.
- Using `spawn`, `select`, or `<-` on a `!BuildTarget.HAS_THREADS` target reports `SEM065`.

### 9.2 Channels (`Channel[T]`), `<-`, and `select`

- `Channel[T]`, `Sender[T]`, and `Receiver[T]` are lightweight value handles to GC-managed state (reference semantics on copy/pass).
- **Blocking operations**:
  - Receive: `<-rx` returns `?T` (`None` when closed and empty).
  - Send: `tx <- val` returns `Unit ! ChanSendError`.
- **Non-blocking and close**: `TryRecv`, `TrySend`, and idempotent `Close`.
- `Close` ends successful sends. Already buffered values can still be received, followed by `.None` once drained. `Split()` separates the sending and receiving capabilities of the same channel into `Sender[T]` and `Receiver[T]`. With a bounded buffer a producer waiting for space and a consumer waiting for the producer to terminate before reading can deadlock.
- **Multiplexing (`select`)**:

```ebnf
SelectExpr = "select" "{" SelectArm { sep SelectArm } [ sep ] "}" .
SelectArm  = "_" Block
           | [ "let" Pattern "=" ] ( "<-" Expr | Expr "<-" Expr ) [ "if" Expr ] Block .
```

  - `select` arms do **not** use `=>` and require a `{ ... }` block body. `_` is an optional default arm (at most one, no `if` guard). Empty `select` or multiple `_` arms report `SEM060`.
  - When multiple arms are ready, one is selected; otherwise `select` blocks unless `_` is present.

### 9.3 GC Pinning (`fixed`) and `Slice[T]` Escape Rules

- **Non-moving tracing GC**: Managed objects do not relocate while alive (no concurrent compaction).
- **Collection and resources.** The native runtime supports concurrent marking. The managed WASM32 and JS runtimes support incremental collection. Collection strategy, amount of work and timing provide no program-level synchronization. Owners still release unmanaged memory, file descriptors and external handles explicitly.
- **Pinning scopes (`fixed`)**: `fixed (a, b, ...) { ... }` and `fixed (a, b, ...) expr` form lexical GC keep-alive boundaries guaranteeing targets remain alive until the scope exits (including nested synchronous calls, excluding newly created inner closures or `spawn`). `fixed` does not alter variable types, performs zero heap allocation, and is `@NoGc`-safe.
  - Targets must contain GC-managed storage (`^T`, `String`, `StringBuilder`, `Slice[T]`, `List`, `Map`, `Set`, `Channel`/`Sender`/`Receiver`, `Task`, `Mutex`, function/closure, `dyn`, or composites containing them); otherwise `SEM010`.
  - Direct `fixed (slice)` is allowed together with in-block `unsafe slice.AsPtr()` for zero-copy raw-pointer access: the GC traces `Slice[T].ptr` as an interior pointer to keep its backing heap object alive (empty or stack/static-backed slices are also valid; writing through a raw pointer into read-only backing memory remains UB).
  - `fixed` is tracked per variable/member path: calling `x.AsPtr()` requires `x` itself or an owning prefix (e.g., `fixed (obj)` covers `obj.buf`, `fixed (list)` covers `list[i]`) to be pinned in the enclosing scope; other unpinned variables or temporary expressions report `SEM040`.
  - Keeping an object live does not copy or transfer ownership of an external resource. A `fixed` scope around an asynchronous submission gives no liveness guarantee for a later callback.
- **`Slice[T]` escape rules (`SEM077`)**:
  - Slices originating from `Slice[T]` literals, non-`^T` stack `Array[T, N]` slicing/`.AsSlice()`, or propagated through composite literals/`?.`/`??`/`try`/branches/calls are tracked as **stack-origin slices**.
  - **Stack-origin slices** must not escape via return values, struct/enum/tuple literals, assignment to fields/indices/`*p`/globals, `box`, channels, heap containers, closures, or `spawn`.
  - **Non-`var` parameter slices** may be returned (the caller remains responsible for the backing storage lifetime), but must not escape into heap containers, field/index/`*p`/global assignments, `box`, channels, closures, or `spawn`.

### 9.4 Atomics and Data Races

- `core.atomic` provides `Bool`, `I32`, `U32`, `I64`, `U64`, `Ptr[T]`, and `Fence()` with interior mutability and cross-thread synchronization.
- Safe lazy global initialization uses `std.sync.Once[T]` / `Lazy[T]` (`self` receiver); `@NoGc`/bare-metal multi-core contexts use `core.sync.{SpinLock, OnceFlag}` (in-place atomic value structs whose mutating methods and `OnceFlag.Abort` take `var self` — never copy by value after construction, and pair `TryBegin()` with `defer { once.Abort() }`); ordinary mutable global state must be `unsafe var` (optionally `@ThreadLocal`).
- Concurrent unsynchronized accesses to the same memory location where at least one is a write constitute a data race; data races in `unsafe` or shared mutable raw memory are undefined behavior.

---

## 10. Unsafe Code, FFI, and Bare Mode

### 10.1 `unsafe` Boundaries and `unsafe fun`

- `unsafe { ... }` and `unsafe expr` enter an unsafe context.
- `@file:Unsafe`, `@Unsafe`, and package-level `lin.toml` `unsafe = true` place function bodies inside an unsafe context by default **without altering the external API contract** (`pub fun` remains safe to call; `pub unsafe fun` still requires `unsafe` at the call site). They only exempt `unsafe { ... }` blocks inside function/method bodies and **do not exempt declaration-side `unsafe fun` or `unsafe var`** (module-level mutable globals must still be declared `unsafe var`, otherwise `SYN004`).
- **`unsafe fun` (and `pub unsafe fun`)** declares an unsafe function with caller preconditions: call sites must be inside `unsafe`, while **the body itself is NOT automatically `unsafe`** — hazardous operations inside must still be wrapped explicitly.
- The following require `unsafe` (`SEM040`):
  - Calling `unsafe fun`, `@Extern` functions, `CFunc[F]` values, or `asm` / `core.mem.VolatileRead` / `core.mem.VolatileWrite` / `core.hint.Unreachable` / `Char.FromCodeUnchecked`;
  - Reading or writing module-level `unsafe var`;
  - Unary address-of `&lvalue` (forbidden on top-level functions and on managed heap object fields/elements bypassing `fixed`);
  - Raw pointer dereference `*p`, auto-deref `p.field` / `p.Method()`, indexing `p[i]`, pointer arithmetic `p + n` / `p - n` / `p1 - p2 -> ISize` (forbidden on `*Unit` / `*CVoid`);
  - Calling `.AsPtr()` (`^T`, `String`, `List[T]`, `Slice[T]`, and heap-resident `Array[T, N]` must also be inside `fixed`);
  - Calling `List[T].SetLen(newLen)` (`@NoGc`-safe; element type `T` must not contain GC-managed pointers, otherwise `SEM041`; panics at runtime if `newLen < 0 || newLen > cap`).

### 10.2 Undefined Behavior (UB)

The following trigger undefined behavior (only reachable when `unsafe` operations violate preconditions):

- Dereferencing a null, dangling, misaligned, or out-of-bounds raw pointer;
- Violating preconditions of an `@Extern` or `unsafe fun`;
- Freeing a pointer not allocated by the matching allocator, or double-freeing;
- Accessing a collected managed object through a raw pointer obtained via `.AsPtr()` outside an active `fixed` scope;
- Passing an invalid Unicode scalar to `Char.FromCodeUnchecked`;
- Writing to read-only static memory (such as `String` or `b"..."` backing `.rodata`);
- Constructing an invalid `Bool` or `enum` discriminant via `unsafe` and passing it to safe code.

### 10.3 C FFI and FFI-Safe Types

- `@Extern("symbol", lib: "...", abi: "...", blocking: false)` declares an external C symbol, optional library, optional calling convention (`abi` accepts `""` / `"c"` for the target's default C ABI, and `"win64"` / `"sysv64"` for cross-ABI calls on `x86_64`; unknown `abi` reports `SEM044`, `"win64"` / `"sysv64"` on non-`x86_64` reports `SEM065`), and optional blocking flag (`blocking: true` wraps calls with `lin_nat_gc_enter_blocking`/`exit_blocking` to avoid stalling STW or starving `P`s while preserving integer and floating-point arguments/returns, `blocking: false` opts out; supported only on non-variadic functions/methods with at most 6 parameters and the target's default C ABI — rejected on `GlobalVar`, C varargs, `> 6` parameters, or explicit cross-ABI with `SEM047`); implies `@NoGc` and caller-side `unsafe`.
- `@Export("symbol", abi: "...")` exports a C-visible symbol (the symbol name must be pure ASCII; `abi` follows the same rules as `@Extern`); forbidden on generic functions, `def` methods, bodyless functions, or combined with `@Extern` (`SEM060`).
- `@ReprC` applies to `struct` (all fields must be FFI-safe) and fieldless `enum(Int)` (must declare a 64-bit or smaller integer base type); otherwise `SEM042`.
- **FFI-safe types**: 64-bit or smaller fixed-width integers (`I8`–`I64`, `U8`–`U64`)/`ISize`/`USize`/`core.ffi` C integers, `F32`/`F64`, `Bool`, `Unit`/`CVoid`, `*T`, `?*T`, `CFunc[F]`, `?CFunc[F]`, `@ReprC struct`, `@ReprC enum(Int)` (e.g., `std.ffi.GcHandle`), and `Array[T, N]` of FFI-safe elements. **`F16`, `I128`, and `U128` are NOT FFI-safe** (C compilers and platforms do not agree on register ABIs for `_Float16`/`__fp16` and `__int128`): pass `U16` bits (`ToBits`/`FromBits`), a `@ReprC struct { lo: U64; hi: U64 }` (`FromParts`/`Low`/`High`), or pointers `*F16`/`*I128`/`*U128` across FFI boundaries. Non-FFI-safe types in `@Extern`/`@Export` signatures, C varargs, or exported globals report `SEM043` (`SEM042` inside `@ReprC struct`).
- **C variadics on Apple ARM64.** On `aarch64-macos` and `aarch64-ios`, variadic arguments following the last fixed parameter are passed on the stack. Casting a variadic symbol such as `open` to a fixed-signature `CFunc[F]` does not preserve the required calling convention. Use an `@Extern` declaration ending in `, ...` or a wrapper with a matching fixed signature.

### 10.4 Inline Assembly and Low-Level Primitives

- Inline assembly uses the standalone hard-keyword syntax `asm [(items...)] { ... }`: `{ ... }` is a brace-balanced raw text block, newline or `;` separated, supports `//` comments, defaults to `volatile`, requires `unsafe` (`SEM040`), is `@NoGc`-safe, and does not trigger lexer errors on foreign-arch syntax inside inactive `@When` branches. Parenthesized items support comma-separated operands (input `x`, in-out `var x`, output `out x`; integer/`Bool`/`Char`/pointer/`CFunc` types; `var`/`out` require mutable bindings `SEM016`; referenced as `${x}` in the body and allocated to physical registers), clobber strings (`"memory"`, `"cc"`, and architecture register names; x86_64 also maps 16/8-bit sub-register aliases such as `"al"`, `"ax"`, `"dx"` to their parent 64-bit GPR), and options `.Pure` (cannot combine with `"memory"`, `SEM044`) and `.NoReturn` (diverging expression satisfying `@NoReturn`). Native machine code is emitted directly from the controlled instruction table (barriers/system ops, x86_64/ARM64/RV64/LA64 register, shift, timer & memory ops, and raw `.byte`/`.hword`/`.word`; MCU bare-metal backends `riscv32-none`/`riscv64-none`/`thumbv7em-none` currently support operand-free ops and raw directives; unsupported text or operands report `BE002`):
  - **x86_64 system, privileged, and port I/O mnemonics (canonical Intel syntax strictly)**:
    - Zero-operand system/flag ops: `rdmsr`, `wrmsr`, `swapgs`, `iretq`, `sysretq`, `retfq`, `pushfq`, `popfq`, `cld`, `std`;
    - Descriptor tables, TLB, and TSS: `lgdt [base ± imm]`, `sgdt [base ± imm]`, `lidt [base ± imm]`, `sidt [base ± imm]`, `invlpg [base ± imm]`, `ltr reg`, `str reg` (`ltr`/`str` accept both 16-bit `ax..r15w` and 64-bit `rax..r15` register names);
    - Control and segment registers: `mov reg, cr0/cr2/cr3/cr4/cr8`, `mov cr0/cr2/cr3/cr4/cr8, reg`, `mov ds/es/fs/gs/ss, reg`, and `mov reg, cs/ds/es/fs/gs/ss` (`mov cs, reg` is strictly rejected with `BE002`);
    - Port I/O: `in al/ax/eax, dx`, `out dx, al/ax/eax`;
    - Displacement and segment-prefixed memory ops (canonical Intel syntax only; non-standard `[gs:...]` / `[fs:...]` is rejected with `BE002`): `mov reg, [base ± imm]` / `mov [base ± imm], reg`, `mov reg, gs:[imm]` / `mov gs:[imm], reg`, `mov reg, fs:[imm]` / `mov fs:[imm], reg`, `mov reg, gs:[base ± imm]` / `mov gs:[base ± imm], reg`, and `mov reg, fs:[base ± imm]` / `mov fs:[base ± imm], reg` (signed 32-bit displacements);
    - Indirect control transfer and effective-address ops: `call reg` and `jmp reg` (64-bit GPRs `rax..r15` only; 16-bit registers are rejected with `BE002`), plus `lea reg, [rip ± imm]` and `lea reg, [base ± imm]` (signed 32-bit displacements; `lea` strictly rejects `gs:`/`fs:` segment prefixes with `BE002`);
    - FPU/SSE state save and restore: `fxsave`, `fxrstor`, `fxsave64`, and `fxrstor64`, accepting memory operands `[base ± imm]` as well as segment-prefixed `gs:[imm]`, `fs:[imm]`, `gs:[base ± imm]`, and `fs:[base ± imm]` (signed 32-bit displacements; register operands are rejected with `BE002`).
- `SizeOf[T]()`, `AlignOf[T]()`, `OffsetOf[T]("field") -> I64`, and `TypeId[T]() -> U64` are safe, `@NoGc` compile-time layout and type-identity primitives (`TypeName[T]() -> String` returns the human-readable type name).
- `core.mem.VolatileRead` / `core.mem.VolatileWrite` perform volatile memory access (require `unsafe`).
- `@Align(N)` (`N` positive power of 2, `SEM065`) sets alignment; `@Section(".name")` (must start with `.`, `SEM065`) places symbols in a section; `@Used` prevents DCE pruning of unreferenced functions/methods/globals; `@Packed` removes inter-field padding and sets default alignment to 1 (dereferencing a raw pointer taken to an unaligned field is UB; use `core.mem.ReadUnaligned`/`WriteUnaligned`); `@Union` defines an untagged union `struct` (all fields at offset 0, forbids GC pointers or empty structs `SEM042`, literal initializes at most 1 field, no `==`/`!=`, reading a field requires `unsafe` `SEM040`, writing is safe); `@Interrupt("vector")` (`vector: String`, invalid vector reports `BE006`) defines a bare-metal interrupt handler implying `@NoGc` (`SEM066`) across all 6 bare-metal architectures:
  - All architectures accept free function signature `() -> Unit`; `x86_64` (`x86_64-none` / `x86_64-uefi`) also accepts `(frame: *U64) -> Unit` and `(frame: *U64, errCode: U64) -> Unit`;
  - `x86_64`: no-error-code vectors (`""`/`"default"`/`"irq"`/`"DE"`/`"DB"`/`"NMI"`/`"BP"`/`"OF"`/`"BR"`/`"UD"`/`"NM"`/`"MF"`/`"XM"`/`"XF"`/`"VE"` and non-error-code numbers `"0"`..`"255"`) save all 15 GPRs (`RAX..R15`), execute `cld`, enforce 16-byte stack alignment, and return via `iretq`; error-code vectors (`"error_code"`/`"DF"`/`"TS"`/`"NP"`/`"SS"`/`"GP"`/`"PF"`/`"AC"`/`"CP"`/`"SX"` and `"8"`/`"10"`/`"11"`/`"12"`/`"13"`/`"14"`/`"17"`/`"21"`/`"29"`) pop the 8-byte CPU error code (`add rsp, 8`) after restoring GPRs before `iretq`; implicit SSE/AVX is disabled (explicit FP/SIMD without `--soft-float` reports `BE008`);
  - `aarch64` (`""`/`"default"`/`"sync"`/`"irq"`/`"fiq"`/`"serror"`): saves caller-saved GPRs (zero FP/NEON instructions for integer ISRs, safe with `CPACR_EL1.FPEN=0`) and returns via `eret`;
  - `loongarch64` (`""`/`"default"`/`"irq"`/`"exception"`): saves all caller-saved GPRs (zero FP/LSX instructions for integer ISRs, safe with `EUEN.FPE=0`) and returns via `ertn`;
  - `riscv64` / `riscv32` (`mret` / `sret`) and `thumbv7em` (Cortex-M hardware exception stacking and vector table, e.g., `@Interrupt("SysTick")`, `@Interrupt("IRQ0")`).
- `core.mem` (a zero-import leaf module) provides `Copy`/`Move`/`Set`/`Zero`/`Equal` (8-byte `U64` word loops), `CheckedAlignUp`/`IsPowerOfTwo`, and `unsafe` low-level primitives: `Uninit[T]()` (skips stack zeroing; rejects types containing GC pointers `SEM041`; reading unwritten bytes is UB), `BitCast[To, From](val)` (compile-time equal-size check `SEM010`), `ReadUnaligned[T](ptr)`, and `WriteUnaligned[T](ptr, val)` (byte-wise load/store for unaligned addresses or `@Packed` fields).
- `core.hint.Unreachable()` must be called inside `unsafe` (`SEM040`), diverges semantically (satisfies `@NoReturn` and branch convergence), and lowers to `IrTerm.Unreachable`; executing it at runtime is UB.

### 10.5 `@NoGc` and `bare` Mode

- **`@NoGc` (`SEM041`)**: Function/method `@NoGc` and `@file:NoGc` (implied by `@Bare`, `@PanicHandler`, `@Interrupt`, `@Naked`, `@Extern`) forbid GC heap allocations and calling non-`@NoGc` functions/methods:
  - Operations that allocate managed storage are prohibited, including `box`, capturing closures, `spawn`, string concatenation and interpolation, managed collection literals and conversions that need dynamic boxing. Calls must satisfy the `@NoGc` requirement.
  - Value options and results, static generics, `match`, `try`, `defer`, fixed arrays, slices and conforming `core` APIs remain available. `@NoGc` permits explicit unmanaged allocation. See section 11.6 for additional allocation, blocking and unsafe-call checks.
- **Runtime-free builds.** `bare = true`, `--bare`, `@file:Bare`, or bare-metal targets (`*-none` excluding `wasm32`/`js`, `*-uefi`) disable the GC and scheduler; functions are checked under `@NoGc`. Importing `std` or `std.*` in `bare` mode (`BuildTarget.IS_BARE == true` or `@file:Bare`) is rejected at compile time with `SEM065` (use `core.*` instead), and host runtime operations such as `Println` likewise report `SEM065`. Dual-mode libraries may isolate hosted implementations under `@file:When(!BuildTarget.IS_BARE)`; code remaining after conditional compilation must satisfy the current target’s restrictions, including the bans on unguarded GC operations and `import std.*`.
- Consult the target’s capability flags. Default `wasm32-none` and `js-none` builds have managed runtimes (`BuildTarget.IS_BARE == false`) and allow `import std.*` despite the target suffix (passing `--bare` explicitly still enters `bare` mode and rejects `import std.*`). Section 12.1 describes runtime-free firmware and UEFI entry points.
- **`x86_64` bare-metal kernel safety and `--soft-float`**: `x86_64-none` and `x86_64-uefi` emit zero Red Zone (`[rsp - disp]`) accesses, disable Windows-style `>= 1536`-byte guard-page stack probing, and disable implicit SSE/AVX (`movups`/`xorps`) in memory copy/zero paths by default (using pure-GPR loops), ensuring pure-integer kernels never fault when FPU/SSE is disabled (`CR0.TS=1`). With `--soft-float` (matching `riscv64-none`, `riscv32-none`, and `thumbv7em-none`), scalar `F32`/`F64` parameter passing, returns, arithmetic, comparisons, negation, and casts lower through software IEEE-754 helpers in GPRs with zero XMM/YMM/VEX/EVEX instructions (unsupported hardware SIMD/FP ops report `BE008`).

---

## 11. Attributes, Conditional Compilation, and Metaprogramming

### 11.1 Attribute Syntax and Custom `@Attribute`

```ebnf
Attr     = "@" [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
FileAttr = "@" "file" ":" [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
AttrArgs = AttrArg { "," AttrArg } [ "," ] .
AttrArg  = [ ident ":" ] Expr .
```

- Attribute groups `@Attr { decl1; decl2 }` flatten and propagate `@Attr` to each member declaration.
- File attributes precede imports and declarations. `@file:NoGc`, `@file:Bare`, `@file:Unsafe`, `@file:Suppress`, `@file:HotUpdate` and `@file:When` propagate relevant constraints to declarations or control inclusion of the file.
- Arguments may be positional or named and must be compile-time constants (`SEM046` undefined, `SEM047` invalid argument, `SEM068` invalid target, `SEM069` duplicate).
- Annotating a `struct` with `@Attribute` defines a custom attribute (`Attribute` is a built-in `struct` with optional fields `targets: Slice[AttrTarget] = [.All]` and `allowMultiple: Bool = false`, e.g., `@Attribute(targets: [.Func])`). Custom attribute fields must be compile-time constant scalars, `String`, fieldless `enum`, or slices thereof (`SEM045`); field defaults distinguish optional fields.
- `AttrTarget` variants: `All`, `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Field`, `Const`, `GlobalVar`, `TypeAlias`, `Param`.

### 11.2 Attributes recognized by the language, libraries and tools

The table covers compiler attributes and the `serde` and `audit` attributes that require their respective imports. Placement, repeatability and the phase that consumes an attribute are distinct.

| Attribute | Targets | Repeatable | Description |
|---|---|:---:|---|
| `@Attribute(targets, allowMultiple)` | `Struct` | No | Defines a custom attribute type |
| `@Test` | `Func` | No | Marks a test function (`()` or `^testing.Test`) |
| `@Bench` | `Func` | No | Marks a benchmark function (`()` or `^testing.Bench`) |
| `@Fuzz` | `Func` | No | Marks a fuzz target function (`^testing.Fuzz`; `lin test` replays seeds by default, `lin fuzz` runs coverage-guided fuzzing) |
| `@NoGc` | `Func`, `Method` (and `@file:`) | No | Forbids GC heap allocation |
| `@Bare` | `Func`, `Method` (and `@file:`) | No | Runtime-free mode; implies `@NoGc` |
| `@Unsafe` | `Func`, `Method` (and `@file:`) | No | Body defaults to `unsafe` context |
| `@PanicHandler` | `Func` | No | Single global uncaught-panic handler (`()` or `(String)` -> `Unit`); implies `@NoGc` |
| `@NoReturn` | `Func`, `Method` | No | Never returns (`Unit` `SEM053`, all paths diverge `SEM054`) |
| `@Inline(enable: Bool = true)` | `Func`, `Method` | No | Inlining hint/suppression |
| `@Cold` | `Func`, `Method` | No | Cold-path hint (suppresses inlining by default, symmetric to `@Inline`) |
| `@TailRec` | `Func`, `Method` | No | Guaranteed self-tail-recursion: statically requires all self-calls to be in tail position with no `var` parameters or `defer`/`recover` (otherwise `SEM066`), and unconditionally lowers them to an O(1)-stack loop in IR even under `--opt=none` |
| `@HotUpdate` | `Func`, `Method` (also `@file:`) | No | Select a function, method or file for a hot-update build. A manifest can opt in the whole package |
| `@Weak` | `Func`, `Method`, `GlobalVar` | No | Weak symbol (emits `STB_WEAK` in bare-metal ELF32/ELF64 `.symtab`, ELF64 `.dynsym`, and `.a` archives; metadata-only on PE/Mach-O/WASM/JS) |
| `@Deprecated(message: String = "", replace: String = "", since: String = "", errorSince: String = "", level: DeprecationLevel = .Warning)` | `Struct`, `Enum`, `Trait`, `Func`, `Method`, `Field`, `Const`, `GlobalVar`, `TypeAlias` | No | Marks deprecated: emits `WARN003` (with migration `help` from `replace`), or escalates to compile error `SEM079` when `level: .Error` or declaring package/stdlib version reaches `errorSince` (SemVer validated) |
| `@Export(symbol: String = "", abi: String = "")` | `Func`, `Method`, `GlobalVar` | No | Exports a C ABI symbol with optional `"c"` / `"win64"` / `"sysv64"` calling convention (`SEM060` / `SEM044` / `SEM065`) |
| `@Extern(symbol: String = "", lib: String = "", abi: String = "", blocking: Bool = false)` | `Func`, `Method`, `GlobalVar` | No | Declares external C symbol, library, optional calling convention, and optional blocking flag (`blocking: true` on non-variadic default-ABI functions/methods with ≤6 params only); implies `@NoGc` and caller `unsafe` |
| `@ThreadLocal` | `GlobalVar` | No | Module-level `unsafe var` only (`SEM046`) |
| `@Interrupt(vector: String = "")` | `Func` | No | 6-arch bare-metal interrupt handler (`() -> Unit` on all arches; `x86_64` also allows `(frame: *U64) -> Unit` / `(frame: *U64, errCode: U64) -> Unit`); implies `@NoGc` (`SEM066` / `BE006`) |
| `@Naked` | `Func`, `Method` | No | Naked function (implies `@NoGc` and `@Unsafe`, zero prologue/epilogue/implicit `ret`, single `asm { ... }` body only `SEM066`, composable with `@Section`) |
| `@Align(bytes: I64)` | `Struct`, `GlobalVar` | No | Explicit alignment in bytes (positive power of 2, `SEM065`) |
| `@Section(name: String)` | `Func`, `GlobalVar` | No | Output section name (must start with `.`, `SEM065`) |
| `@Used` | `Func`, `Method`, `GlobalVar` | No | Prevents DCE pruning of unreferenced symbols |
| `@Packed` | `Struct` | No | Removes inter-field padding (align 1; use `ReadUnaligned`/`WriteUnaligned` for unaligned fields) |
| `@Union` | `Struct` | No | Untagged union (forbids GC pointers `SEM042`, reading fields requires `unsafe` `SEM040`) |
| `@Embed(path: String, optional: Bool = false)` | `Const` | No | Compile-time asset embedding (`SEM065`) |
| `@BuildParam(name: String)` | `Const` | No | Compile-time build parameter injection (`CLI -P/--param` > `lin.toml [params]` > code default; omit `=` to mark required, `SEM065`) |
| `@Suppress(codes: Slice[String])` | `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Const`, `GlobalVar`, `TypeAlias` (and `@file:`) | **Yes** | Locally suppresses the listed warning diagnostic codes (only warning-severity codes such as `WARN001`–`WARN007` and `AUD005`; error or unknown codes report `SEM047`) |
| `@GlobalAllocator` | `GlobalVar` | No | Designates the global unmanaged allocator (type must implement `core.alloc.Allocator` with `@NoGc` methods; at most one per program, `SEM064`; overrides the `@Weak` default hooks at link time) |
| `@When(cond: Bool)` | `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Const`, `GlobalVar`, `TypeAlias` (and `@file:`) | **Yes** | Conditional compilation pruning |
| `@ReprC` | `Struct`, `Enum` | No | C ABI compatible layout (`SEM042`) |
| `@Intrinsic` | `Struct`, `Enum`, `Func`, `Method` | No | Compiler intrinsic; restricted to `core`/`std` (`SEM078`) |
| `@Derive(traits: Slice[DeriveTrait])` | `Struct`, `Enum` | No | Automatically derives `.Ord` and/or `.ToString` (`SEM061` if any field or variant payload lacks the trait) |
| `@serde.Serializable(renameAll: Naming = .None, denyUnknown: Bool = false)` | `Struct`, `Enum` | No | `std.serde` serialization Source Generator marker (emits in-module `serde.Serialize`/`Deserialize`, paired with `@serde.Field`) |
| `@serde.Field(rename, skip, skipIfNone, default)` | `Field` | No | Set the serialized key, skip a field, omit absent options when encoding or enable a missing-field default. The name defaults to the empty string and the Boolean flags to `false` |
| `@audit.NoAlloc` | `Func`, `Method` | No | `core.audit` / `lin audit` call-graph contract: forbids reachable GC/unmanaged allocations and unverified `@Extern` or indirect calls (`AUD001`, no signature coloring) |
| `@audit.NoBlocking` | `Func`, `Method` | No | `core.audit` / `lin audit` call-graph contract: forbids reachable blocking primitives and `@Extern(..., blocking: true)` (`AUD002`) |
| `@audit.NoUnsafe(transitive: Bool = false)` | `Func`, `Method` | No | `core.audit` / `lin audit` contract: forbids `unsafe` / `@Extern` in the function (and non-`core`/`std` callees when `transitive: true`) (`AUD003`) |
| `@audit.Trust(noAlloc: Bool = false, noBlocking: Bool = false, reason: String = "")` | `Func`, `Method` | No | `core.audit` explicit attestation boundary (listed in `lin audit` reports; empty `reason` warns `AUD005`) |

### 11.3 Conditional Compilation (`@When` and `BuildTarget`)

`@When(cond)` prunes declarations linearly prior to semantic analysis (before `SEM062` uniqueness checks). Referencing a pruned module or symbol reports `SEM065` with the required condition.

`BuildTarget` compile-time constants (e.g., `@When(BuildTarget.OS == .Windows || BuildTarget.IS_UNIX)`, `@When(BuildTarget.MODE == .Test && BuildTarget.HAS_THREADS)`):

| Constant | Type | Values / Description |
|---|---|---|
| `BuildTarget.MODE` | `BuildMode` | `.Normal` (regular build), `.Test` (test), `.Bench` (benchmark), `.Fuzz` (fuzzing) |
| `BuildTarget.OS` | `TargetOS` | `.Windows`, `.Linux`, `.MacOS`, `.FreeBSD`, `.NetBSD`, `.Android`, `.Ohos`, `.Ios`, `.IosSim`, `.Wasi`, `.Custom`, `.None` (matches `*-none` OS-less targets), `.Uefi` |
| `BuildTarget.ARCH` | `TargetArch` | `.X86_64`, `.AArch64`, `.Wasm32`, `.RiscV32`, `.RiscV64`, `.LoongArch64`, `.Thumbv7em`, `.Js` |
| `BuildTarget.POINTER_WIDTH` | `I64` | Target pointer width (`32` or `64`) |
| `BuildTarget.IS_UNIX` | `Bool` | Whether the target is Unix-like |
| `BuildTarget.IS_TEST` | `Bool` | `true` in `.Test`, `.Bench` and `.Fuzz` modes, `false` in `.Normal` |
| `BuildTarget.IS_BARE` | `Bool` | Whether the target is in `bare` runtime-free / bare-metal mode (`--bare` / `*-none` excluding `wasm32`/`js` / `*-uefi`) |
| `BuildTarget.HAS_FS` | `Bool` | Capability bit: filesystem available |
| `BuildTarget.HAS_PROCESS` | `Bool` | Capability bit: process / environment available |
| `BuildTarget.HAS_NET` | `Bool` | Capability bit: network sockets available |
| `BuildTarget.HAS_THREADS` | `Bool` | Capability bit: multithreading available |
| `BuildTarget.Param(name: String)` | `String` | Reads a compile-time parameter as `String` (`""` if unset; usable in `@When`) |
| `BuildTarget.ParamBool(name: String)` | `Bool` | Reads a compile-time parameter as `Bool` (`true`/`1` is true; unset/`false`/`0` is false) |
| `BuildTarget.ParamInt(name: String)` | `I64` | Reads a compile-time parameter as `I64` (`0` if unset; usable in `@When`) |
| `BuildTarget.Feature(name: String)` | `Bool` | Query the current package’s enabled features, as described in section 3.3 |

These values are available in compile-time conditions. A file-level gate also protects the imports of the file. A declaration excluded by `@When` does not participate in duplicate checks for that target. The two declarations below are mutually exclusive for any value of the thread capability.

```lin
@When(BuildTarget.HAS_THREADS)
fun Mode() -> String { "parallel" }

@When(!BuildTarget.HAS_THREADS)
fun Mode() -> String { "serial" }
```

#### 11.3.1 Scope of `@When(!BuildTarget.IS_BARE)`

`bare` mode (`BuildTarget.IS_BARE == true` or `@file:Bare`) directly rejects `import std.*` at the compiler gate with `SEM065` (use `core.*` instead), so `std/` itself requires **no** `!BuildTarget.IS_BARE` boilerplate. `@When(!BuildTarget.IS_BARE)` is only for dual-mode (`bare` + managed) third-party libraries, `core/`, `runtime/`, or dual-mode tests whose **sole** runtime requirement is the GC heap itself (with no filesystem, network, process, or thread dependency).

1. **Omit in hosted apps and `std/`**: Regular hosted applications, CLIs, services, and `std/` do not compile under `bare` and should omit `!BuildTarget.IS_BARE` (only dual-mode libraries, `core/`, `runtime/`, and dual-mode tests need it).
2. **Minimal capability**: Never combine `!BuildTarget.IS_BARE` with `BuildTarget.HAS_{FS,NET,PROCESS,THREADS}` (`IS_BARE == true` already guarantees all four are `false`; use the minimal capability bit alone).
3. **Do not conflate with OS/thread capabilities**: `wasm32-none`, `js-none`, and `*-custom` also satisfy `!BuildTarget.IS_BARE` while lacking filesystem, networking, or multithreading.
4. **Keep zero-GC cores unguarded**: Leave pure zero-GC algorithms unguarded and isolate only GC-allocating shells under `!BuildTarget.IS_BARE`.
5. **Prefer file-level splitting**: Prefer dedicated `*_gc.lin` files with `@file:When(!BuildTarget.IS_BARE)` over scattered function-level gates.

| Scenario | Recommended Gate | Anti-Pattern (Avoid) |
|---|---|---|
| Pure value / raw pointer / slice algorithm (no GC alloc) | No `@When` | `@When(!BuildTarget.IS_BARE)` |
| GC heap only (`String`/`List`/`Map`/`^T`), no OS calls | `@file:When(!BuildTarget.IS_BARE)` | `@When(BuildTarget.OS != .None)` |
| File / net / process / `spawn` threads | `HAS_FS` / `HAS_NET` / `HAS_PROCESS` / `HAS_THREADS` only | `!BuildTarget.IS_BARE && BuildTarget.HAS_FS` |
| Bare-metal only (`@PanicHandler` / startup / runtime-free fallback) | `@When(BuildTarget.IS_BARE)` | `@When(!BuildTarget.HAS_THREADS)` |

### 11.4 Compile-Time Asset Embedding (`@Embed`) and Build Parameters (`@BuildParam`)

`@BuildParam("key")` attaches to a top-level `const` (`String`, `Bool`, or `I8`/`I16`/`I32`/`I64`/`ISize`/`U8`/`U16`/`U32`/`U64`/`USize`) with precedence **`CLI -P/--param` > `lin.toml [params]` > code default**. Omitting `=` marks the parameter required (missing or invalid/out-of-range values report `SEM065`). Pass parameters on the CLI via `-P k=v`, `-Pk=v`, `-P flag` (defaults to `true`), `--param k=v`, or `--param=k=v`. Unused CLI parameters emit `WARN006`. Defaults may be declared in `lin.toml` under `[params]` (strings, booleans, and integers with optional `_` separators).

`@Embed("path")` or `@Embed("path", optional: true)` attaches to a top-level `const` (omitting `=`). Paths are relative to the source file; empty, absolute, and `..` paths are rejected (`SEM065`). Pruned `@When` branches are not read from disk. A missing file or an empty match reports `SEM065` by default. With `optional: true`, the result is an empty string, byte slice or `embed.Fs` according to the declared type. Path and type restrictions still apply.

- **Single file**: binds to `String` or `Slice[U8]` (placed in `.rodata`; works in `bare` mode).
- **Directory / glob**: binds to `core.embed.Fs` (e.g., `@Embed("assets/**/*.txt")`), a zero-GC read-only LEF2 binary archive in `.rodata` (`Len`/`IsEmpty`/`Has`/`Get`/`GetString`/`PathBytesAt`).

### 11.5 Source Generator Contract

Code generation runs as standalone pure-Lin subprocesses registered under `[[generators]]` in `lin.toml` (using `std.gen`):

- **`phase = "pre"`**: Runs before source collection, consumes declared external `inputs`, and emits into an isolated generated directory added to the module search path.
- **`phase = "sem"` (default)**: Runs after parsing and initial semantic analysis, receives a read-only semantic snapshot JSON, and returns `.gen.lin` sources plus diagnostics mapped back to original source lines.

### 11.6 Checking phases and tool boundaries

| Mechanism | Subject | When it applies |
|---|---|---|
| Types, visibility, `@NoGc` and `unsafe` | Program in the selected compilation context | Ordinary semantic checking |
| `@Test`, `@Bench`, `@Fuzz` | Marked test, benchmark and fuzz entry points | Mode-specific discovery and execution. An ordinary program does not run the test driver |
| `lin lint` | Suspicious expressions, branches, unhandled results and redundant constructs | Produces `LINT` diagnostics in Appendix B.4 |
| `core.audit` | Unsafe boundaries and reachable allocations and blocking calls | Checked by `lin audit` without changing function types |
| `.lins` | Module declarations, call policies and behavioral specifications | Optional `lin spec` commands, see Appendix C |

`@audit.NoUnsafe` checks the current function’s use of `unsafe` and `@Extern` by default. `transitive: true` extends the check to callees outside `core` and `std`. `@audit.Trust` identifies an explicitly trusted boundary. An empty `reason` produces `AUD005`. The justification should be independently reviewable.

---

## 12. Program Execution and Runtime Boundaries

### 12.1 Entry Point and Termination

- An ordinary executable built from a file or package starts at `pub fun Main() -> I64` or `pub fun Main()`. The former supplies its result to the host as the exit status. The latter returns status zero on normal completion. Libraries, exported modules and test drivers have their own entry rules.
- In `bare` mode, `Main` runs as a plain synchronous function rather than a coroutine `Task`, and `import std.*` is rejected with `SEM065` (use `core.*` instead).
- **Custom `_start` and UEFI `efi_main` entry (`bare` mode only)**: Under `bare = true` / `--bare` / `*-none` / `*-uefi` targets, user code may take over the program entry point with `@Export("_start")` (typically combined with `@Naked`, or as a regular `@NoGc` function); on `*-uefi` targets (`x86_64-uefi`, `aarch64-uefi`, `riscv64-uefi`, `loongarch64-uefi`), user code may also define `@Export("efi_main") pub fun EfiMain(imageHandle: *CVoid, systemTable: *CVoid) -> USize` directly as the PE32+ EFI Application `AddressOfEntryPoint`. Defining `Main()` is then optional (defining both remains valid). Native and bare-metal backends skip emitting the built-in `_start` / `Reset_Handler` bootstrap stub and point the artifact entry (`e_entry` / `AddressOfEntryPoint` / `LC_MAIN` / Cortex-M Reset Vector with Thumb bit `| 1`) directly to the user entry. Defining `@Export("_start")` outside `bare` mode is rejected at semantic analysis with `SEM060`.
- On normal return, all pending `defer`s execute. An uncaught `panic` invokes the global `@PanicHandler` if registered (not invoked when caught by `recover`); `bare` mode defaults to a hardware trap (`ud2` / `brk #0` / `unreachable` / `ebreak`).

### 12.2 Integer Overflow, Division by Zero, and Bounds

- **Integer arithmetic overflow**: Signed and unsigned `+`, `-`, `*`, and unary `-` use **two's-complement wrapping** semantics at runtime without panicking. Unsuffixed integer literals are range-checked at compile time (`SEM010`).
- **Integer division and remainder**: Integer `/` **truncates toward zero**, and `%` is the **remainder** whose sign matches the dividend (e.g., `-7 / 3 == -2`, `-7 % 3 == -1`, `7 % -3 == 1`). Signed minimum `T.MIN / -1` and `T.MIN % -1` wrap to `T.MIN` and `0` across all targets without trapping. Dividing or taking remainder by `0` triggers runtime `lin_panic` unwinding (`bare` traps or calls `@PanicHandler`).
- **Bounds checks**: Out-of-bounds indexing or slicing on `Array`, `Slice`, `List`, and `String` triggers `lin_panic`.
- **Floating-point**: Follows IEEE-754 (`F16` / `F32` / `F64`).

### 12.3 Library interfaces used by the language

This section defines library behavior on which the language and tools depend. For other signatures, target availability and error variants consult the matching `core` and `std` module declarations.

| Interface | Language or runtime boundary |
|---|---|
| `core.prelude`, `std.prelude` | Supply the built-in names available to the current build without ordinary imports. Extension methods in other modules must be in scope |
| `Option[T]`, `Result[T, E]` | The type notation in section 4.7 and short-circuit and propagation rules in section 5.4 operate on these variants |
| `List[T]`, `Map[K, V]`, `Set[T]` | Copying a handle shares contents. Keys in maps and sets need `Eq` and `Hash`. Equal keys must produce equal hashes |
| `Array[T, N]`, `Slice[T]` | Inline value and read-only view respectively. A slice has no independent ownership. Escape checking is specified in section 9.3 |
| `Iter[T]`, `ReadSeq[T]`, `MutSeq[T]` | Iteration follows the `Next` termination condition. Read-only and mutable sequences provide access and in-place modification capabilities |
| `ToString`, operator traits | Interpolation and operators select built-in operations or implementations under sections 2.7 and 6.4 |
| `Channel[T]`, `Task[T]`, `Mutex[T]` | Section 9 defines communication, joining and synchronization of shared mutable state. Timeouts use `std.time.Duration` |
| `core.ffi`, `core.mem`, `core.alloc` | C types, memory primitives and explicit allocation. Deallocation must match allocator, size and alignment |
| `std.ffi` | `ToCString` returns `?*U8`. An interior NUL or allocation failure gives `.None`. On success the caller releases the buffer with `core.alloc.Free`. Explicitly free or close each `GcHandle`. `DynamicLib` loads shared libraries at runtime on dynamically linked native targets (unsupported on zero-libc static Linux, WASM, JS, and bare-metal); handles share ownership and must be closed via `Close()` |
| `std.io` | `Reader.Read` and `Writer.Write` may transfer fewer bytes than requested. Operations reporting `io.IoError` require handling or propagation |
| `std.serde`, `std.json` | Typed operations use `Serialize` and `Deserialize`. `json.Encode` and `json.Decode[T]` return fallible results. `json.Parse` produces a dynamic `Value` |
| `std.testing` | Tools collect `@Test`, `@Bench` and `@Fuzz` entry points. Tests can call `Snapshot` and `ForAll`. The driver supplies testing and benchmark contexts |

### 12.4 Target capabilities and execution environment

- `BuildTarget.POINTER_WIDTH` determines the widths of `ISize` and `USize`. Check layouts against the target. The pointer width of a cross-compiler’s host does not determine the output layout.
- `HAS_THREADS`, `HAS_FS`, `HAS_NET`, and `HAS_PROCESS` are independent compile-time capabilities (all `false` when `BuildTarget.IS_BARE == true`). A true flag does not grant access to a particular path, socket or process. Calls can still fail.
- Native managed targets expose GC statistics through `std.runtime`. Scheduler services depend on thread support. Managed WASM and JS targets support GC without implying that `spawn` or `select` is available.
- Foreign callers of exported symbols must follow the target ABI. JS modules, WASM modules and native shared libraries have separate loading protocols. Callers and callees passing linear memory offsets as integers must agree on valid ranges and lifetimes.

### 12.5 Hot-update boundaries

Build options explicitly enable hot updates. Package-level `hot_update`, file-level `@file:HotUpdate` or declaration-level `@HotUpdate` selects participating code. Baseline metadata in `.linmeta` belongs with the native artifact it describes. An `.lbc` patch cannot arbitrarily change baseline type layouts, patchable function signatures or global variable types and sizes. Such incompatibilities produce `BE010`.

`std.hot.LoadPatchFile` returns `Report ! HotError`. `RevertAll` restores the original function implementations. Existing object state, completed I/O and application-specific migrations are not automatically undone.

---

## Appendix A. Core grammar

Read these productions together with the lexical rules in section 2. Lowercase names stand for lexical units or constrained fragments. `ident` includes valid escaped names. `tuple_index` is a decimal positional field index, `array_length` is the constant length from section 4.6, and `asm_text` is the balanced assembly body from section 10.4.

The summary describes forms. Section 7.1 fixes grouping and associativity, section 7.3 disambiguates brackets, and section 2.6 governs separators and tail values. Apply the context restrictions in the corresponding chapters, including omitted function bodies, irrefutable bindings, valid lvalues and control-flow boundaries. The end of a file or closing brace can terminate the final item.

### Appendix A.1 Files, declarations and attributes

```ebnf
SourceFile    = { FileAttr sep } { ImportDecl sep } { TopItem sep } .
ImportDecl    = { Attr } [ "pub" ] "import" ModulePath [ "as" ident | "{" ImportItems "}" ] .
ModulePath    = ident { "." ident } .
ImportItems   = ImportItem { sep ImportItem } [ sep ] .
ImportItem    = ident [ "as" ident ] .
TopItem       = { Attr } TopDecl | Attr { Attr } "{" [ Items ] "}" .
Items         = TopItem { sep TopItem } [ sep ] .
TopDecl       = StructDecl | EnumDecl | TraitDecl | DefDecl | FuncDecl
              | AliasDecl | ConstDecl | GlobalLetDecl | GlobalVarDecl .
Vis           = "pub" | "internal" .

Attr          = "@" AttrBody .
FileAttr      = "@" "file" ":" AttrBody .
AttrBody      = [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
AttrArgs      = AttrArg { "," AttrArg } [ "," ] .
AttrArg       = [ ident ":" ] Expr .

StructDecl    = [ Vis ] "struct" ident [ TypeParams ] ( StructBody | TupleBody ) .
StructBody    = "{" [ StructField { sep StructField } [ sep ] ] "}" .
StructField   = { Attr } [ Vis ] [ "let" ] ident ":" Type [ "=" Expr ] .
TupleBody     = "(" [ TupleField { "," TupleField } [ "," ] ] ")" .
TupleField    = { Attr } [ Vis ] [ "let" ] Type [ "=" Expr ] .
EnumDecl      = [ Vis ] "enum" [ "(" Type ")" ] ident [ TypeParams ]
                "{" [ EnumVariant { sep EnumVariant } [ sep ] ] "}" .
EnumVariant   = ident [ TupleVariant | StructBody | "=" Expr ] .
TupleVariant  = "(" [ TypeList ] ")" .

TraitDecl     = [ Vis ] "trait" ident [ TypeParams ] [ ":" TraitList ] [ WhereClause ]
                "{" [ TraitMember { sep TraitMember } [ sep ] ] "}" .
TraitMember   = { Attr } [ "pub" ] [ "unsafe" ] Signature [ Block ] .
DefDecl       = "def" [ TypeParams ] TypeName [ "[" TypeArgList "]" ]
                [ ":" TraitList ] [ WhereClause ]
                "{" [ DefMember { sep DefMember } [ sep ] ] "}" .
DefMember     = { Attr } ( FuncDecl | ConstDecl ) .
FuncDecl      = [ Vis ] [ "unsafe" ] Signature [ Block ] .
Signature     = "fun" ident [ TypeParams ] "(" [ ParamList ] ")"
                [ "->" Type ] [ WhereClause ] .
ParamList     = Param { "," Param } [ "," ] .
Param         = [ "var" ] ( "self" | ident ":" [ "..." ] Type ) | "..." .
AliasDecl     = [ Vis ] "alias" ident [ TypeParams ] "=" Type .
ConstDecl     = [ Vis ] "const" ident [ ":" Type ] [ "=" Expr ] .
GlobalLetDecl = [ Vis ] "let" ident [ ":" Type ] "=" Expr .
GlobalVarDecl = [ Vis ] "unsafe" "var" ident [ ":" Type ] [ "=" Expr ] .
```

### Appendix A.2 Types and generic bounds

```ebnf
TypeParams    = "[" ident { "," ident } [ "," ] "]" .
WhereClause   = "where" WherePred { "," WherePred } [ "," ] .
WherePred     = ident ":" BoundList .
BoundList     = TraitRef { "&" TraitRef } .
TraitList     = TraitRef { "," TraitRef } .
TraitRef      = TypeName [ "[" TypeArgList "]" ] .
TypeName      = ModulePath .
TypeArgList   = TypeArg { "," TypeArg } [ "," ] .
TypeArg       = Type | "_" | array_length .
TypeList      = Type { "," Type } [ "," ] .
ParamTypeList = ParamType { "," ParamType } [ "," ] .
ParamType     = [ "var" ] Type .
Type          = PrefixType [ "!" PrefixType ] .
PrefixType    = ( "^" | "*" | "?" ) PrefixType | PrimaryType .
PrimaryType   = TypeName [ "[" TypeArgList "]" ] | "dyn" TraitRef
              | "(" Type ")" | "(" [ ParamTypeList ] ")" "->" Type
              | "struct" "(" [ TypeList ] ")"
              | "struct" "{" [ AnonFieldDecls ] "}" .
AnonFieldDecls = AnonField { sep AnonField } [ sep ] .
AnonField     = ident ":" Type .
```

### Appendix A.3 Expressions, construction and calls

```ebnf
Expr          = Operand { BinaryOp Operand | "is" Pattern } .
Operand       = { UnaryOp } Primary { Suffix } .
Primary       = ident | "self" | Literal | "(" Expr ")" | Block
              | ListLit | MapLit | ValueLit | Lambda | IfExpr | MatchExpr
              | ForExpr | SelectExpr | ScopedExpr | JumpExpr | AsmExpr .
Literal       = int_lit | float_lit | str_lit | char_lit
              | bool_lit | byte_lit | bytes_lit .
UnaryOp       = "-" | "!" | "~" | "&" | "*" | "<-" | "try" | "box" .
BinaryOp      = "*" | "/" | "%" | "+" | "-" | "<<" | ">>" | "&" | "^" | "|"
              | ".." | "..=" | "??" | "<" | "<=" | ">" | ">="
              | "==" | "!=" | "&&" | "||" | "<-" .
Suffix        = ( "." | "?." ) ( ident | tuple_index )
              | "[" TypeArgList "]" | ( "[" | "?[" ) Subscript "]"
              | "(" [ CallArgs ] ")" | TrailingLambda | FieldValues | "as" Type .
Subscript     = Expr | [ Expr ] ( ".." | "..=" ) [ Expr ] .
CallArgs      = CallArg { "," CallArg } [ "," ] .
CallArg       = [ "var" | "..." ] Expr .
ExprList      = Expr { "," Expr } [ "," ] .

ListLit       = "[" [ ExprList ] "]" .
MapLit        = "[" ( ":" | MapEntry { "," MapEntry } [ "," ] ) "]" .
MapEntry      = Expr ":" Expr .
ValueLit      = "." ( ident | "(" [ ExprList ] ")" | FieldValues ) .
FieldValues   = "{" [ FieldValue { sep FieldValue } [ sep ] ] "}" .
FieldValue    = ident ":" Expr .

Lambda        = [ [ "var" ] ident | "(" [ LambdaParams ] ")" ] "=>" Expr .
LambdaParams  = LambdaParam { "," LambdaParam } [ "," ] .
LambdaParam   = [ "var" ] ident [ ":" Type ] .
TrailingLambda = "{" [ Binding { "," Binding } ] "=>" [ Statements ] "}" .
Binding       = [ "var" ] ident .
ScopedExpr    = ( "unsafe" | "spawn" | "recover" | "fixed" "(" ExprList ")" ) Expr .
JumpExpr      = "return" [ Expr ] | "panic" Expr | ( "break" | "continue" ) [ ident ] .
AsmExpr       = "asm" [ "(" [ AsmItem { "," AsmItem } [ "," ] ] ")" ] "{" asm_text "}" .
AsmItem       = [ "var" | "out" ] ident | str_lit | "." ident .
```

### Appendix A.4 Statements, control flow and patterns

```ebnf
Block         = "{" [ Statements ] "}" .
Statements    = Stmt { sep Stmt } [ sep ] .
Stmt          = LocalConst | LocalBind | DestructStmt | DiscardStmt
              | DeferStmt | AssignStmt | Expr .
LocalConst    = "const" ident [ ":" Type ] "=" Expr .
LocalBind     = ( "let" | "var" ) ident [ ":" Type ] "=" Expr .
DestructStmt  = "let" Pattern "=" Expr .
DiscardStmt   = "_" "=" Expr .
DeferStmt     = "defer" Expr .
AssignStmt    = Expr AssignOp Expr .
AssignOp      = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "&=" | "|=" | "^=" | "<<=" | ">>=" .

IfExpr        = "if" ( "let" Pattern "=" Expr | Expr ) Block [ "else" ( IfExpr | Block ) ] .
MatchExpr     = "match" Expr "{" [ MatchArm { sep MatchArm } [ sep ] ] "}" .
MatchArm      = Pattern [ "if" Expr ] "=>" Expr .
SelectExpr    = "select" "{" SelectArm { sep SelectArm } [ sep ] "}" .
SelectArm     = "_" Block | [ "let" Pattern "=" ]
                ( "<-" Expr | Expr "<-" Expr ) [ "if" Expr ] Block .
ForExpr       = [ ident ":" ] "for" [ "let" Pattern "=" Expr
              | ident [ "," ident ] "in" Expr | Expr ] Block .

Pattern       = SinglePat { "|" SinglePat } .
SinglePat     = "_" | [ "-" ] int_lit | str_lit | bool_lit | char_lit | byte_lit | ident
              | [ ident ] "." ident [ "(" [ PatList ] ")" | "{" [ NamedPatList ] "}" ]
              | "." "(" [ TuplePatList ] ")" | "." "{" [ NamedPatList ] "}"
              | "[" [ SeqPatList ] "]" .
PatList       = Pattern { "," Pattern } [ "," ] .
TuplePatList  = ( "..." | Pattern { "," Pattern } [ "," "..." ] ) [ "," ] .
NamedPatList  = ( "..." | FieldPat { sep FieldPat } [ sep "..." ] ) [ sep ] .
FieldPat      = ident [ ":" Pattern ] .
SeqPatList    = ( SeqRest | Pattern { "," Pattern } [ "," SeqRest ] ) [ "," ] .
SeqRest       = "..." [ ident | "_" ] .
```

---

## Appendix B: Diagnostic Code Index

All compiler diagnostics use pure English messages with layered diagnostic codes in the form `error[CODE]: <message>` or `warning[CODE]: <message>` (bilingual explanations live on the documentation site; tests should assert diagnostic codes rather than natural-language prose).

### Appendix B.0: Lexer (`LEX0xx`) and Parser (`SYN0xx`) Errors

| Code | Meaning |
|---|---|
| `LEX001` | File-level doc comment `//!` must appear at the top of the file |
| `LEX002` | Unterminated block comment `/* ...` |
| `LEX003` | Numeric literal radix prefix must be lowercase `0b` / `0o` / `0x` |
| `LEX004` | Invalid numeric literal, digit, or exponent |
| `LEX005` | Binary or octal integer literal overflows 128-bit integer |
| `LEX006` | Invalid numeric literal suffix |
| `LEX007` | Invalid or unknown escape sequence (`\x`, `\u{...}`, etc.) |
| `LEX008` | Unterminated string, multiline string, interpolation, char, or byte literal |
| `LEX009` | Invalid multiline string layout or indentation |
| `LEX010` | Empty character or byte literal |
| `LEX011` | Invalid UTF-8, non-ASCII byte literal, or leading UTF-8 BOM |
| `LEX012` | Unexpected character or byte |
| `SYN001` | Expected or unexpected syntax token (general parse error) |
| `SYN002` | Comma `,` used as block separator (use newline or `;`) |
| `SYN003` | `@file:` attribute or `import` declaration out of order |
| `SYN004` | Module-level mutable global must be declared `unsafe var` |
| `SYN005` | Inline generic type bounds are not supported (use `where`) |
| `SYN006` | `struct` / `enum` does not support `where` clauses |
| `SYN007` | Invalid field or parameter modifier (`var` on struct field, `let` on param, modifiers on anonymous struct field) |
| `SYN008` | `enum(Int)` does not support generic parameters |
| `SYN009` | Invalid variadic parameter (position, in lambda, or with `var`) |
| `SYN010` | Default `select` arm `_` cannot have an `if` guard |
| `SYN011` | Invalid `select` arm syntax |
| `SYN012` | Mixing map separator `:` inside a list literal |
| `SYN013` | Missing `,` or `=>` in trailing lambda parameter list |
| `SYN014` | An `else` starts a new line. Move it onto the line with the preceding closing brace |

### Appendix B.1: Semantic Errors (`SEM0xx`)

| Code | Meaning |
|---|---|
| `SEM010` | General type mismatch, invalid operation, integer literal out of range, missing `Eq`/`Hash`/`Ord`, non-managed `fixed` target, irrefutable `is`/`if let`/`for let` pattern, duplicate `is` binding across `&&` or colliding with `match` arm pattern |
| `SEM011` | Return value type mismatch (including non-`String` `panic` argument) |
| `SEM012` | Condition or `match` guard is not `Bool` |
| `SEM015` | Undefined identifier, symbol, function, or method |
| `SEM016` | Cannot mutate or pass as `var`: `struct` `let` field, immutable binding, `const`, or non-lvalue |
| `SEM019` | Unknown or unconstructible `struct`/`enum`/variant/field, or missing required field |
| `SEM026` | Wrong argument or type-argument count, or calling a non-callable value |
| `SEM031` | Visibility violation (private or cross-package `internal`, cross-package `pub import`, or privilege escalation via `alias`/`pub import`) |
| `SEM032` | Selective import or re-export symbol does not exist in target module, or invalid alias target (member path, or type parameters / partial specialization on function/const) |
| `SEM040` | Missing `unsafe` boundary or `fixed` scope (including `&` bypassing `fixed` on managed heap objects) |
| `SEM041` | `@NoGc` violation |
| `SEM042` | `@ReprC` or `@Union` violation |
| `SEM043` | Non-FFI-safe type in `@Extern`, `@Export`, or C varargs (including `F16` / `I128` / `U128`) |
| `SEM044` | Non-literal `CStr`, invalid `asm` operand/placeholder/clobber/option, or unknown `@Extern`/`@Export` `abi` |
| `SEM045` | `@Attribute` field type is not a compile-time constant scalar, `String`, fieldless `enum`, or slice thereof |
| `SEM046` | Undefined or unmarked `@Attribute`, or invalid `@ThreadLocal` placement |
| `SEM047` | Invalid attribute argument, or module-level `let` is not a thread-safe sync type |
| `SEM048` | Cannot infer target enum type for implicit `.Variant` |
| `SEM049` | Unknown enum variant or variant field |
| `SEM050` | Disallowed `as` cast |
| `SEM051` | Ambiguous extension method across multiple imported modules |
| `SEM052` | Orphan rule violation |
| `SEM053` | `@NoReturn` function must return `Unit` |
| `SEM054` | `@NoReturn` function must diverge on all paths |
| `SEM055` | `return`/`break`/`continue`/`try` forbidden from exiting `defer` or `recover` |
| `SEM056` | Call-site `var` annotation mismatch with parameter |
| `SEM057` | Type cannot be used in string interpolation `${expr}` |
| `SEM058` | Variadic parameter or `...expr` spread error |
| `SEM059` | Missing container generic/length parameter or target type context |
| `SEM060` | Invalid `@Export`, or empty `select` / multiple `_` arms |
| `SEM061` | Unsatisfied `where` or `@Derive` trait bound, or undeclared type parameter / undefined trait |
| `SEM062` | Duplicate function, repeated inherent block in one file, conflicting trait implementations or duplicate method for the same type |
| `SEM063` | Invalid `?.`/`?[` (requires `Option`) or `??` (requires `Option` or `Result`) |
| `SEM064` | Invalid `try`, or invalid `@PanicHandler` |
| `SEM065` | Target capability gate (`@When`-pruned, incompatible re-export `@When` guard, missing `HAS_THREADS`, `bare` builtin or `import std.*`, non-`x86_64` cross-ABI), `@Embed` error, cyclic `alias`/`type`/`pub import` chain, invalid `@Align`/`@Section` |
| `SEM066` | `def` on alias forbidden, or invalid `@Interrupt` / `@Naked` / `@TailRec` |
| `SEM067` | Undefined loop label in `break`/`continue` |
| `SEM068` | Attribute cannot be applied to target declaration kind |
| `SEM069` | Duplicate attribute where `allowMultiple == false` |
| `SEM070` | `let _ = expr` is forbidden (use `_ = expr`) |
| `SEM071` | Implicit discard of non-`Unit`, non-diverging expression value |
| `SEM072` | Non-constant or negative `Array[T, N]` length, or non-constant local integer `const` |
| `SEM073` | Trait inheritance or implementation error (cycle, missing method, signature mismatch, etc.) |
| `SEM074` | Closure or `spawn` cannot capture outer `var` parameter |
| `SEM075` | Invalid `enum(Int)` (generic, non-`<=64`-bit integer base, payload, non-constant/out-of-range/duplicate discriminant) |
| `SEM076` | Non-exhaustive `match` |
| `SEM077` | Stack-origin or parameter `Slice[T]` escape violation |
| `SEM078` | `@Intrinsic` used outside `core`/`std` |
| `SEM079` | Reference to a `@Deprecated` item escalated to an error (`level: .Error` or reached `errorSince`) |

### Appendix B.2: Warnings (`WARN0xx`) and Package Errors (`PKG0xx`)

| Code | Meaning |
|---|---|
| `WARN001` | Unreachable code after diverging statement |
| `WARN002` | Unused local variable |
| `WARN003` | Reference to a `@Deprecated` item |
| `WARN004` | Unused `import` or selective import item (auto-fixable via `lin fix`) |
| `WARN005` | Never-mutated `var` local variable (auto-fixable to `let` via `lin fix`) |
| `WARN006` | Build parameter passed via `-P`/`--param` not referenced by any `@BuildParam` or `BuildTarget.Param*` |
| `WARN007` | Deprecated `if let` / `for let` syntax (prefer `if expr is Pattern` / `for expr is Pattern`; safely auto-fixable via `lin fix`) |
| `PKG001` | Dependency error in `lin.toml` |
| `PKG002` | Invalid Git dependency |
| `PKG003` | Cannot checkout dependency version/ref |
| `PKG004` | Cannot write `lin.lock` |
| `PKG005` | Cannot resolve `pkg@version` from index |
| `PKG006` | Locked version missing or altered in index |
| `PKG007` | Import name conflicts with another dependency |
| `PKG008` | Checked-out package `lin.toml` mismatches index |
| `PKG009` | Failed to load imported module |
| `PKG010` | Invalid package or toolchain operation, such as an unknown binary entry, invalid toolchain version or removal of the active toolchain |

### Appendix B.3: Generator (`GEN0xx`), IR (`IR0xx`), and Backend (`BE0xx`) Errors

| Code | Meaning |
|---|---|
| `GEN001` | Source Generator configuration, build, or runtime failure, or generator-emitted diagnostic |
| `IR001` | Invalid type or slot layout, or an unresolved call target |
| `IR002` | GC pointer offset outside a layout |
| `IR003` | Empty function control-flow graph |
| `IR004` | Unterminated basic block |
| `IR005` | Invalid parameter slot, local slot or slot size |
| `IR006` | Undefined virtual register or invalid instruction operand |
| `IR007` | Invalid register in a load |
| `IR008` | Invalid register in a store |
| `IR009` | Invalid register in a managed load |
| `IR010` | Invalid register in a managed store |
| `IR011` | Invalid call target or result |
| `IR012` | Invalid call argument |
| `IR013` | Missing virtual table for dynamic dispatch |
| `IR014` | Unset terminator |
| `IR015` | Invalid unconditional branch target |
| `IR016` | Invalid branch condition or target |
| `IR017` | Invalid switch instruction |
| `IR018` | Invalid switch case block |
| `IR019` | Invalid return register |
| `BE001` | Unresolved symbol, local label, direct call, extern call, or undefined function |
| `BE002` | Unsupported inline assembly instruction for the target architecture |
| `BE003` | Attempt to link an external C symbol under `no_libc` / `--no-libc` |
| `BE004` | Failed to write output artifact (executable, object file, hot-update baseline metadata) |
| `BE005` | Missing entry function `Main()` |
| `BE006` | Invalid `@Interrupt` vector name |
| `BE007` | Bare-metal Flash or RAM overflow |
| `BE008` | Unsupported hardware FP/SIMD operation under `--soft-float`, or explicit FP/SIMD inside an `x86_64` `@Interrupt` handler without `--soft-float` |
| `BE009` | Unsupported native target or missing emitter/linker |
| `BE010` | Hot-update (`--hot-update`) patch ABI mismatch (baseline type layout, function signature, or global changed) |

### Appendix B.4 Static analysis, audits and specifications

These diagnostics come from the respective tools. In `lin lint`, `correctness` covers `LINT001`, `LINT002` and `LINT007`, `style` covers `LINT009` and `LINT010`, and the remaining rules belong to `suspicious`. A `lin audit` report may include a shortest offending call path. Appendix C describes `lin spec` statuses.

| Code | Meaning |
|---|---|
| `LINT001` | Self-comparison or redundant binary operation |
| `LINT002` | Duplicate condition or identical branch bodies |
| `LINT003` | Unnecessary `unsafe` block |
| `LINT004` | Loop defers accumulate until function exit |
| `LINT005` | Constant Boolean condition or redundant logical literal |
| `LINT006` | Exact floating-point equality comparison |
| `LINT007` | Ineffective unsigned comparison with zero |
| `LINT008` | Empty `Err` handler silently drops an error |
| `LINT009` | Redundant Boolean comparison or expression |
| `LINT010` | Option match or conditional binding can use `??` |
| `AUD001` | Allocation or an unverified allocation boundary reachable from `@audit.NoAlloc` |
| `AUD002` | Blocking operation reachable from `@audit.NoBlocking` |
| `AUD003` | Unsafe operation or external call within `@audit.NoUnsafe` scope |
| `AUD004` | Dependency or external symbol policy violated under `[audit]` |
| `AUD005` | Missing or empty `reason` on `@audit.Trust` |
| `SPEC001` | Specification syntax, module path, duplicate declaration, predicate or consistency error |
| `SPEC002` | Required declaration missing in the implementation |
| `SPEC003` | Visibility, signature, field, variant or declaration mismatch |
| `SPEC004` | Implementation violates a capability, call or import policy |
| `SPEC005` | Explicit example has an invalid input, panic, output mismatch or failed assertion |
| `SPEC006` | Inconclusive verification, for example too few valid samples or an unreached state |
| `SPEC007` | Generated verification failed, including a property counterexample, state-machine failure or verifier execution error |
| `SPEC008` | Specification lock write or parse failure, changed file set or digest mismatch |
| `SPEC009` | L3 found a counterexample or could not complete a required proof. Check the witness, modeling limits and unfolding bound. |
| `SPEC010` | L4 could not export an implementation, helper or specification to Lean 4. |

---

## Appendix C. Program specifications and verification (Lin Spec, optional and experimental)

Lin Spec is the built-in program specification and verification tool, invoked with `lin spec`. A `.lins` file leaves the types, visibility and calling semantics of ordinary `.lin` declarations unchanged. Projects without specifications can build, run tests and use LSP and MCP normally. This appendix describes the experimental syntax and the scope of verification.

### Appendix C.1 Discovery and module selection

- Start each file with `spec module .` or `spec module path.to.module`. A sidecar in a source directory belongs to that directory’s module. Its explicit path must agree. Single-file mode without a manifest requires `spec module .`.
- Within a package the tool scans the source entry and a separate specification directory. `[spec].entry` defaults to `specs`. In the separate tree, module paths are relative to the package source entry, with `.` selecting the directory mapping. Do not prepend the package name.
- Specifications for one module are merged before checking. Declarations include imports, structs, enums, traits, `helper fun`, and function or method signatures, along with `policy`, `invariant`, `gen` and `machine`. Duplicate specifications for a target and conflicting policies produce `SPEC001`.

### Appendix C.2 Static checking and policies

`lin spec check --spec-only` validates syntax and internal consistency before an implementation exists. `lin spec check` also compares declarations, parameter types, mutability and result types with the implementation and performs L1 policy analysis. A missing implementation, a structural mismatch or a policy violation prevents the affected module from proceeding to the next level.

A `policy` block can occur at module or function level. Follow `forbid` or `allow` with comma-separated policy items. Built-in capabilities are `unsafe`, `alloc`, `blocking`, `fs`, `net`, `process`, `threads` and `gc`. Use `call("std.time.*")` for calls and `import("std.http")` for imports. Use `read("glob")` and `write("glob")` for user-declared global read/write frame rules; accesses are tracked transitively across the call graph (with conservative violations for opaque indirect or dynamic calls), and `allow` exemptions match concrete global names by glob (for example, module-level `forbid write("*")` paired with function-level `allow write("gCounter")`). Group capabilities under `[spec.policies]`, for instance to enable `policy { forbid pure }` with this manifest fragment.

```toml
[spec]
entry = "specs"
min_cases = 500
timeout_ms = 5000

[spec.policies]
pure = ["unsafe", "alloc", "blocking", "fs", "net", "process"]
```

Policies cover the declarations and call paths that the tool can analyze. The runtime environment and the project remain responsible for external code, dynamic calls and unmodeled behavior.

### Appendix C.3 Domains, predicates and examples

In one library package, save the following files as `src/percent.lins` and `src/percent.lin`. The implementation of `Percent` changes only out-of-range inputs. The postcondition specifies only the result range. Three examples constrain individual points.

```lins
spec module .

policy { forbid unsafe, fs, net }

fun Percent(x: I64) -> I64 {
    domain { x in -50..=150 }
    ensures(y) { y >= 0 && y <= 100 }
    examples {
        (-1) => 0
        (42) => 42
        (120) => 100
    }
}
```

```lin
pub fun Percent(x: I64) -> I64 {
    if x < 0 { return 0 }
    if x > 100 { return 100 }
    x
}
```

- In `domain`, use `x in a..b`, `x in a..=b` or `x in [a, b]` for a generated range or a list of candidates. `requires` gives input preconditions. `ensures(y)` names the result `y` and constrains the state after the call. Explicit examples violating a precondition fail verification instead of being filtered out.
- An `examples` item can take the form `(args) => expected`, `(args) => expected where predicate` or `(args) => is pattern [where predicate]` (with `where` optional, replacing the legacy `=> let` form). Method examples can call a prepared receiver and inspect the modified `self`. Prepared values can be used for independent cases.
- Predicate expressions support bounded quantifiers and implication: `forall(lo..hi, i => pred)`, `forall(lo..=hi, i => pred)`, `forall(xs, x => pred)`, `forall(xs, (i, x) => pred)`, `exists(...)` and `implies(a, b)`.
- Top-level `helper fun Name[T](params) -> Ret { ... }` defines a specification-local pure helper reusable inside `.lins` predicates and examples; it forbids `pub`/`internal`, is excluded from signature alignment against the implementation, and emits zero bytes into production artifacts.
- `old(expr)` is confined to `ensures` and needs a snapshot-safe expression. Prefer scalar projections such as `old(self.balance)` for comparisons across a call. A pointer, managed reference or dynamic object cannot itself serve as a snapshot.
- `invariant Wallet { self.balance >= 0 }` constrains valid states of a type. `gen Order(seed) => ...` supplies a generator expression for a user type. A generic function can list verification instances with `instantiate [I64], [String]`.

### Appendix C.4 State machines

A `machine` describes transitions across multiple calls. This fragment assumes `Door.New()` creates a closed door, field `st` holds its state and `Open` and `Lock` update the state and return true on success.

```lins
spec module .

machine DoorFlow for Door {
    init => Door.New()
    state(self) => self.st
    initial: .Closed
    terminal: .Locked
    actions {
        Open() : .Closed -> .Open when self.Open()
        Lock() : .Closed -> .Locked when self.Lock()
    }
}
```

`init` constructs an instance, `state(self)` projects its state, `initial` gives the starting state and `terminal` specifies a final state. Actions name the allowed source and expected destination. Failure to reach a required non-initial state produces `SPEC006`.

An optional `verify { explore: bounded; maxDepth: 8; deadlockFree: true }` block enables bounded BFS state-space exploration and deadlock checking (default `explore: random`): when `deadlockFree: true` and a non-terminal state has no enabled transition, verification fails with `SPEC007`.

### Appendix C.5 Verification, replay and locking

Run these commands in the `Percent` example package. Use `lock` only for the initial baseline or after reviewing a specification change.

```bash
lin spec check --spec-only
lin spec check
lin spec lock
lin spec verify --seed 42 --format json
```

- `lin spec lock` writes `.lins.lock` at the package root. It records the set of specification files, per-file SHA-256 digests and a normalized configuration digest. Checking and verification compare an existing lock. File additions, removals, edits and configuration changes can produce `SPEC008`. Review both specifications and locks in version control. The lock itself does not prevent a writer from replacing it.
- Unless proof is explicitly enabled, `verify` follows static checks with L2 examples, generated tests and machine checks. `--seed` selects the generator seed, `--timeout` gives a timeout in milliseconds and `--keep-gen` retains the generated verifier source. `min_cases` requires valid cases. Filtering can leave fewer valid cases than total generated inputs.
- `--format json` reports top-level `status`, `lockedHashMatch` and individual `results`. With seed 42 this example runs 3 examples and 500 valid generated inputs. Entries can include `code`, `seed`, `validCases`, `totalGenerated` and `counterexample`. Both failure and an inconclusive result return exit status 1.
- A passing run covers only the checks and inputs exercised. A constant result of 42 satisfies the range predicate but fails the examples. Preserving every in-range input requires stating that property explicitly and selecting an appropriate verification method.

### Appendix C.6 Verification levels and results

`lin spec verify` starts with L1. With no explicit level or function verification mode, behavioral checks use L2. L3 is opt-in per function. L4 has a separate export command.

| Selection | Scope |
| --- | --- |
| `check` or `verify --level l1` | Declarations, signatures, policies and any existing specification lock. `check --spec-only` can check a specification before an implementation exists. |
| `verify --level l2` | Explicit examples, generated tests and machines. Skips L3 even for a function with `mode: prove`. |
| `verify --level l3` | A function with `requires` or `ensures` but no `verify` block uses `auto`. An explicit mode takes precedence. |
| `export --backend lean4` | Generate a separate Lean 4 project as described in Appendix C.7. `--level` does not accept `l4`. |

A function specification may contain `verify { mode: auto; unwind: 16 }`. The positive integer `unwind` defaults to 16 and limits expansion of constructs such as loops and bounded quantifiers. `test` uses L2. Both `auto` and `prove` attempt L3. For unsupported constructs, insufficient unfolding or an `unknown` response, `auto` can fall back to L2. `prove` requires a proof and cannot silently downgrade. A counterexample fails verification. If the input invariants and preconditions are found to be unsatisfiable together, the result is `SPEC006` with `inconclusive` status.

L3 performs bounded model checking on the typed intermediate representation of the implementation. `domain` selects generated L2 inputs and **does not restrict L3 inputs**. L3 assumes the input types, input invariants and `requires` clauses, then checks postconditions, invariants and safety obligations on modeled paths. For example, `domain { x in [0, 1, 254] }` for a `U8` parameter with no precondition still allows L3 to find a counterexample at `x = 255`. Operations such as division by zero can also fail a check.

- The pure value subset includes `Bool`, fixed-width integers `I8` through `I128` and `U8` through `U128`, `ISize`, `USize`, enums, value structs and some fixed-array operations. Integers follow Lin's width and wrapping rules. Pointer-sized integers use the selected target's 32- or 64-bit width. Floating point, strings, GC collections, raw pointers, concurrency and I/O are outside this subset.
- `--solver builtin|z3|cvc5` overrides `[spec].solver`. The built-in bit-vector solver is the default. `z3` and `cvc5` require the corresponding executable. Solver selection is excluded from the specification lock. Record the target, solver and unfolding bound when comparing results.
- Once L3 reports success, failure or an inconclusive result, the corresponding L2 generated property test is skipped. Explicit examples and machines may still produce separate L2 entries. Check the actual `level` and `status` of each entry in `results`. The requested level and top-level `status` alone do not establish the scope of a proof.

| Entry status | Meaning |
| --- | --- |
| `tested` | Checks passed on the executed inputs. Other inputs remain unchecked. |
| `proved` | L1 static checks succeeded, or L3 ruled out violating executions within the selected target, model and unfolding bounds. |
| `failed` | A check failed. `code` gives the reason and `counterexample` supplies a witness when available. `SPEC009` can also mean that a required proof could not be completed. |
| `inconclusive` | There were too few valid samples, insufficient state coverage, unsatisfiable assumptions or other barriers to a conclusion. |
| `exported` | Lean 4 definitions and proof obligations were generated. Check proofs separately. |

### Appendix C.7 Lean 4 export

`lin spec export --backend lean4 --out .lin/spec-export/lean4` uses the selected target's types and monomorphized implementation to generate module `.lean` files, `lakefile.lean` and `lean-toolchain`. Omitting `--out` uses the directory shown here. For each supported function the exporter emits a definition and a theorem skeleton named `<Fn>_spec`.

- Export supports pure integer and Boolean operations, translatable enums, structs, `helper fun` declarations and type invariants. `I128` and `U128` use `BitVec 128` with signed operations determined by the source type. L3 and L4 support different subsets.
- Preconditions scope the implementation and postcondition obligations. The proposition includes applicable safety conditions such as nonzero divisors. Input and result type invariants also participate, including values carried by supported `Option` and `Result` variants.
- Unsupported implementations, helpers or predicates produce `SPEC010`. Any failed entry makes the export command exit with a nonzero status. A directory containing partial output does not imply that every item was exported.
- `level: "L4", status: "exported"` records a successful export. The generated `by sorry` is a placeholder that Lean can accept with a warning. Review the statement and implementation, supply the proof, run `lake build` in the export directory and inspect dependencies with `#print axioms <Fn>_spec`. A dependency on `sorryAx` indicates an unfinished proof.
