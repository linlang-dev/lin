// The homepage, the guide and the Playground use the same progress example.
export const contract = `spec module .

policy { forbid unsafe, fs, net }

fun Percent(x: I64) -> I64 {
	domain { x in -50..=150 }
	ensures(y) { y >= 0 && y <= 100 }
	examples {
		(42) => 42
		(120) => 100
	}
}`;

export const original = `pub fun Percent(x: I64) -> I64 {
	if x > 100 { return 100 }
	x
}`;

export const corrected = `pub fun Percent(x: I64) -> I64 {
	if x < 0 { return 0 }
	if x > 100 { return 100 }
	x
}`;

export const compareProgress = `${original.replace("Percent", "Before")}

${corrected}

pub fun Main() -> I64 {
	for x in [42, 120, -50] {
		let before = Before(x)
		let after = Percent(x)
		Println("x=\${x}   before=\${before}   after=\${after}")
	}
	0
}`;

export const verifyCommand = "lin spec verify --seed 42 --format json";

// Captured JSON from lin_spec_verify with seed 42, once per implementation.
// Only the final test result differs. The browser runs the two .lin functions separately.
const check = { contract: "Percent", file: "src/progress.lins", line: 5, level: "L2" };
const examples = { ...check, status: "tested", code: "", validCases: 2, totalGenerated: 2, seed: 42 };
const report = { schemaVersion: 1, experimental: true, specFile: check.file, lockedHashMatch: true };

export const failed = {
  ...report, status: "failed",
  results: [examples, {
    ...check, status: "failed", code: "SPEC007", validCases: 1, totalGenerated: 1, seed: 42,
    counterexample: {
      args: ["-50"], actual: "-50", violated: "ensures: ((__actual >= 0) && (__actual <= 100))"
    }
  }]
};

export const passed = {
  ...report, status: "passed",
  results: [examples, { ...examples, validCases: 500, totalGenerated: 500 }]
};
