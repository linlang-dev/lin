// One small, reproducible example for the homepage, Lin Spec, handbook and Playground.
// tests/site_examples.mjs checks the inputs and the displayed evidence against the CLI.
export const specification = `spec module .

fun Inc(x: U8) -> U8 {
    domain { x in [0, 1, 254] }
    ensures(y) {
        y >= x
        x == 255 || y == x + 1
    }
}`;

export const original = `pub fun Inc(x: U8) -> U8 {
    x + 1
}`;

export const corrected = `pub fun Inc(x: U8) -> U8 {
    if x == 255 { return x }
    x + 1
}`;

export const compareCounter = `${original.replace("pub fun Inc", "fun Before")}

${corrected.replace("pub fun", "fun")}

pub fun Main() {
    let x: U8 = 255
    Println("before = \${Before(x)}")
    Println("after  = \${Inc(x)}")
}`;

export const settings = `[spec]
min_cases = 32`;

export const commands = {
  l1: "lin spec check",
  l2: "lin spec verify --level l2 --seed 42",
  l3: "lin spec verify --level l3",
  l4: "lin spec export --backend lean4"
};

export const verificationRequest = {
  name: "lin_spec_verify",
  arguments: { path: ".", level: "l3", solver: "builtin" }
};

// The fields here are excerpts, not a second implementation of the verifier.
export const results = {
  l1: { level: "L1", status: "proved" },
  l2: {
    contract: "Inc", file: "src/counter.lins", line: 3, level: "L2", status: "tested", code: "",
    validCases: 32, totalGenerated: 32, seed: 42
  },
  failed: {
    level: "L3", status: "failed", code: "SPEC009",
    counterexample: {
      args: ["x=255"], actual: "0",
      violated: "ensures postcondition or safety invariant violated"
    }
  },
  proved: { level: "L3", status: "proved", message: "proved by builtin SMT solver" },
  l4: { level: "L4", status: "exported" }
};
