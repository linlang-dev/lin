# The Lin Programming Language Specification

> **Status**: Draft (Lin `0.21.0`) · **Authoritative**: [spec.md](spec.md) (Chinese) · **English Mirror**: This document  
> **Related**: [Design Decisions & Rationale](decisions.md) · [Compiler Architecture](architecture.md) · [Roadmap](roadmap.md)

This specification defines the lexical structure, grammar, and static and runtime semantics of the Lin programming language. It serves as the single reference for compiler implementations, standard library contracts, official documentation, and external tooling (parsers, formatters, LSP servers, and static analyzers). Design rationale and rejected alternatives live in [decisions.md](decisions.md); compiler internals and backend optimizations live in [architecture.md](architecture.md).

---

## 1. Overview and Notation

### 1.1 Positioning and Core Model

Lin is a statically typed, declarative, locally decidable application-level programming language:

- **Memory model**: Combines default value types (`struct`, `enum`, `Array[T, N]`) with tracing GC-managed references (`^T`). Non-memory resources are released explicitly with `defer`. Low-level code is isolated behind `unsafe`, unmanaged raw pointers (`*T`), `fixed`, `@NoGC`, and `bare` runtime-free mode.
- **Generics and polymorphism**: Declarative, 100% invariant generics `[T]`, `trait` bounds, and `dyn Trait` dynamic dispatch. Generic bodies are type-checked once at their declaration site against declared constraints.
- **Compile-time boundary**: Strongly typed attributes (`@Attr`), conditional compilation (`@When`), compile-time asset embedding (`@Embed`), and standalone-subprocess Source Generators.

### 1.2 Normative Terms

- **must / must not**: Mandatory rules; violations are compile-time errors or undefined behavior.
- **may**: Optional behavior.
- **Undefined behavior (UB)**: Triggered only by `unsafe` code or violated runtime preconditions; the compiler makes no guarantee about the result.
- **Implementation note**: Callout blocks document notable behavior or known divergences in the `0.21.0` reference compiler.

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

**Reserved keywords (30)** — cannot be used as identifiers anywhere:

```text
asm       box       break     const     continue  def       defer
else      enum      fixed     for       fun       if        import
in        internal  let       match     panic     pub       recover
return    select    self      spawn     struct    trait     try
unsafe    var
```


**Boolean literal tokens (2)**: `true`, `false`.

**Contextual keywords** (lexed as `ident`, recognized only in specific syntactic positions):

| Token | Valid Positions |
|---|---|
| `type` | Top-level transparent type alias when followed by `ident` |
| `as` | `import` module/symbol alias; cast expression `expr as Type` |
| `where` | Generic constraint clause on `trait`, `def`, `fun` (forbidden on `struct` / `enum`) |
| `dyn` | Trait object type `dyn Trait` |
| `file` | File-level attribute prefix `@file:Attr` |
| `_` | Discard statement `_ = expr`, default `select` arm, wildcard pattern, ignored sequence rest `..._`, inferred `Array[T, _]` length |

> `Self` is a reserved type name (lexed as `ident`, referring to the enclosing `trait`/`def` receiver type; declaring `struct`/`enum`/`trait`/`type` or a generic type parameter named `Self` is forbidden and reports `SEM060`). `null`, `nil`, and `none` are **not** keywords; they are ordinary identifiers.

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

> **Implementation note (0.21.0)**: `0b` and `0o` check `U128` (128-bit) overflow during lexing; `0x` and decimal literals retain raw text and are range-checked up to 128-bit during semantic analysis/lowering.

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
  - Forbidden inside `@NoGC` functions (`SEM041`).


#### 2.7.4 Character and Byte Literals

- **Character `'...'`**: Type `Char` (32-bit Unicode scalar value). Single-line, non-empty, holding one valid UTF-8 character or string escape (`\xHH` encodes as a Unicode code point).
- **Byte `b'...'`**: Type `U8`. Holds one ASCII byte (`< 0x80`) or byte escape (`\n`, `\r`, `\t`, `\\`, `\"`, `\'`, `\$`, `\0`, `\xHH`). `\u{...}`, non-ASCII bytes, and unknown escapes are lex errors.
- **Byte strings `b"..."` / `b#"..."#`**: Default type is read-only `Slice[U8]` (static-data zero-copy, `@NoGC`-compatible); conforms to `Array[U8, N]` or `Array[U8, _]` when expected. Supports `\` + `N` `#`s byte escapes; no interpolation, `\u{...}`, non-ASCII bytes, or `b"""..."""`. Raw newlines are permitted when `N > 0` and rejected when `N == 0`.

---

## 3. Modules, Packages, and Scope

### 3.1 Source Files and Directory-as-Module

- **Directory as module**: All `.lin` files in the same directory form a single module whose name is the directory name (must be a valid identifier).
- Source files contain no module header declaration; a **package** is defined by the root `lin.toml` (see Section 3.3).
- `*_test.lin` files are automatically skipped outside `test` and `bench` build modes.
- Top-level ordering: optional `//!` file doc comments → optional `@file:Attr` attributes → all `import` declarations → top-level declarations.

```ebnf
SourceFile = { FileAttr sep } { ImportDecl sep } { TopDecl sep } .
```

### 3.2 Imports

```ebnf
ImportDecl  = "import" ModulePath [ "as" ident | "{" ImportItems "}" ] .
ModulePath  = ident { "." ident } .
ImportItems = ImportItem { sep ImportItem } [ sep ] .
ImportItem  = ident [ "as" ident ] .
```

- Supports namespace imports (`import std.os`), aliased imports (`import std.os as o`), and explicit selective imports (`import std.os { Args; Exit as OsExit }`).
- Selective import of a missing symbol reports `SEM032`; inaccessible symbols report `SEM031`.
- Wildcard imports (`*`) and `pub import` re-exports are not supported.

### 3.3 Packages and Manifest (Summary)

A package is defined by `lin.toml`:

- `[dependencies]` accepts `"owner/name" = "^1.2.3"` (imported by short name) and `alias = { pkg = "owner/name", version = "1.2.3" }`. Each import name must resolve to a single package satisfying all constraints (`PKG007` on conflict).
- Version constraints: exact tag; `^` locks the first non-zero component; `~` locks major and minor; `*` picks the highest stable release. `lin.lock` records index, source, version, and commit.
- Build flags: `bare = true` (runtime-free mode; forbids depending on non-`bare` external packages, `PKG010`), `unsafe = true` (function bodies default to `unsafe` without changing the external API contract), `shared = true`, `static = true`, `no_libc = true`, `hot_update = true`, `sourcemap = true` (emits Source Map v3 `.mjs.map` with `//# sourceMappingURL=...` for `--target js`, also enabled via CLI `--sourcemap`).

### 3.4 Visibility

| Modifier | Visibility |
|---|---|
| *(none)* | Current module only |
| `internal` | Across subdirectories within the same `[package]`; hidden across packages |
| `pub` | Public across modules and packages |

- `struct` fields are module-private by default. Reading, writing, or directly constructing (by literal or positional syntax) a named `struct` containing non-public fields from another module reports `SEM031`.
- Anonymous `struct` fields are always public.
- Any visibility violation reports `SEM031`.

### 3.5 Scope and Shadowing

- Local scope takes precedence over module and imported scopes.
- Local `let`, `var`, and `const` may shadow outer locals and parameters. Duplicate binding names within a single `let` destructuring pattern are forbidden.

> **Implementation note (0.20.0)**:  
> 1. Re-declaring `let`/`var`/`const` with the same name in the same block is currently permitted (`let`/`const` shadowing `var` removes mutability; exiting `{ ... }` blocks and `for ... in` loops restores outer bindings and mutability).  
> 2. At module scope, aside from `def Type` / `def Type: Trait` (`SEM062`) and `enum(Int)` discriminants (`SEM075`), duplicate top-level declarations currently overwrite entries without an explicit error.

### 3.6 Naming and Receiver Conventions

Casing follows syntactic role and does not change with `pub`:

- **Types, `trait`s, `enum` variants, functions, and methods**: `PascalCase` (except private `@Extern` C symbol stubs).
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
- **Signed integers**: `I8`, `I16`, `I32`, `I64`, `I128` (16 bytes, 8-byte aligned; provides `@NoGC` `FromParts(lo: U64, hi: I64) -> I128`, `Low() -> U64`, `High() -> I64`), `ISize` (pointer width, 32 or 64 bits); each provides built-in associated constants `MIN` and `MAX` (e.g. `I64.MAX`, `I128.MIN`, `ISize.MIN`).
- **Unsigned integers**: `U8`, `U16`, `U32`, `U64`, `U128` (16 bytes, 8-byte aligned; provides `@NoGC` `FromParts(lo: U64, hi: U64) -> U128`, `Low() -> U64`, `High() -> U64`), `USize` (pointer width, 32 or 64 bits); each provides built-in associated constants `MIN` and `MAX` (e.g. `U64.MAX`, `U128.MAX`, `USize.MAX`).
- **Floating-point**: `F16` (IEEE-754 binary16 half-precision, 2 bytes; provides `@NoGC` `FromBits(U16) -> F16` and `ToBits() -> U16`), `F32` (IEEE-754 binary32), `F64` (IEEE-754 binary64); each provides built-in associated constants `MIN`, `MAX`, and `EPSILON`.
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
StructBody  = "{" { StructField sep } "}" .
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

### 4.5 Enumerations (`enum`)

`enum` is a value-type algebraic data type (ADT):

```ebnf
EnumDecl     = [ Vis ] "enum" [ "(" Type ")" ] ident [ TypeParams ] "{" { EnumVariant sep } "}" .
EnumVariant  = ident [ TupleVariant | StructBody | "=" Expr ] .
TupleVariant = "(" [ Type { "," Type } [ "," ] ] ")" .
```

- Supports unit variants (`Quit`), tuple variants (`Resize(I64, I64)`), and struct variants (`Click { x: I64; y: I64 = 0 }`, with optional defaults).
- **Fieldless integer-backed enums**: `enum(U32) FileMode { Read = 1; Write = 2 }`. The underlying integer type must be 64-bit or smaller (`enum(I128)` and `enum(U128)` are rejected with `SEM075`). Discriminants auto-increment from `0` and must be compile-time constants within range and unique (`SEM075`). Generic parameters and payloads are forbidden when a base type is specified. Extract via `mode as U32`; construct safely via the compiler-generated `E.FromRaw(n: Int) -> ?E`.
- Enums whose payloads all support equality automatically support `==` and `!=`.

### 4.6 Arrays `Array[T, N]` and Slices `Slice[T]`

- **`Array[T, N]`**: Fixed-length value array, stack/inline allocated, `@NoGC`-compatible. `N` must be a non-negative compile-time integer constant (literal or simple `const` arithmetic, `SEM072`). In local bindings initialized by a collection literal, annotations may omit args as `Array[T, _]` or `Array`.
- **`Slice[T]`**: Strictly read-only two-word `{ data, len }` contiguous view without capacity; cannot grow or mutate elements in place. Supports `[a..b]` sub-slicing and is `@NoGC` / `bare` compatible. See Section 9.3 for escape rules.

### 4.7 `Option[T]` (`?T`) and `Result[T, E]` (`T ! E`)

- `?T` is equivalent to `Option[T]` (`Some(T)` / `None`).
- `T ! E` is equivalent to `Result[T, E]` (`Ok(T)` / `Err(E)`).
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
- Traits with `Self`-typed parameters are restricted to static generic bounds and cannot be boxed as `dyn Trait`.
- `Any` is the built-in empty marker trait satisfied by all concrete types. Every `dyn` value supports `d.Is[T]() -> Bool` and `d.Downcast[T]() -> ?^T` via O(1) vtable `type_id` comparison; target type `T` must be a concrete type (cross-interface `dyn Trait` downcasting is rejected at compile time with `SEM050`).

### 4.10 Transparent Type Aliases (`type`)

```ebnf
TypeAliasDecl = [ Vis ] "type" ident [ TypeParams ] "=" Type .
```

- `type Alias = Target` expands in O(1), shares the same `TypeId`, forbids cycles (`SEM065`), and forbids `def Alias` (`SEM066`).

### 4.11 Generics and Invariance

- `struct`, `enum`, `trait`, `def`, and `fun` accept `[T, U]` generic parameters.
- All generic parameters are **100% invariant**.
- `where` clauses are allowed only on `trait`, `def`, and `fun` (forbidden on `struct` / `enum` / `type`); inline bounds such as `[T: A]` are not supported, and multiple bounds are joined only with `&` (e.g., `where T: A & B`).
- Generic bodies are type-checked once at declaration; call sites instantiate signatures and verify bounds (`SEM061`).

---

## 5. Type Inference and Conversions

### 5.1 Expected-Type Propagation (O(1) Local)

In contexts with a known local expected type (annotated `let`/`var`/`const`, call arguments, struct field initializers, `return`, `if`/`match` branches, `==`/`!=`, assignment RHS, inside `box`, and piercing `^U`), the following expressions conform in O(1):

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
2. Concrete `T` or `^T` converting to `dyn Trait` when `def T: Trait` holds (or `Trait == Any` and `T` is not `dyn`).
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
| `T` / `^T` | `dyn Trait` | `x as dyn Trait` | Requires `def T: Trait` (or `Any`), no `Self` param; `T` boxes on GC heap |
| `dyn Trait` | `?^T` / `Bool` | `d.Downcast[T]()` / `d.Is[T]()` | O(1) vtable `type_id` check |
| `*T` / `CFunc[F]` | `*U` / `CFunc[G]` | `p as *U` / `p as CFunc[G]` | Bit-pattern reinterpret; deref/call requires `unsafe` |
| `*T` / `CFunc[F]` | Integer (`<Int>`) | `p as T` | Reads numeric address and truncates/extends, `@NoGC`-safe (`USize` recommended) |
| Integer (`<Int>`) | `*T` / `CFunc[F]` | `a as *T` / `a as CFunc[F]` | Bit-pattern construction; deref/call requires `unsafe` |
| `*T` / Integer | `^T` | **Forbidden** | Isolates managed and unmanaged heaps (`SEM050`) |
| Lvalue (stack var/field/array element) | `*T` | `unsafe &x` | Zero-allocation address, valid for current stack frame only |
| `^T` / `String` / `List[T]` / `Slice[T]` | `*...` | `fixed (x) { unsafe x.AsPtr() }` | Managed objects and slices require both `fixed` and `unsafe` |
| `Array[T, N]` | `Slice[T]` | `arr.AsSlice()` | Zero-copy view, `@NoGC`-safe |
| `String` | `?*U8` (NUL-terminated) | `std.ffi.ToCString(s)` | Heap-allocated copy with `\0` (`.None` on `\0` or OOM); free with `unsafe std.alloc.Free` |
| `*U8` / `*CChar` | `String` | `unsafe std.ffi.StringFromC(p)` | Copies into GC-managed `String` |
| Scalar | `String` | `x.ToString()` / `"${x}"` / `DebugString(x)` | No implicit `ToString` (`I64ToString` deprecated) |
| `String` | `I64` / `U64` / `F64` | `I64.Parse(s)`, etc. | Strict parse returning `?T` (`std.strings`, no implicit `Trim()`) |

### 5.4 `?.`, `?[i]`, `??`, and `try`

- **`expr?.field` / `expr?.Method(...)` / `expr?[i]` / `expr?[a..b]`**: Requires `expr` of type `?T` (`SEM063`); yields `?U`, short-circuiting to `None`.
- **`lhs ?? rhs`**: Requires `lhs` of type `?T` or `T ! E` (`SEM063`); right-associative, evaluates `rhs` lazily only on `None` / `Err`.
- **`try expr`**: Requires `expr` of type `?T` or `T ! E` matching the enclosing function's return type (`?U` or `U ! E`, `SEM064`). Unwraps `T` or returns early. Forbidden to exit `defer` or `recover` (`SEM055`).

---

## 6. Declarations and Bindings

### 6.1 Constants and Variable Bindings

| Keyword | Scope | Mutability | Rules |
|---|---|---|---|
| `const` | Top-level, `def`, local | Compile-time constant | Scalar or `String` (omit `=` with `@Embed`); local integer `const` requires constant initializer (`SEM072`) |
| `let` | Local | Runtime immutable | Forbids reassignment and mutating value fields/elements (`SEM016`); `let _ = expr` forbidden (`SEM070`); supports irrefutable destructuring `let .(a, b)` / `let .{ x }` / `let [a, b]` (`Array[T, N]` only) |
| `let` | Module top-level | Non-rebindable | Thread-safe sync types only (`core.atomic.*`, `Mutex[T]`, `Channel[T]`, `SpinLock`, `OnceFlag`, `Once[T]`, `Lazy[T]`, `WaitGroup`, `RwLock[T]`, or structs thereof; otherwise `SEM047`) |
| `var` | Local | Runtime mutable | **Bare `var` forbidden at module top level** |
| `unsafe var` | Module top-level | Runtime mutable | Read/write requires `unsafe` (`SEM040`); accepts `@ThreadLocal` |

### 6.2 Functions and Parameters

```ebnf
FuncDecl  = [ Vis ] [ "unsafe" ] "fun" ident [ TypeParams ] "(" [ ParamList ] ")" [ "->" Type ] [ WhereClause ] ( Block | sep ) .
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
DefDecl   = "def" [ TypeParams ] TypeName [ "[" TypeArgList "]" ] [ ":" TraitList ] [ WhereClause ] "{" { DefMember sep } "}" .
TraitList = TraitRef { "," TraitRef } .
```

- **Inherent `def Type { ... }`**: Defines instance methods, associated functions, and associated `const`s. Unique per type within a single file (`SEM062`).
- **Trait `def Type: Trait1, Trait2 { ... }`**: Allows implementing multiple traits in one block. Each `(Type, Trait)` pair is globally unique (`SEM062`). Checked at declaration for missing methods, signatures, and supertraits (`SEM073`). A type's method namespace is flat; defining conflicting method names across `def Type`, `def Type: Trait`, or distinct generic trait instantiations (e.g., `ConvertTo[I64]` vs `ConvertTo[String]`) reports `SEM062` (rename or wrap in a newtype struct).
- **Orphan rule**: `def Type: Trait` must reside in the module defining either `Type` or `Trait`; blanket overrides are forbidden (`SEM052`).
- **Extension methods**: Plain `def Type { ... }` may extend external or primitive types. Extensions are visible **only** within their defining module or modules that explicitly `import` it. Inherent methods win; conflicting imports report `SEM051`.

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
| 5 | Left | `==`, `!=` |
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

### 8.2 Conditionals (`if` and `if let`)

```ebnf
IfExpr = "if" ( "let" Pattern "=" Expr | Expr ) Block [ "else" ( IfExpr | Block ) ] .
```

- The condition must have type `Bool` (`SEM012`).
- When used as a value expression, all non-diverging branches must be compatible and an `else` branch is required.
- Bindings introduced by `if let` are immutable and scoped to the `then` block.

### 8.3 Pattern Matching (`match`)

```ebnf
MatchExpr = "match" Expr "{" { MatchArm sep } "}" .
MatchArm  = Pattern [ "if" Expr ] "=>" Expr .
Pattern   = SinglePat { "|" SinglePat } .
SinglePat = "_"
          | [ "-" ] ( int_lit | str_lit | bool_lit | char_lit | byte_lit )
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

### 8.4 Loops (`for`) and Labels

```ebnf
ForExpr = [ ident ":" ] "for" ( Block
                              | "let" Pattern "=" Expr Block
                              | ident [ "," ident ] "in" Expr Block
                              | Expr Block ) .
```

- Supports infinite loops (`for { ... }`), condition loops (`for cond { ... }`, `Bool`), `for let pat = expr { ... }`, and iteration (`for x in iter` / `for i, v in iter` over `List`, `Slice`, `Array`, `Set`, `Map`, and `Iter[T]`).
- Only `for` loops may be labeled (`label: for ...`). `break [label]` and `continue [label]` target the innermost or named loop (`SEM067` if undefined).
- `match` and `select` do not intercept `break` or `continue`.

### 8.5 Divergence, `return`, `panic`, and `recover`

- Control flow diverges on `return [expr]`, `break [label]`, `continue [label]`, `panic expr` (`expr` must be `String`, `SEM011`), and calls to `@NoReturn` functions.
- Diverging branches are skipped during `if`/`match` type merging; code after a diverging statement emits `WARN001`.
- `recover { ... }` and `recover expr` return `T ! String`, catching inner `panic` messages as `Err(String)` (zero GC closure allocation, `@NoGC`-safe).
- `return`, `break`, `continue`, and `try` are forbidden from exiting `recover` (`SEM055`).

### 8.6 `defer`

- `defer stmt` / `defer { ... }` pushes a cleanup action onto the current coroutine's defer stack (supports repeated pushes in loops; captured snapshots are GC-tracked).
- Deferred actions execute deterministically in **LIFO** order on normal return or `panic` unwinding.
- A `panic` inside a `defer` is caught by the outer unwind while remaining deferred actions continue to run.
- `return`, `break`, `continue`, and `try` are forbidden from exiting `defer` (`SEM055`).

---

## 9. Concurrency and Memory Model

### 9.1 `spawn` and `Task[T]`

- `spawn expr` and `spawn { ... }` execute concurrently in a new coroutine and return `Task[T]`.
- `t.Join() -> T` waits for completion and returns the value; uncaught panics are rethrown at `Join`.
- `spawn recover { ... }` returns `Task[T ! String]`.
- Using `spawn`, `select`, or `<-` on a `!BuildTarget.HAS_THREADS` target reports `SEM065`.

### 9.2 Channels (`Channel[T]`), `<-`, and `select`

- `Channel[T]`, `Sender[T]`, and `Receiver[T]` are lightweight value handles to GC-managed state (reference semantics on copy/pass).
- **Blocking operations**:
  - Receive: `<-rx` returns `?T` (`None` when closed and empty).
  - Send: `tx <- val` returns `Unit ! ChanSendError`.
- **Non-blocking and close**: `TryRecv`, `TrySend`, and idempotent `Close`.
- **Multiplexing (`select`)**:

```ebnf
SelectExpr = "select" "{" { SelectArm sep } "}" .
SelectArm  = "_" Block
           | [ "let" ( ident | "_" ) "=" ] ( "<-" Expr | Expr "<-" Expr ) [ "if" Expr ] Block .
```

  - `select` arms do **not** use `=>` and require a `{ ... }` block body. `_` is an optional default arm (at most one, no `if` guard). Empty `select` or multiple `_` arms report `SEM060`.
  - When multiple arms are ready, one is selected; otherwise `select` blocks unless `_` is present.

### 9.3 GC Pinning (`fixed`) and `Slice[T]` Escape Rules

- **Non-moving tracing GC**: Managed objects do not relocate while alive (no concurrent compaction).
- **Pinning scopes (`fixed`)**: `fixed (a, b, ...) { ... }` and `fixed (a, b, ...) expr` form lexical GC keep-alive boundaries guaranteeing targets remain alive until the scope exits (including nested synchronous calls, excluding newly created inner closures or `spawn`). `fixed` does not alter variable types, performs zero heap allocation, and is `@NoGC`-safe.
  - Targets must contain GC-managed storage (`^T`, `String`, `StringBuilder`, `Slice[T]`, `List`, `Map`, `Set`, `Channel`/`Sender`/`Receiver`, `Task`, `Mutex`, function/closure, `dyn`, or composites containing them); otherwise `SEM010`.
  - Direct `fixed (slice)` is allowed together with in-block `unsafe slice.AsPtr()` for zero-copy raw-pointer access: the GC traces `Slice[T].ptr` as an interior pointer to keep its backing heap object alive (empty or stack/static-backed slices are also valid; writing through a raw pointer into read-only backing memory remains UB).
  - `fixed` is tracked per variable/member path: calling `x.AsPtr()` requires `x` itself or an owning prefix (e.g., `fixed (obj)` covers `obj.buf`, `fixed (list)` covers `list[i]`) to be pinned in the enclosing scope; other unpinned variables or temporary expressions report `SEM040`.
- **`Slice[T]` escape rules (`SEM077`)**:
  - Slices originating from `Slice[T]` literals, non-`^T` stack `Array[T, N]` slicing/`.AsSlice()`, or propagated through composite literals/`?.`/`??`/`try`/branches/calls are tracked as **stack-origin slices**.
  - **Stack-origin slices** must not escape via return values, struct/enum/tuple literals, assignment to fields/indices/`*p`/globals, `box`, channels, heap containers, closures, or `spawn`.
  - **Non-`var` parameter slices** may be returned (the caller remains responsible for the backing storage lifetime), but must not escape into heap containers, field/index/`*p`/global assignments, `box`, channels, closures, or `spawn`.

### 9.4 Atomics and Data Races

- `core.atomic` provides `Bool`, `I32`, `U32`, `I64`, `U64`, `Ptr[T]`, and `Fence()` with interior mutability and cross-thread synchronization.
- Safe lazy global initialization uses `std.sync.Once[T]` / `Lazy[T]` (`self` receiver); `@NoGC`/bare-metal multi-core contexts use `core.sync.{SpinLock, OnceFlag}` (in-place atomic value structs whose mutating methods and `OnceFlag.Abort` take `var self` — never copy by value after construction, and pair `TryBegin()` with `defer { once.Abort() }`); ordinary mutable global state must be `unsafe var` (optionally `@ThreadLocal`).
- Concurrent unsynchronized accesses to the same memory location where at least one is a write constitute a data race; data races in `unsafe` or shared mutable raw memory are undefined behavior.

---

## 10. Unsafe Code, FFI, and Bare Mode

### 10.1 `unsafe` Boundaries and `unsafe fun`

- `unsafe { ... }` and `unsafe expr` enter an unsafe context.
- `@file:Unsafe`, `@Unsafe`, and package-level `lin.toml` `unsafe = true` place function bodies inside an unsafe context by default **without altering the external API contract** (`pub fun` remains safe to call; `pub unsafe fun` still requires `unsafe` at the call site).
- **`unsafe fun` (and `pub unsafe fun`)** declares an unsafe function with caller preconditions: call sites must be inside `unsafe`, while **the body itself is NOT automatically `unsafe`** — hazardous operations inside must still be wrapped explicitly.
- The following require `unsafe` (`SEM040`):
  - Calling `unsafe fun`, `@Extern` functions, `CFunc[F]` values, or `asm` / `core.mem.VolatileRead` / `core.mem.VolatileWrite` / `core.hint.Unreachable` / `Char.FromCodeUnchecked`;
  - Reading or writing module-level `unsafe var`;
  - Unary address-of `&lvalue` (forbidden on top-level functions and on managed heap object fields/elements bypassing `fixed`);
  - Raw pointer dereference `*p`, auto-deref `p.field` / `p.Method()`, indexing `p[i]`, pointer arithmetic `p + n` / `p - n` / `p1 - p2 -> ISize` (forbidden on `*Unit` / `*CVoid`);
  - Calling `.AsPtr()` (`^T`, `String`, `List[T]`, `Slice[T]`, and heap-resident `Array[T, N]` must also be inside `fixed`);
  - Calling `List[T].SetLen(newLen)` (`@NoGC`-safe; element type `T` must not contain GC-managed pointers, otherwise `SEM041`; panics at runtime if `newLen < 0 || newLen > cap`).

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

- `@Extern("symbol", lib: "...", abi: "...", blocking: false)` declares an external C symbol, optional library, optional calling convention (`abi` accepts `""` / `"c"` for the target's default C ABI, and `"win64"` / `"sysv64"` for cross-ABI calls on `x86_64`; unknown `abi` reports `SEM044`, `"win64"` / `"sysv64"` on non-`x86_64` reports `SEM065`), and optional blocking flag (`blocking: true` wraps calls with `lin_nat_gc_enter_blocking`/`exit_blocking` to avoid stalling STW or starving `P`s while preserving integer and floating-point arguments/returns, `blocking: false` opts out; supported only on non-variadic functions/methods with at most 6 parameters and the target's default C ABI — rejected on `GlobalVar`, C varargs, `> 6` parameters, or explicit cross-ABI with `SEM047`); implies `@NoGC` and caller-side `unsafe`.
- `@Export("symbol", abi: "...")` exports a C-visible symbol (the symbol name must be pure ASCII; `abi` follows the same rules as `@Extern`); forbidden on generic functions, `def` methods, bodyless functions, or combined with `@Extern` (`SEM060`).
- `@ReprC` applies to `struct` (all fields must be FFI-safe) and fieldless `enum(Int)` (must declare a 64-bit or smaller integer base type); otherwise `SEM042`.
- **FFI-safe types**: 64-bit or smaller fixed-width integers (`I8`–`I64`, `U8`–`U64`)/`ISize`/`USize`/`core.ffi` C integers, `F32`/`F64`, `Bool`, `Unit`/`CVoid`, `*T`, `?*T`, `CFunc[F]`, `?CFunc[F]`, `@ReprC struct`, `@ReprC enum(Int)` (e.g., `std.ffi.GcHandle`), and `Array[T, N]` of FFI-safe elements. **`F16`, `I128`, and `U128` are NOT FFI-safe** (C compilers and platforms do not agree on register ABIs for `_Float16`/`__fp16` and `__int128`): pass `U16` bits (`ToBits`/`FromBits`), a `@ReprC struct { lo: U64; hi: U64 }` (`FromParts`/`Low`/`High`), or pointers `*F16`/`*I128`/`*U128` across FFI boundaries. Non-FFI-safe types in `@Extern`/`@Export` signatures, C varargs, or exported globals report `SEM043` (`SEM042` inside `@ReprC struct`).

### 10.4 Inline Assembly and Low-Level Primitives

- Inline assembly uses the standalone hard-keyword syntax `asm [(items...)] { ... }`: `{ ... }` is a brace-balanced raw text block, newline or `;` separated, supports `//` comments, defaults to `volatile`, requires `unsafe` (`SEM040`), is `@NoGC`-safe, and does not trigger lexer errors on foreign-arch syntax inside inactive `@When` branches. Parenthesized items support comma-separated operands (input `x`, in-out `var x`, output `out x`; integer/`Bool`/`Char`/pointer/`CFunc` types; `var`/`out` require mutable bindings `SEM016`; referenced as `${x}` in the body and allocated to physical registers), clobber strings (`"memory"`, `"cc"`, and architecture register names), and options `.Pure` (cannot combine with `"memory"`, `SEM044`) and `.NoReturn` (diverging expression satisfying `@NoReturn`). Native machine code is emitted directly from the controlled instruction table (barriers/system ops, x86_64/ARM64/RV64/LA64 register, shift, timer & memory ops, and raw `.byte`/`.hword`/`.word`; MCU bare-metal backends `riscv32-none`/`riscv64-none`/`thumbv7em-none` currently support operand-free ops and raw directives; unsupported text or operands report `BE002`).
- `SizeOf[T]()`, `AlignOf[T]()`, `OffsetOf[T]("field") -> I64`, and `TypeId[T]() -> U64` are safe, `@NoGC` compile-time layout and type-identity primitives (`TypeName[T]() -> String` returns the human-readable type name).
- `core.mem.VolatileRead` / `core.mem.VolatileWrite` perform volatile memory access (require `unsafe`).
- `@Align(N)` (`N` positive power of 2, `SEM065`) sets alignment; `@Section(".name")` (must start with `.`, `SEM065`) places symbols in a section; `@Used` prevents DCE pruning of unreferenced functions/methods/globals; `@Packed` removes inter-field padding and sets default alignment to 1 (dereferencing a raw pointer taken to an unaligned field is UB; use `core.mem.ReadUnaligned`/`WriteUnaligned`); `@Union` defines an untagged union `struct` (all fields at offset 0, forbids GC pointers or empty structs `SEM042`, literal initializes at most 1 field, no `==`/`!=`, reading a field requires `unsafe` `SEM040`, writing is safe); `@Interrupt("vector")` (`String`, e.g., `@Interrupt("SysTick")`, `@Interrupt("IRQ0")`) marks a `() -> Unit` interrupt handler implying `@NoGC` (`SEM066`).
- `core.mem` (a zero-import leaf module) provides `Copy`/`Move`/`Set`/`Zero`/`Equal` (8-byte `U64` word loops), `CheckedAlignUp`/`IsPowerOfTwo`, and `unsafe` low-level primitives: `Uninit[T]()` (skips stack zeroing; rejects types containing GC pointers `SEM041`; reading unwritten bytes is UB), `BitCast[To, From](val)` (compile-time equal-size check `SEM010`), `ReadUnaligned[T](ptr)`, and `WriteUnaligned[T](ptr, val)` (byte-wise load/store for unaligned addresses or `@Packed` fields).
- `core.hint.Unreachable()` must be called inside `unsafe` (`SEM040`), diverges semantically (satisfies `@NoReturn` and branch convergence), and lowers to `IrTerm.Unreachable`; executing it at runtime is UB.

### 10.5 `@NoGC` and `bare` Mode

- **`@NoGC` (`SEM041`)**: Function/method `@NoGC` and `@file:NoGC` (implied by `@Bare`, `@PanicHandler`, `@Interrupt`, `@Naked`, `@Extern`) forbid GC heap allocations and calling non-`@NoGC` functions/methods:
  - Forbidden: `box`, closures, `spawn`, string interpolation, string `+`, GC collection/map literals (`List`/`Set`/`Map`), `dyn Trait` boxing, and allocating APIs (`DebugString`, deprecated `I64ToString`, `StringBuilder`, `Mutex.New`, `List.Push`, `Map.Set`, `Set.Add`, `Seq`, `String.Chars`, etc.).
  - Allowed: value types `?T` / `T ! E`, `try`, `match`, `defer`, `recover`, `Array[T, N]`, `Slice[T]` literals, `b"..."`, static generics `[T]`, `*T`, `core.*` (including `core.ffi`, `core.alloc`, `core.sort`), and `@NoGC` helpers in `std.alloc`.
- **`bare` mode**: Package `bare = true` / CLI `--bare` (and `*-none` / `freestanding` bare-metal and `*-uefi` firmware targets) implies `@NoGC`, omits GC and scheduler linking, disables runtime builtins `Print`/`Println`/`Assert` (`SEM065`), and forbids depending on non-`bare` external packages (`PKG010`; `core.*` is always allowed).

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
- File-level attributes (`@file:NoGC`, `@file:Bare`, `@file:Unsafe`, `@file:When`) must precede `import`.
- Arguments may be positional or named and must be compile-time constants (`SEM046` undefined, `SEM047` invalid argument, `SEM068` invalid target, `SEM069` duplicate).
- Annotating a `struct` with `@Attribute` defines a custom attribute (`Attribute` is a built-in `struct` with optional fields `targets: Slice[AttrTarget] = [.All]` and `allowMultiple: Bool = false`, e.g., `@Attribute(targets: [.Func])`). Custom attribute fields must be compile-time constant scalars, `String`, fieldless `enum`, or slices thereof (`SEM045`); field defaults distinguish optional fields.
- `AttrTarget` variants: `All`, `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Field`, `Const`, `GlobalVar`, `TypeAlias`, `Param`.

### 11.2 Built-in Attributes (29)

| Attribute | Targets | Repeatable | Description |
|---|---|:---:|---|
| `@Attribute(targets, allowMultiple)` | `Struct` | No | Defines a custom attribute type |
| `@Test` | `Func` | No | Marks a test function (`()` or `^testing.Test`) |
| `@Bench` | `Func` | No | Marks a benchmark function (`()` or `^testing.Bench`) |
| `@Fuzz` | `Func` | No | Marks a fuzz target function (`^testing.Fuzz`; `lin test` replays seeds by default, `lin fuzz` runs coverage-guided fuzzing) |
| `@NoGC` | `Func`, `Method` (and `@file:`) | No | Forbids GC heap allocation |
| `@Bare` | `Func`, `Method` (and `@file:`) | No | Runtime-free mode; implies `@NoGC` |
| `@Unsafe` | `Func`, `Method` (and `@file:`) | No | Body defaults to `unsafe` context |
| `@PanicHandler` | `Func` | No | Single global uncaught-panic handler (`()` or `(String)` -> `Unit`); implies `@NoGC` |
| `@NoReturn` | `Func`, `Method` | No | Never returns (`Unit` `SEM053`, all paths diverge `SEM054`) |
| `@Inline(enable: Bool = true)` | `Func`, `Method` | No | Inlining hint/suppression |
| `@Cold` | `Func`, `Method` | No | Cold-path hint (suppresses inlining by default, symmetric to `@Inline`) |
| `@TailRec` | `Func`, `Method` | No | Guaranteed self-tail-recursion: statically requires all self-calls to be in tail position with no `var` parameters or `defer`/`recover` (otherwise `SEM066`), and unconditionally lowers them to an O(1)-stack loop in IR even under `--opt=none` |
| `@Weak` | `Func`, `Method`, `GlobalVar` | No | Weak symbol (emits `STB_WEAK` in bare-metal ELF32/ELF64 `.symtab`, ELF64 `.dynsym`, and `.a` archives; metadata-only on PE/Mach-O/WASM/JS) |
| `@Deprecated(message: String = "", replace: String = "", since: String = "", errorSince: String = "", level: DeprecationLevel = .Warning)` | `Struct`, `Enum`, `Trait`, `Func`, `Method`, `Field`, `Const`, `GlobalVar`, `TypeAlias` | No | Marks deprecated: emits `WARN003` (with migration `help` from `replace`), or escalates to compile error `SEM079` when `level: .Error` or declaring package/stdlib version reaches `errorSince` (SemVer validated) |
| `@Export(symbol: String = "", abi: String = "")` | `Func`, `Method`, `GlobalVar` | No | Exports a C ABI symbol with optional `"c"` / `"win64"` / `"sysv64"` calling convention (`SEM060` / `SEM044` / `SEM065`) |
| `@Extern(symbol: String = "", lib: String = "", abi: String = "", blocking: Bool = false)` | `Func`, `Method`, `GlobalVar` | No | Declares external C symbol, library, optional calling convention, and optional blocking flag (`blocking: true` on non-variadic default-ABI functions/methods with ≤6 params only); implies `@NoGC` and caller `unsafe` |
| `@ThreadLocal` | `GlobalVar` | No | Module-level `unsafe var` only (`SEM046`) |
| `@Interrupt(vector: String = "")` | `Func` | No | Bare-metal interrupt handler (`() -> Unit`); implies `@NoGC` (`SEM066`) |
| `@Naked` | `Func`, `Method` | No | Naked function (implies `@NoGC` and `@Unsafe`, zero prologue/epilogue/implicit `ret`, single `asm { ... }` body only `SEM066`, composable with `@Section`) |
| `@Align(bytes: I64)` | `Struct`, `GlobalVar` | No | Explicit alignment in bytes (positive power of 2, `SEM065`) |
| `@Section(name: String)` | `Func`, `GlobalVar` | No | Output section name (must start with `.`, `SEM065`) |
| `@Used` | `Func`, `Method`, `GlobalVar` | No | Prevents DCE pruning of unreferenced symbols |
| `@Packed` | `Struct` | No | Removes inter-field padding (align 1; use `ReadUnaligned`/`WriteUnaligned` for unaligned fields) |
| `@Union` | `Struct` | No | Untagged union (forbids GC pointers `SEM042`, reading fields requires `unsafe` `SEM040`) |
| `@Embed(path: String, optional: Bool = false)` | `Const` | No | Compile-time asset embedding (`SEM065`) |
| `@BuildParam(name: String)` | `Const` | No | Compile-time build parameter injection (`CLI -P/--param` > `lin.toml [params]` > code default; omit `=` to mark required, `SEM065`) |
| `@Suppress(codes: Slice[String])` | `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Const`, `GlobalVar`, `TypeAlias` (and `@file:`) | **Yes** | Locally suppresses the listed warning diagnostic codes (only warning-severity codes such as `WARN001`–`WARN006` and `AUD005`; error or unknown codes report `SEM047`) |
| `@GlobalAllocator` | `GlobalVar` | No | Designates the global unmanaged allocator (type must implement `core.alloc.Allocator` with `@NoGC` methods; at most one per program, `SEM064`; overrides the `@Weak` default hooks at link time) |
| `@When(cond: Bool)` | `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Const`, `GlobalVar`, `TypeAlias` (and `@file:`) | **Yes** | Conditional compilation pruning |
| `@ReprC` | `Struct`, `Enum` | No | C ABI compatible layout (`SEM042`) |
| `@Intrinsic` | `Struct`, `Enum`, `Func`, `Method` | No | Compiler intrinsic; restricted to `core`/`std` (`SEM078`) |
| `@Derive(traits: Slice[DeriveTrait])` | `Struct`, `Enum` | No | Automatically derives `.Ord` and/or `.ToString` (`SEM061` if any field or variant payload lacks the trait) |
| `@serde.Serializable(renameAll: Naming = .None, denyUnknown: Bool = false)` | `Struct`, `Enum` | No | `std.serde` serialization Source Generator marker (emits in-module `serde.Serialize`/`Deserialize`, paired with `@serde.Field`) |
| `@audit.NoAlloc` | `Func`, `Method` | No | `core.audit` / `lin audit` call-graph contract: forbids reachable GC/unmanaged allocations and unverified `@Extern` or indirect calls (`AUD001`, no signature coloring) |
| `@audit.NoBlocking` | `Func`, `Method` | No | `core.audit` / `lin audit` call-graph contract: forbids reachable blocking primitives and `@Extern(..., blocking: true)` (`AUD002`) |
| `@audit.NoUnsafe(transitive: Bool = false)` | `Func`, `Method` | No | `core.audit` / `lin audit` contract: forbids `unsafe` / `@Extern` in the function (and non-`core`/`std` callees when `transitive: true`) (`AUD003`) |
| `@audit.Trust(noAlloc: Bool = false, noBlocking: Bool = false, reason: String = "")` | `Func`, `Method` | No | `core.audit` explicit attestation boundary (listed in `lin audit` reports; empty `reason` warns `AUD005`) |

### 11.3 Conditional Compilation (`@When` and `BuildTarget`)

`@When(cond)` prunes declarations linearly prior to semantic analysis (before `SEM062` uniqueness checks). Referencing a pruned module or symbol reports `SEM065` with the required condition.

`BuildTarget` compile-time constants (e.g., `@When(BuildTarget.OS == .Windows || BuildTarget.IS_UNIX)`, `@When(BuildTarget.MODE == .Test && BuildTarget.HAS_THREADS)`):

| Constant | Type | Values / Description |
|---|---|---|
| `BuildTarget.OS` | `TargetOS` | `.Windows`, `.Linux`, `.MacOS`, `.FreeBSD`, `.Android`, `.Ohos`, `.Ios`, `.IosSim`, `.Wasi`, `.Uefi`, `.Freestanding` |
| `BuildTarget.ARCH` | `TargetArch` | `.X86_64`, `.AArch64`, `.Wasm32`, `.RiscV32`, `.RiscV64`, `.LoongArch64`, `.Thumbv7em`, `.Js` |
| `BuildTarget.MODE` | `BuildMode` | `.Normal` (regular build), `.Test` (test), `.Bench` (benchmark) |
| `BuildTarget.IS_UNIX` | `Bool` | Whether the target is Unix-like |
| `BuildTarget.IS_TEST` | `Bool` | Whether building in test mode |
| `BuildTarget.POINTER_WIDTH` | `I64` | Target pointer width (`32` or `64`) |
| `BuildTarget.HAS_GC` | `Bool` | Capability bit: GC runtime available |
| `BuildTarget.HAS_FS` | `Bool` | Capability bit: filesystem available |
| `BuildTarget.HAS_PROCESS` | `Bool` | Capability bit: process / environment available |
| `BuildTarget.HAS_NET` | `Bool` | Capability bit: network sockets available |
| `BuildTarget.HAS_THREADS` | `Bool` | Capability bit: multithreading available |
| `BuildTarget.Param(name: String)` | `String` | Reads a compile-time parameter as `String` (`""` if unset; usable in `@When`) |
| `BuildTarget.ParamBool(name: String)` | `Bool` | Reads a compile-time parameter as `Bool` (`true`/`1` is true; unset/`false`/`0` is false) |
| `BuildTarget.ParamInt(name: String)` | `I64` | Reads a compile-time parameter as `I64` (`0` if unset; usable in `@When`) |

### 11.4 Compile-Time Asset Embedding (`@Embed`) and Build Parameters (`@BuildParam`)

`@BuildParam("key")` attaches to a top-level `const` (`String`, `Bool`, or `I8`/`I16`/`I32`/`I64`/`ISize`/`U8`/`U16`/`U32`/`U64`/`USize`) with precedence **`CLI -P/--param` > `lin.toml [params]` > code default**. Omitting `=` marks the parameter required (missing or invalid/out-of-range values report `SEM065`). Pass parameters on the CLI via `-P k=v`, `-Pk=v`, `-P flag` (defaults to `true`), `--param k=v`, or `--param=k=v`. Unused CLI parameters emit `WARN006`. Defaults may be declared in `lin.toml` under `[params]` (strings, booleans, and integers with optional `_` separators).

`@Embed("path")` or `@Embed("path", optional: true)` attaches to a top-level `const` (omitting `=`). Paths are relative to the source file; empty, absolute, and `..` paths are rejected (`SEM065`). Pruned `@When` branches are not read from disk.

- **Single file**: binds to `String` or `Slice[U8]` (placed in `.rodata`; works in `bare` mode).
- **Directory / glob**: binds to `core.embed.Fs` (e.g., `@Embed("assets/**/*.txt")`), a zero-GC read-only LEF2 binary archive in `.rodata` (`Len`/`IsEmpty`/`Has`/`Get`/`GetString`/`PathBytesAt`).

### 11.5 Source Generator Contract

Code generation runs as standalone pure-Lin subprocesses registered under `[[generators]]` in `lin.toml` (using `std.gen`):

- **`phase = "pre"`**: Runs before source collection, consumes declared external `inputs`, and emits into an isolated generated directory added to the module search path.
- **`phase = "sem"` (default)**: Runs after parsing and initial semantic analysis, receives a read-only semantic snapshot JSON, and returns `.gen.lin` sources plus diagnostics mapped back to original source lines.

---

## 12. Program Execution and Runtime Boundaries

### 12.1 Entry Point and Termination

- The entry point for hosted and desktop `bare` programs is `pub fun Main() -> I64` (or `pub fun Main()`, exiting with code `0`; bare-metal targets permit `pub fun Main()`).
- In `bare` mode, `Main` runs as a plain synchronous function rather than a coroutine `Task`.
- **Custom `_start` and UEFI `efi_main` entry (`bare` mode only)**: Under `bare = true` / `--bare` / `*-none` / `*-uefi` targets, user code may take over the program entry point with `@Export("_start")` (typically combined with `@Naked`, or as a regular `@NoGC` function); on `*-uefi` targets (`x86_64-uefi`, `aarch64-uefi`, `riscv64-uefi`, `loongarch64-uefi`), user code may also define `@Export("efi_main") pub fun EfiMain(imageHandle: *CVoid, systemTable: *CVoid) -> USize` directly as the PE32+ EFI Application `AddressOfEntryPoint`. Defining `Main()` is then optional (defining both remains valid). Native and bare-metal backends skip emitting the built-in `_start` / `Reset_Handler` bootstrap stub and point the artifact entry (`e_entry` / `AddressOfEntryPoint` / `LC_MAIN` / Cortex-M Reset Vector with Thumb bit `| 1`) directly to the user entry. Defining `@Export("_start")` outside `bare` mode is rejected at semantic analysis with `SEM060`.
- On normal return, all pending `defer`s execute. An uncaught `panic` invokes the global `@PanicHandler` if registered (not invoked when caught by `recover`); `bare` mode defaults to a hardware trap (`ud2` / `brk #0` / `unreachable` / `ebreak`).

### 12.2 Integer Overflow, Division by Zero, and Bounds

- **Integer arithmetic overflow**: Signed and unsigned `+`, `-`, `*`, and unary `-` use **two's-complement wrapping** semantics at runtime without panicking. Unsuffixed integer literals are range-checked at compile time (`SEM010`).
- **Integer division and remainder**: Integer `/` **truncates toward zero**, and `%` is the **remainder** whose sign matches the dividend (e.g., `-7 / 3 == -2`, `-7 % 3 == -1`, `7 % -3 == 1`). Signed minimum `T.MIN / -1` and `T.MIN % -1` wrap to `T.MIN` and `0` across all targets without trapping. Dividing or taking remainder by `0` triggers runtime `lin_panic` unwinding (`bare` traps or calls `@PanicHandler`).
- **Bounds checks**: Out-of-bounds indexing or slicing on `Array`, `Slice`, `List`, and `String` triggers `lin_panic`.
- **Floating-point**: Follows IEEE-754 (`F16` / `F32` / `F64`).

### 12.3 Core and Standard Library Contracts (Summary)

The following types and packages from `core` / `std` integrate directly with language syntax (see the online API Docs for full APIs):

- **Language-integrated core types**: `List[T]`, `Map[K, V]`, `Set[T]` (lightweight value handles with reference semantics; keys require `Eq` + `Hash`), `StringBuilder`, `Seq[T]`, `MutListView[T]`, `Iter[T]`, `ReadSeq[T]`, `MutSeq[T]: ReadSeq[T]`, `Close`, `ToString`, `Eq`, `Ord`, `Hash` (`Ordering`/`TargetOS`/`TargetArch`/`BuildMode` implement `@NoGC Hash`).
- **`core.*` (zero-OS, zero-GC, `--bare` and WASM compatible)**:
  - `core.ffi` (`CChar`..`CVoid`, `CFunc[F]`, `CStr`), `core.alloc` (`Allocator`, `FixedBufferAllocator`, `TryAllocOne`/`TryAllocArray`/`FreeOne`/`FreeArray`), `core.sort` (closure-free `@NoGC` iterative Introsort and binary search: `IsSorted*`/`BinarySearch*` over `ReadSeq[T]`, `Sort*`/`Reverse` over `MutSeq[T]`, replacing removed `std.prelude.SortRange`).
  - `core.embed.Fs` (`@Embed` read-only LEF2 archive), `core.bits` (SWAR bit counts and LE/BE endian read/write), `core.math` (unified `@NoGC` IEEE-754 `ParseF64`/`FormatF64` kernel, WASM32-trap-safe math functions, and `I64`/`U64`/`USize` `Checked*`/`Saturating*` extension methods), `core.mem`, `core.fmt` (`ByteWriter`, `FixedBuf`, and `WriteString` replacing `WriteStr`), `core.sync` (`SpinLock`, `OnceFlag`, keeping `var self` + `Abort(var self)`), `core.atomic`, `core.arch`, `core.cpu` (zero-GC CPU feature detection `Feature` / `Has`, short-circuited at compile time under `--cpu`), `core.mmio` (8/16/32/64-bit `Reg*`/`RoReg*`/`WoReg*`, `FromAddr`), `core.buf` (`RingBuf`, `FixedVec[T]: MutSeq[T]`), `core.simd` (128-bit and 256-bit vectors and operator traits), and `core.hint`.
- **`std.*` (application-level standard library; read-only byte inputs take `Slice[U8]`, lengths/indices use `I64`, structured errors replace `! String` and sentinels; `std.cli` and `std.log` removed in `0.20.0`)**:
  - `std.prelude`: `List.Pop(var self) -> ?T`, `List.{AsSlice, Cap}`, `*.IsEmpty()`, `{List, Map, Set, StringBuilder}.{WithCapacity, Reserve, Clear}`, `StringBuilder.AppendSlice(Slice[U8])`, `String.FromBytes(Slice[U8])`, `String.Chars()`, `Mutex.With[R](self, (^T) -> R) -> R` (`SortRange` removed).
  - `std.strings`: `Char.FromCode(U32) -> ?Char`; strict scalar `Parse(String) -> ?T` (no implicit `Trim()`); `IndexOf`/`LastIndexOf -> ?I64`, `ToAsciiLower`/`ToAsciiUpper`, `String.Join(Slice[String], sep)`, `Split("")` by UTF-8 codepoints.
  - `std.io` & `std.bytes`: `IoError`/`IoErrorKind: Hash`, `Reader`/`Writer`/`Flush`/`Seeker`/`SeekFrom`, `BufReader`/`BufWriter`/`LimitReader`; `std.bytes` provides `def Slice[U8]` extension algorithms (symmetric with `std.strings`, while slice equality uses native value-semantic `Slice[T]` `==`/`Eq`), `bytes.Join`, and an auto-compacting `Buffer: io.Reader, io.Writer, fmt.ByteWriter, ToString` backed by `core.mem.Move`.
  - `std.runtime`: split by capability bit into `gc.lin` (`HAS_GC`: `GcCollect()`, `GcStats: ToString`, `ReadGcStats()`, heap profiling) and `sched.lin` (`HAS_THREADS`: `Yield`, `Blocking`, `DumpTasks`, `WaitSlot: Close`, CPU profiling); `CollectCpuProfile` removed.
  - `std.fs`, `std.os` & `std.process`: `std.fs` provides `ReadBytes`, `WriteBytes(path, Slice[U8])`, `IsDir`, `Lstat`, `ReadLink`, `File.{Seek, Sync, ReadAllString, WriteString -> Unit ! IoError}`, and non-symlink-following `RemoveAll`; `std.os` provides `HostOs`, `TempDir`, `Executable`, `ReadStdinLine -> ?String ! IoError`, `Stdin`/`Stdout`/`Stderr` (`Flush`, `RunCmd` removed); `std.process` provides `Command.{EnvRemove, EnvClear}` and `Output.IsSuccess`.
  - `std.crypto`, `std.tls`, `std.net` & `std.http`: `std.crypto` provides pure-Lin modern cryptography (SHA-256/384/512, HMAC/HKDF, AES-128/256-GCM, ChaCha20-Poly1305, X25519, Ed25519, ECDSA P-256/P-384, RSA PKCS#1 v1.5 & PSS, ASN.1 DER/PEM, PKCS#8 v1/v2 private key parsing, X.509 chain verification, and `@NoGC` `ConstantTimeEq`/`Zeroize`); `std.tls` provides a zero-dependency RFC 8446 TLS 1.3 client and minimal single-certificate server (`tls.Stream.Connect`/`ConnectWith`, `tls.ServerConfig.FromPem` + `tls.Stream.AcceptWith`, OS root store `LoadSystemRoots`, bidirectional `KeyUpdate`, and dynamic `SetReadTimeout`/`SetWriteTimeout`); `std.net` unifies `! io.IoError`, `time.Duration`, `FooWith(opts)`, `Shutdown`/`LocalAddr`/`PeerAddr`, Windows UDP IOCP, and pure-Lin DNS; `std.http` provides a pure-Lin HTTP/1.1 and native HTTPS (TLS 1.3) client/server stack (`HttpError`, `Transport`/`DefaultTransport`, pooled Keep-Alive `Client`, `Request`/`Response`, WHATWG SSE streaming `OpenSse`/`SseReader` and `ResponseWriter.BeginSse`/`SseWriter`, and streaming/upgrade hooks `Server.ServeWithWriter` + `ResponseWriter.Hijack`).
  - `std.json`, `std.encoding`, `std.hash`, `std.rand`, `std.sync`, `std.time`, `std.ffi`, `std.alloc`, `std.testing`, `std.hot`: `std.json` uses `Value.Obj(Map[String, Value])`, `JsonError`, strict defaults (`allowDuplicateKeys: false`, `maxDepth: 128`), and `ParseWith`/`StringifyWith`/`TryStringifyWith`; `std.encoding` provides `EncodingError`, strict RFC 4648 Base64, and RFC 3986 URL + `FormUrl*`; `std.hash` provides `@NoGC` `Fnv1a64`/`Crc32` and `Sha256(Slice[U8]) -> Array[U8, 32]`/`Sha256Hasher`; `std.rand` separates `@NoGC` `Rng` (`FromSeed`/`NextRange`) from `AppendBytes`; `std.sync` provides `Once`/`Lazy`/`WaitGroup`/`RwLock[T]` (`self` receivers; guards take `var self` on `Unlock`/`Close`); `std.time` (`Duration`/`Instant`/`SystemTime: Hash` and `Channel`/`Receiver.RecvTimeout(Duration)`); `std.ffi` (`ToCString -> ?*U8`, `GcHandle` `FromRaw`/`ToRaw`/`Close`); `std.alloc` (`SystemAllocator`/`ArenaAllocator`/`PoolAllocator: core.alloc.Allocator`, `TryAllocUninit`); `std.testing` (`AssertOk`/`AssertErr`/`AssertSome`/`AssertNone`); `std.hot` (`runtime/hot/` RCU VM facade, `OnReload((Report) -> Unit)`).

---

## Appendix A: Core EBNF Grammar Summary

```ebnf
(* Source files and modules *)
SourceFile    = { FileAttr sep } { ImportDecl sep } { TopItem sep } .
TopItem       = { Attr } ( TopDecl | "{" { TopItem sep } "}" ) .
ImportDecl    = "import" ModulePath [ "as" ident | "{" ImportItems "}" ] .
ModulePath    = ident { "." ident } .
ImportItems   = ImportItem { sep ImportItem } [ sep ] .
ImportItem    = ident [ "as" ident ] .

(* Top-level declarations *)
TopDecl       = StructDecl | EnumDecl | TraitDecl | DefDecl | FuncDecl
              | TypeAliasDecl | ConstDecl | GlobalLetDecl | GlobalVarDecl .
Vis           = "pub" | "internal" .
TypeParams    = "[" ident { "," ident } [ "," ] "]" .
BoundList     = TraitRef { "&" TraitRef } .
WhereClause   = "where" WherePred { "," WherePred } [ "," ] .
WherePred     = ident ":" BoundList .
TraitRef      = ModulePath [ "[" TypeArgList "]" ] .

StructDecl    = [ Vis ] "struct" ident [ TypeParams ] ( StructBody | TupleBody ) .
StructBody    = "{" { StructField sep } "}" .
StructField   = { Attr } [ Vis ] [ "let" ] ident ":" Type [ "=" Expr ] .
TupleBody     = "(" [ TupleField { "," TupleField } [ "," ] ] ")" .
TupleField    = { Attr } [ Vis ] [ "let" ] Type [ "=" Expr ] .

EnumDecl      = [ Vis ] "enum" [ "(" Type ")" ] ident [ TypeParams ] "{" { EnumVariant sep } "}" .
EnumVariant   = ident [ "(" [ TypeList ] ")" | StructBody | "=" Expr ] .

TraitDecl     = [ Vis ] "trait" ident [ TypeParams ] [ ":" TraitList ] [ WhereClause ] "{" { TraitMember sep } "}" .
DefDecl       = "def" [ TypeParams ] ModulePath [ "[" TypeArgList "]" ] [ ":" TraitList ] [ WhereClause ] "{" { DefMember sep } "}" .
TraitList     = TraitRef { "," TraitRef } .

FuncDecl      = [ Vis ] [ "unsafe" ] "fun" ident [ TypeParams ] "(" [ ParamList ] ")" [ "->" Type ] [ WhereClause ] ( Block | sep ) .
ParamList     = Param { "," Param } [ "," ] .
Param         = [ "var" ] ( "self" | ident ":" [ "..." ] Type ) | "..." .

TypeAliasDecl = [ Vis ] "type" ident [ TypeParams ] "=" Type .
ConstDecl     = [ Vis ] "const" ident [ ":" Type ] [ "=" Expr ] .
GlobalLetDecl = "let" ident [ ":" Type ] "=" Expr .
GlobalVarDecl = [ Vis ] "unsafe" "var" ident [ ":" Type ] [ "=" Expr ] .

(* Types *)
Type          = PrefixType [ "!" PrefixType ] .
PrefixType    = ( "^" | "*" | "?" ) PrefixType | PrimaryType .
PrimaryType   = ModulePath [ "[" TypeArgList "]" ]
              | "dyn" ModulePath [ "[" TypeArgList "]" ]
              | "(" Type ")"
              | "(" [ ParamTypeList ] ")" "->" Type
              | "struct" "(" [ TypeList ] ")"
              | "struct" "{" { ident ":" Type sep } "}" .
TypeArgList   = TypeArg { "," TypeArg } [ "," ] .
TypeArg       = Type | "_" | int_lit .

(* Statements and control flow *)
Block         = "{" { Stmt sep } [ Expr ] "}" .
Stmt          = ConstDecl | LocalBind | DestructStmt | DiscardStmt
              | DeferStmt | AssignStmt | Expr .
LocalBind     = ( "let" | "var" ) ident [ ":" Type ] "=" Expr .
DestructStmt  = "let" Pattern [ ":" Type ] "=" Expr .
DiscardStmt   = "_" "=" Expr .
DeferStmt     = "defer" ( Block | Expr ) .
AssignStmt    = Expr AssignOp Expr .
AssignOp      = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "&=" | "|=" | "^=" | "<<=" | ">>=" .

IfExpr        = "if" ( "let" Pattern "=" Expr | Expr ) Block [ "else" ( IfExpr | Block ) ] .
MatchExpr     = "match" Expr "{" { MatchArm sep } "}" .
MatchArm      = Pattern [ "if" Expr ] "=>" Expr .
SelectExpr    = "select" "{" { SelectArm sep } "}" .
SelectArm     = "_" Block
              | [ "let" ( ident | "_" ) "=" ] ( "<-" Expr | Expr "<-" Expr ) [ "if" Expr ] Block .
ForExpr       = [ ident ":" ] "for" ( Block | "let" Pattern "=" Expr Block | ident [ "," ident ] "in" Expr Block | Expr Block ) .

(* Attributes *)
Attr          = "@" [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
FileAttr      = "@" "file" ":" [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
AttrArgs      = AttrArg { "," AttrArg } [ "," ] .
AttrArg       = [ ident ":" ] Expr .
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

### Appendix B.1: Semantic Errors (`SEM0xx`)

| Code | Meaning |
|---|---|
| `SEM010` | General type mismatch, invalid operation, integer literal out of range, missing `Eq`/`Hash`/`Ord`, non-managed `fixed` target |
| `SEM011` | Return value type mismatch (including non-`String` `panic` argument) |
| `SEM012` | Condition or `match` guard is not `Bool` |
| `SEM015` | Undefined identifier, symbol, function, or method |
| `SEM016` | Cannot mutate or pass as `var`: `struct` `let` field, immutable binding, `const`, or non-lvalue |
| `SEM019` | Unknown or unconstructible `struct`/`enum`/variant/field, or missing required field |
| `SEM026` | Wrong argument count or type-argument count |
| `SEM031` | Visibility violation (private or cross-package `internal`) |
| `SEM032` | Selective import symbol does not exist in target module |
| `SEM040` | Missing `unsafe` boundary or `fixed` scope (including `&` bypassing `fixed` on managed heap objects) |
| `SEM041` | `@NoGC` violation |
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
| `SEM062` | Duplicate `def Type` in same file, duplicate `def Type: Trait` globally, or duplicate method name on the same type |
| `SEM063` | Invalid `?.`/`?[` (requires `Option`) or `??` (requires `Option` or `Result`) |
| `SEM064` | Invalid `try`, or invalid `@PanicHandler` |
| `SEM065` | Target capability gate (`@When`-pruned, missing `HAS_THREADS`, `bare` builtin, non-`x86_64` cross-ABI), `@Embed` error, cyclic `type` alias, invalid `@Align`/`@Section` |
| `SEM066` | `def` on type alias forbidden, or invalid `@Interrupt` / `@Naked` / `@TailRec` |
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
| `PKG001` | Dependency error in `lin.toml` |
| `PKG002` | Invalid Git dependency |
| `PKG003` | Cannot checkout dependency version/ref |
| `PKG004` | Cannot write `lin.lock` |
| `PKG005` | Cannot resolve `pkg@version` from index |
| `PKG006` | Locked version missing or altered in index |
| `PKG007` | Import name conflicts with another dependency |
| `PKG008` | Checked-out package `lin.toml` mismatches index |
| `PKG009` | Failed to load imported module |
| `PKG010` | `bare` package depending on a non-`bare` external package |

### Appendix B.3: Generator (`GEN0xx`), IR (`IR0xx`), and Backend (`BE0xx`) Errors

| Code | Meaning |
|---|---|
| `GEN001` | Source Generator configuration, build, or runtime failure, or generator-emitted diagnostic |
| `IR001`–`IR019` | Internal IR structure and validation errors (excluding reserved `IR006`; invalid layout, GC offset, CFG, terminator, vreg, vtable, etc.) |
| `BE001` | Unresolved symbol, local label, direct call, extern call, or undefined function |
| `BE002` | Unsupported inline assembly instruction for the target architecture |
| `BE003` | Attempt to link an external C symbol under `no_libc` / `--no-libc` |
| `BE004` | Failed to write output artifact (executable, object file, hot-update baseline metadata) |
| `BE005` | Missing entry function `Main()` |
| `BE006` | Invalid `@Interrupt` vector name |
| `BE007` | Bare-metal Flash or RAM overflow |
| `BE008` | Floating-point literal or operation under `--soft-float` |
| `BE009` | Unsupported native target or missing emitter/linker |
| `BE010` | Hot-update (`--hot-update`) patch ABI mismatch (baseline type layout, function signature, or global changed) |
