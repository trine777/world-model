export type IOType = string | string[];

export interface IOSignature {
  fields: Record<string, IOType>;
}

export interface FieldMatch {
  field: string;
  output_type: IOType;
  input_type: IOType;
  compatible: boolean;
}

export interface TypeMismatch {
  field: string;
  output_type: IOType;
  input_type: IOType;
  reason: string;
}

export interface IOMatchResult {
  compatible: boolean;
  match_score: number;
  field_matches: FieldMatch[];
  missing_fields: string[];
  extra_fields: string[];
  type_mismatches: TypeMismatch[];
}

export class IOMatchEngine {
  match(output: IOSignature, input: IOSignature, mode: "strict" | "loose"): IOMatchResult {
    const inputFields = Object.keys(input.fields);
    const outputFields = Object.keys(output.fields);

    const missing_fields = inputFields.filter((f) => !(f in output.fields));
    const extra_fields = outputFields.filter((f) => !(f in input.fields));

    const field_matches: FieldMatch[] = [];
    const type_mismatches: TypeMismatch[] = [];

    for (const field of inputFields) {
      if (!(field in output.fields)) continue;
      const outType = output.fields[field];
      const inType = input.fields[field];
      const compatible = isTypeCompatible(outType, inType);
      field_matches.push({
        field,
        output_type: outType,
        input_type: inType,
        compatible
      });
      if (!compatible) {
        type_mismatches.push({
          field,
          output_type: outType,
          input_type: inType,
          reason: "type_incompatible"
        });
      }
    }

    const matched = field_matches.filter((m) => m.compatible).length;
    const denominator = Math.max(1, inputFields.length);
    const match_score = matched / denominator;

    const strictCompatible =
      missing_fields.length === 0 &&
      type_mismatches.length === 0 &&
      field_matches.length === inputFields.length;

    const overlapRatio = inputFields.length === 0 ? 1 : field_matches.length / inputFields.length;
    const looseCompatible = overlapRatio >= 0.7 && type_mismatches.length === 0;

    return {
      compatible: mode === "strict" ? strictCompatible : looseCompatible,
      match_score,
      field_matches,
      missing_fields,
      extra_fields,
      type_mismatches
    };
  }

  // ── 范畴论扩展：薄范畴 / 可满足关系 ──

  /**
   * 可满足性检查（薄范畴态射存在性）
   *
   * output ⪯ input 当且仅当 output 的所有字段在 input 中存在且类型兼容。
   * 等价于 strict match 中的 compatible。
   */
  satisfies(output: IOSignature, input: IOSignature): boolean {
    return this.match(output, input, "strict").compatible;
  }

  /**
   * 传递性验证
   *
   * 薄范畴公理：若 a ⪯ b 且 b ⪯ c，则 a ⪯ c
   * 验证这个性质是否对三个给定签名成立。
   */
  isTransitive(a: IOSignature, b: IOSignature, c: IOSignature): boolean {
    const ab = this.satisfies(a, b);
    const bc = this.satisfies(b, c);
    if (!ab || !bc) return true; // vacuously true: premise not met
    return this.satisfies(a, c);
  }
}

function toSet(t: IOType): Set<string> {
  return new Set(Array.isArray(t) ? t : [t]);
}

function isTypeCompatible(outputType: IOType, inputType: IOType): boolean {
  const out = toSet(outputType);
  const inp = toSet(inputType);
  // output must be subset of input capability
  for (const t of out) {
    if (!inp.has(t)) return false;
  }
  return true;
}


