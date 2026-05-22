#!/usr/bin/env python3
"""
review_skyeye_epistemology.py

让 deepseek-v4-pro 审核 docs/skyeye_epistemology.md（6 层认识论）。

审核维度：
  1. 6 层架构互补不重叠
  2. 4 个新支柱（观察论 / 征兆论 / 时间论 / 因果论）的理论根严谨性
  3. 理论家引用准确性（30+ 位理论家，每个都要扣细节）
  4. 与 v0.3 符号学 / v0.3 evolution 的整合
  5. 开放问题是否触及真正张力

用法:
  DEEPSEEK_API_KEY=sk-... python3 scripts/review_skyeye_epistemology.py
"""
from __future__ import annotations
import json
import os
import pathlib
import re
import sys
import time
import urllib.request
import urllib.error

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOC_PATH = ROOT / "docs" / "skyeye_epistemology.md"
EVOLUTION_DOC = ROOT / "docs" / "skyeye_evolution.md"
SEMIOTIC_DOC = ROOT / "docs" / "semiotic_theory_upgrade.md"
OUT_PATH = ROOT / "docs" / "skyeye_epistemology.review.md"
RAW_PATH = ROOT / "docs" / "skyeye_epistemology.review.json"

DEEPSEEK_BASE_URL = os.environ.get("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
DEEPSEEK_MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-v4-pro")


SYSTEM_PROMPT = """\
你是一位顶级的跨学科理论审核者，覆盖以下领域的原典阅读：

【符号学】Saussure《普通语言学教程》、Peirce《Collected Papers》、Hjelmslev《语言理论导论》、Lotman《符号圈》、Eco《符号学理论》《诠释的限度》、Barthes《神话学》《符号学原理》、Sebeok 生物符号学

【科学哲学/物理学】Heisenberg《物理学与哲学》（测不准原理）、Bohr 互补性原理、Karl Popper《科学发现的逻辑》（否证主义）、Lakatos 研究纲领

【认知科学/感知】Donald Hoffman《The Case Against Reality》（界面理论）、Itti & Koch 视觉注意力模型、Gibson 生态心理学

【系统论】Maturana-Varela《自创生与认知》（autopoiesis）、Niklas Luhmann《社会系统》（observation as distinction）、Bateson 双重描述

【时间哲学】Bergson《时间与自由意志》（durée）、Husserl《内时间意识现象学》（retention-protention）、Heidegger《存在与时间》（Zeitlichkeit）、Bakhtin《时空体》（chronotope）

【征兆论/历史方法】Carlo Ginzburg《Clues, Myths, and the Historical Method》（征候范式）、Hippocratic medicine、Sherlock Holmes 推理

【因果论/可能世界】Hume《人性论》（因果三规则）、Pearl《Causality》《The Book of Why》（因果阶梯 / do-calculus）、David Lewis《Counterfactuals》（可能世界语义）、Mackie INUS 条件、Wesley Salmon 机制因果

【判断/行动论】Simon《有限理性》、Kahneman《思考，快与慢》（System 1/2）、Gigerenzer《Gut Feelings》（启发式）、Kierkegaard《非此即彼》（决断时刻）、Tetlock 政治判断

【实用主义】Dewey《经验与自然》、Heidegger 上手性（zuhanden）

你的审核风格：
- 直率，不当老好人
- 不要满足于"概念名字提到了"——必须验证概念**实质引用是否准确**
- 看到强行套用、断章取义、概念误用立刻挑
- 看到 30 多位理论家被引用——一一核查，特别在那些引用最容易出错的（如 Bergson durée 是否真被理解、Ginzburg 征候范式是否被精确引用）
- 6 层互补性必须严格检查（不互补就是冗余，会扣大分）

★ 本次审核是"理论纯版"——工程细节不审。

输出严格 JSON。"""


def build_user_prompt(doc: str, semiotic: str, evolution: str) -> str:
    return f"""\
以下是 World Model → 天眼的**顶层认识论框架** v0.1 文档。它把 v0.3 符号学（语义本体理论）扩展为完整 6 层认识论。

请按 JSON schema 严肃审核。

=== 主文档：skyeye_epistemology.md v0.1 ===
{doc}
=== 主文档结束 ===

=== 关联子文档摘要：semiotic_theory_upgrade.md v0.3（Layer 1-2 详细规范，仅看头部） ===
{semiotic[:6000]}
=== 子文档摘要结束 ===

=== 关联工程蓝图摘要：skyeye_evolution.md v0.3（GO 92/100，仅看头部） ===
{evolution[:6000]}
=== 工程蓝图摘要结束 ===

请按以下 JSON 输出：

```json
{{
  "overall_verdict": "GO" | "CONDITIONAL_GO" | "BLOCK",
  "overall_score": <0-100>,
  "summary": "≤300 字总评",

  "six_layer_architecture": {{
    "score": <0-100>,
    "complementarity_check": [
      {{
        "layer_pair": "Layer X 与 Layer Y",
        "overlap_present": true|false,
        "is_problematic": true|false,
        "note": "..."
      }}
    ],
    "missing_layer_check": "是否有重要认知问题未被任一层覆盖",
    "issues": [
      {{
        "severity": "high|medium|low",
        "where": "Layer X 或某节",
        "problem": "...",
        "suggested_fix": "..."
      }}
    ]
  }},

  "theoretical_pillar_audit": {{
    "score": <0-100>,
    "pillar_audits": [
      {{
        "pillar": "观察论 (Observation Theory)",
        "score": <0-100>,
        "theorist_check": [
          {{
            "theorist": "Heisenberg / Bohr / Hoffman / Maturana-Varela / Luhmann",
            "citation_accuracy": "accurate|approximate|misused",
            "specific_concerns": "..."
          }}
        ],
        "core_concept_quality": "good|adequate|weak",
        "issues": ["..."]
      }},
      {{
        "pillar": "征兆论 (Semiotic Symptomatology)",
        "score": <0-100>,
        "theorist_check": [
          {{ "theorist": "Hippocrates / Ginzburg / Peirce abduction / Sebeok", "citation_accuracy": "...", "specific_concerns": "..." }}
        ],
        "core_concept_quality": "...",
        "issues": ["..."]
      }},
      {{
        "pillar": "时间论 (Temporal Semiosis)",
        "score": <0-100>,
        "theorist_check": [
          {{ "theorist": "Bergson durée / Husserl retention-protention / Heidegger Zeitlichkeit / Bakhtin chronotope", "citation_accuracy": "...", "specific_concerns": "..." }}
        ],
        "core_concept_quality": "...",
        "issues": ["..."]
      }},
      {{
        "pillar": "因果论 (Causal Semiotics)",
        "score": <0-100>,
        "theorist_check": [
          {{ "theorist": "Hume / Pearl / Lewis / Mackie INUS / Salmon", "citation_accuracy": "...", "specific_concerns": "..." }}
        ],
        "core_concept_quality": "...",
        "issues": ["..."]
      }}
    ]
  }},

  "layer_1_2_preservation": {{
    "score": <0-100>,
    "verdict": "符号学（v0.3）作为 Layer 1-2 是否被合适保留与重新定位",
    "issues": ["..."]
  }},

  "layer_6_practical_judgment": {{
    "score": <0-100>,
    "verdict": "Simon / Kahneman / Gigerenzer / Kierkegaard 引用精确性 + 与认识论闭环的衔接",
    "issues": ["..."]
  }},

  "integration_with_evolution": {{
    "score": <0-100>,
    "verdict": "认识论与工程蓝图（evolution v0.3）的对应关系是否清楚",
    "concerns": ["..."]
  }},

  "open_questions_quality": {{
    "score": <0-100>,
    "verdict": "§12.1 四个开放问题是否真触及理论张力？还是表面问题？",
    "missing_open_questions": ["..."]
  }},

  "missing_dimensions": [
    "审核者认为本框架遗漏的重要认识论维度"
  ],

  "killer_questions": [
    "审核者最想质疑作者的 1-3 个问题"
  ],

  "go_no_go_conditions": [
    "如果 verdict=CONDITIONAL_GO，转 GO 必须满足的条件"
  ],

  "ambitious_critique": "如果作者要把这份文档发表为学术论文（认识论或符号学期刊），最大的批评会是什么？给一段 200 字的'匿名审稿意见'"
}}
```

审核要求：
- 不敷衍。理论引用错一处就要点出（不要因尊重作者努力而妥协）。
- 重点扣 4 个新支柱的理论家引用：
  · Heisenberg 测不准原理是否被准确表达？还是流行版？
  · Ginzburg 征候范式是否真被理解？引用《Clues, Myths, and the Historical Method》是否到位？
  · Bergson durée 是否真理解（不只是"时间是连续的"这种表面陈述）？
  · Pearl 因果阶梯三层引用是否准确？
- 6 层互补性是核心评估——任两层的关系都要核查。
- 不要因工程未给细节扣分，本文档是理论纯版。

严格 JSON，不允许 JSON 外文本。
"""


def call_deepseek(system: str, user: str) -> str:
    api_key = os.environ.get("DEEPSEEK_API_KEY")
    if not api_key:
        print("[FATAL] DEEPSEEK_API_KEY 未设置", file=sys.stderr)
        sys.exit(2)

    payload = {
        "model": DEEPSEEK_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.3,
        "max_tokens": 32000,
        "stream": False,
        "thinking": {"type": "enabled"},
        "reasoning_effort": "high",
        "response_format": {"type": "json_object"},
    }

    url = f"{DEEPSEEK_BASE_URL.rstrip('/')}/chat/completions"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=900) as resp:
            body = resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="replace")
        print(f"[FATAL] HTTP {e.code} {e.reason}: {detail[:1000]}", file=sys.stderr)
        sys.exit(1)

    data = json.loads(body)
    return data["choices"][0]["message"]["content"]


def strip_trailing_commas(text: str) -> str:
    return re.sub(r",(\s*[}\]])", r"\1", text)


def parse_json_loose(text: str) -> dict:
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass
    cleaned = strip_trailing_commas(text)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass
    m = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if m:
        return json.loads(strip_trailing_commas(m.group(0)))
    raise ValueError(f"cannot parse JSON: {text[:300]}")


def render_markdown(verdict: dict) -> str:
    L: list[str] = []
    L.append("# 天眼认识论 · DeepSeek-v4-pro 审核报告\n")
    L.append(f"> **模型**：{DEEPSEEK_MODEL}  ")
    L.append(f"> **时间**：{time.strftime('%Y-%m-%d %H:%M:%S')}  ")
    L.append(f"> **被审文档**：`docs/skyeye_epistemology.md`\n")
    L.append("---\n")
    L.append("## 总评\n")
    L.append(f"- **判定**：`{verdict.get('overall_verdict', 'N/A')}`")
    L.append(f"- **总分**：{verdict.get('overall_score', 'N/A')}/100\n")
    L.append(f"{verdict.get('summary', '')}\n---\n")

    # 1. 六层架构
    sla = verdict.get("six_layer_architecture", {}) or {}
    L.append(f"## 一、六层架构互补性（{sla.get('score', 'N/A')}/100）\n")
    if sla.get("complementarity_check"):
        L.append("### 任意两层互补性检查\n")
        L.append("| 层对 | 是否重叠 | 是否有问题 | 备注 |")
        L.append("|---|---|---|---|")
        for c in sla["complementarity_check"]:
            ov = "是" if c.get("overlap_present") else "否"
            pb = "是" if c.get("is_problematic") else "否"
            L.append(f"| {c.get('layer_pair', '?')} | {ov} | {pb} | {c.get('note', '')} |")
        L.append("")
    if sla.get("missing_layer_check"):
        L.append(f"**缺层检查**：{sla['missing_layer_check']}\n")
    if sla.get("issues"):
        L.append("### 问题")
        for i, issue in enumerate(sla["issues"], 1):
            sev = (issue.get("severity") or "?").upper()
            L.append(f"\n**#{i} [{sev}] @ {issue.get('where', '?')}**")
            L.append(f"- 问题：{issue.get('problem', '')}")
            L.append(f"- 建议：{issue.get('suggested_fix', '')}")
        L.append("")
    L.append("---\n")

    # 2. 四个新支柱审计
    pa = verdict.get("theoretical_pillar_audit", {}) or {}
    L.append(f"## 二、四个新理论支柱审计（{pa.get('score', 'N/A')}/100）\n")
    for p in pa.get("pillar_audits", []):
        L.append(f"### {p.get('pillar', '?')}（{p.get('score', 'N/A')}/100）\n")
        L.append(f"- 核心概念质量：**{p.get('core_concept_quality', '?')}**")
        if p.get("theorist_check"):
            L.append("\n#### 理论家引用核查")
            L.append("| 理论家 | 引用准确性 | 具体关切 |")
            L.append("|---|---|---|")
            for t in p["theorist_check"]:
                L.append(f"| {t.get('theorist', '?')} | {t.get('citation_accuracy', '?')} | {t.get('specific_concerns', '')} |")
        if p.get("issues"):
            L.append("\n#### 问题")
            for issue in p["issues"]:
                L.append(f"- {issue}")
        L.append("")
    L.append("---\n")

    # 3-7
    def render_section(title: str, key: str):
        b = verdict.get(key, {}) or {}
        L.append(f"## {title}（{b.get('score', 'N/A')}/100）\n")
        if b.get("verdict"):
            L.append(f"**判定**：{b['verdict']}\n")
        if b.get("issues"):
            for issue in b["issues"]:
                L.append(f"- {issue}")
            L.append("")
        if b.get("concerns"):
            for c in b["concerns"]:
                L.append(f"- {c}")
            L.append("")
        if b.get("missing_open_questions"):
            L.append("**遗漏的开放问题**：")
            for q in b["missing_open_questions"]:
                L.append(f"- {q}")
            L.append("")
        L.append("---\n")

    render_section("三、Layer 1-2（符号学）保留与重定位", "layer_1_2_preservation")
    render_section("四、Layer 6（行动判断）", "layer_6_practical_judgment")
    render_section("五、与工程蓝图（evolution）的整合", "integration_with_evolution")
    render_section("六、开放问题质量", "open_questions_quality")

    if verdict.get("missing_dimensions"):
        L.append("## 七、文档遗漏维度\n")
        for m in verdict["missing_dimensions"]:
            L.append(f"- {m}")
        L.append("")

    if verdict.get("killer_questions"):
        L.append("## 八、致命提问\n")
        for q in verdict["killer_questions"]:
            L.append(f"- > {q}")
        L.append("")

    if verdict.get("go_no_go_conditions"):
        L.append("## 九、转 GO 的必要条件\n")
        for c in verdict["go_no_go_conditions"]:
            L.append(f"- {c}")
        L.append("")

    if verdict.get("ambitious_critique"):
        L.append("## 十、雄心审稿意见（如发表为学术论文）\n")
        L.append(f"> {verdict['ambitious_critique']}\n")

    return "\n".join(L)


def main() -> int:
    if not DOC_PATH.exists():
        print(f"[FATAL] 主文档不存在：{DOC_PATH}", file=sys.stderr)
        return 2
    semiotic = SEMIOTIC_DOC.read_text(encoding="utf-8") if SEMIOTIC_DOC.exists() else ""
    evolution = EVOLUTION_DOC.read_text(encoding="utf-8") if EVOLUTION_DOC.exists() else ""

    doc = DOC_PATH.read_text(encoding="utf-8")
    print(f"=== deepseek 审核 · 天眼认识论 ===")
    print(f"  主文档:    {DOC_PATH} ({len(doc)} chars)")
    print(f"  子文档1:   {SEMIOTIC_DOC.name} ({len(semiotic)} chars，截前 6000)")
    print(f"  子文档2:   {EVOLUTION_DOC.name} ({len(evolution)} chars，截前 6000)")
    print(f"  model:     {DEEPSEEK_MODEL} reasoning_effort=high")
    print(f"  开始调用（预计 4-7 分钟）...")

    user_prompt = build_user_prompt(doc, semiotic, evolution)
    t0 = time.time()
    raw = call_deepseek(SYSTEM_PROMPT, user_prompt)
    dt = time.time() - t0
    print(f"  完成 ({dt:.1f}s)")

    RAW_PATH.write_text(raw, encoding="utf-8")
    try:
        verdict = parse_json_loose(raw)
    except Exception as e:
        print(f"[ERROR] JSON 解析失败：{e}")
        print(f"  raw 已保存到 {RAW_PATH}")
        return 1

    md = render_markdown(verdict)
    OUT_PATH.write_text(md, encoding="utf-8")
    RAW_PATH.write_text(json.dumps(verdict, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\n=== verdict ===")
    print(f"  overall:           {verdict.get('overall_verdict')} ({verdict.get('overall_score')}/100)")
    print(f"  six_layer:         {verdict.get('six_layer_architecture', {}).get('score')}/100")
    print(f"  pillars (4 new):   {verdict.get('theoretical_pillar_audit', {}).get('score')}/100")
    for p in verdict.get('theoretical_pillar_audit', {}).get('pillar_audits', []):
        print(f"    · {p.get('pillar', '?')}: {p.get('score')}/100")
    print(f"  layer_1_2:         {verdict.get('layer_1_2_preservation', {}).get('score')}/100")
    print(f"  layer_6:           {verdict.get('layer_6_practical_judgment', {}).get('score')}/100")
    print(f"  evolution_integ:   {verdict.get('integration_with_evolution', {}).get('score')}/100")
    print(f"  open_questions:    {verdict.get('open_questions_quality', {}).get('score')}/100")
    print(f"\n  md:   {OUT_PATH}")
    print(f"  json: {RAW_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
