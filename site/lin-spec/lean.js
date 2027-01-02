// Based on Counter.lean from lin spec export --backend lean4.
// The two checked files are separate, handwritten steps after export.
const before = `def Inc (x : UInt8) : UInt8 :=
  (x + (1 : UInt8))`;
const after = `def Inc (x : UInt8) : UInt8 :=
  if (x == (255 : UInt8)) then
    x
  else
    (x + (1 : UInt8))`;

const statement = `    let y := Inc x
    (y ≥ x) ∧ ((x = (255 : UInt8)) ∨ (y = (x + (1 : UInt8))))`;

function moduleSource(body, imports = "") {
  return `${imports}set_option autoImplicit false

namespace Counter

${body}

end Counter`;
}

export function skeleton(fixed) {
  return moduleSource(`${fixed ? after : before}

theorem Inc_spec (x : UInt8) :
${statement} := by
  sorry`);
}

export const refutation = moduleSource(`${before}

def claim (x : UInt8) : Prop :=
${statement}
theorem inc_fails : ¬ claim 255 := by
  intro h
  exact (by decide : ¬ ((0 : UInt8) ≥ 255)) h.1

#print axioms inc_fails`);

export const proof = moduleSource(`${after}

theorem Inc_spec (x : UInt8) :
${statement} := by
  by_cases h : x = 255
  · subst x
    exact ⟨by decide, Or.inl rfl⟩
  have nz : x.toBitVec ≠ 255#8 := fun e => h (UInt8.eq_of_toBitVec_eq e)
  have grow : x.toBitVec ≤ x.toBitVec + 1#8 := by bv_decide
  have eq : Inc x = x + 1 := by simp [Inc, h]
  rw [eq]
  exact ⟨grow, Or.inr rfl⟩

#print axioms Inc_spec`, "import Std.Tactic.BVDecide\n\n");
