#!/usr/bin/env python3
"""
review_skyeye_evolution.py

让 deepseek-v4-pro 审核 docs/skyeye_evolution.md（4 支柱 + 7 层 + 5 新对象 + SE-01..07）。

审核维度（与符号学审核不同）：
  1. 框架完备性（4 支柱划分是否合理 / 是否遗漏 / 重叠是否清晰）
  2. 工程可行性（5 新对象是否到位 / 7 层架构衔接 / 跨层一致性）
  3. 优先级与路径（SE-01..07 的依赖与时间是否站得住）
  4. 与现有 5 层的兼容性（不破承诺 / wrap 而非替换 / 数据迁移）
  5. 与符号学 v0.3 的关系（4 支柱中支柱 1 的边界是否清楚）

用法:
  DEEPSEEK_API_KEY=sk-... python3 scripts/review_skyeye_evolution.py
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
DOC_PATH = ROOT / "docs" / "skyeye_evolution.md"
SEMIOTIC_DOC = ROOT / "docs" / "semiotic_theory_upgrade.md"
OUT_PATH = ROOT / "docs" / "skyeye_evolution.review.md"
RAW_PATH = ROOT / "docs" / "skyeye_evolution.review.json"

DEEPSEEK_BASE_URL = os.environ.get("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
DEEPSEEK_MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-v4-pro")


SYSTEM_PROMPT = """\
你是一位四背景的资深理论审核者：

1. **符号学/语言哲学** · Saussure / Peirce / Hjelmslev / Lotman / Greimas / Eco / Barthes 全部读过原典。

2. **可观测性/SRE 工程** · 15+ 年生产级分布式系统经验，深读 Google SRE Books、《Observability Engineering》（Charity Majors / Liz Fong-Jones）、OpenTelemetry 规范。

3. **因果推理/时序系统** · 熟读 Pearl《Causality》《The Book of Why》、Lewis《Counterfactuals》、Fowler《Event Sourcing》，对 do-calculus、反事实、CEP、temporal logic 有判断力。

4. **认知科学/注意力理论** · Itti & Koch 视觉注意力、Simon 有限理性、Bordalo-Gennaioli-Shleifer salience theory、OODA loop（Boyd）、Schön 反思实践。

★ 本次审核重点（v0.3 是"理论闭环版"）：
- ★★★ "造葫芦画瓢"方法论的理论根是否真站得住：
  · 同型学（homology）的引用是否准确
  · 范畴学保结构态射的类比是否成立
  · 杜威实用主义 / Heidegger 上手性的引用是否准确
  · 仿品的"独立合法性"论证（瓢永远不是葫芦）是否有说服力
  · 与"借鸡下蛋"的对比表（v0.3 §6.2）是否真把握住了两者本质区别
- ★★★ 致命三问的回应（§7）是否严谨：
  · §7.1 不一致暴露 vs 掩盖：理论根（Surowiecki + Tetlock）是否准确？保序保证是否站得住？
  · §7.2 Popper 否证主义工程化：可证伪性是否真被有效引入？
  · §7.3 反确认偏误三机制：Popper + Lakatos + Tetlock + Kahneman 的引用是否过度？反事实抽样的工程可行性?
- 4 支柱认知论分工 / 6 步循环合流 / 5 一等对象本体论 / 7 层架构必要性（v0.2 已审核过）— 仅看 v0.3 是否破坏既有设计
- 不要用工程视角扣分（v0.3 仍是理论文档）；只在理论上有错时扣分

你的审核风格：
- 直率，不当老好人
- 看到理论引用不严谨、概念误用、强行套用立刻挑
- 看到借鸡下蛋的 proxy 在保序条件上有漏洞要点出
- 不必苛求工程细节完整度

输出严格 JSON。"""


def build_user_prompt(doc: str, semiotic_doc: str) -> str:
    return f"""\
以下是 World Model 升级为 SkyEye（天眼）的 v0.1 框架文档。它把 World Kernel（5 层）扩展为 SkyEye（7 层 + 4 理论支柱）。

请你做严肃审核，按 JSON schema 输出结论。

=== 主文档：skyeye_evolution.md ===
{doc}
=== 主文档结束 ===

=== 子文档摘要：semiotic_theory_upgrade.md v0.3（支柱 1 的详细规范，仅看头部） ===
{semiotic_doc[:8000]}
=== 子文档摘要结束 ===

请按以下 JSON schema 输出：

```json
{{
  "overall_verdict": "GO" | "CONDITIONAL_GO" | "BLOCK",
  "overall_score": <0-100>,
  "summary": "≤250 字总评",

  "framework_coherence": {{
    "score": <0-100>,
    "strengths": ["..."],
    "issues": [
      {{
        "severity": "high|medium|low",
        "where": "文档章节",
        "problem": "4 支柱 / 6 步循环 / 7 层架构有什么不严谨/重叠/遗漏",
        "suggested_fix": "..."
      }}
    ],
    "pillar_overlap_check": [
      {{
        "pillars": "支柱X 与 支柱Y",
        "overlap_present": true|false,
        "is_problematic": true|false,
        "note": "..."
      }}
    ]
  }},

  "engineering_feasibility": {{
    "score": <0-100>,
    "strengths": ["..."],
    "issues": [
      {{
        "severity": "high|medium|low",
        "where": "SE-XX 或概念名",
        "problem": "工程实施有什么不可行/性能问题/状态管理隐患",
        "suggested_fix": "..."
      }}
    ],
    "first_class_objects_check": [
      {{
        "object": "ObservationEvent / TraceSpan / Signal / Incident / Hypothesis",
        "design_quality": "good|adequate|weak",
        "concerns": ["..."]
      }}
    ]
  }},

  "priority_and_dependencies": {{
    "score": <0-100>,
    "verdict": "对 SE-01..07 顺序与依赖的整体判断",
    "issues": [
      {{
        "severity": "high|medium|low",
        "concern": "...",
        "suggested_reorder": "..."
      }}
    ],
    "9_month_timeline_realistic": true|false,
    "timeline_note": "..."
  }},

  "compatibility_with_existing": {{
    "score": <0-100>,
    "concerns": [
      {{
        "severity": "high|medium|low",
        "where": "5 层 → 7 层 / wrap vs 替换 / 现有 ExecutionEvent / MCP 工具",
        "problem": "...",
        "suggested_fix": "..."
      }}
    ]
  }},

  "semiotic_integration": {{
    "score": <0-100>,
    "verdict": "符号学 v0.3 作为支柱 1 的定位是否清楚",
    "issues": ["..."]
  }},

  "missing_dimensions": [
    "审核者认为本框架遗漏的重要维度"
  ],

  "killer_questions": [
    "审核者最想质疑的 1-3 个问题"
  ],

  "go_no_go_conditions": [
    "如果 verdict=CONDITIONAL_GO，转 GO 必须满足的条件"
  ],

  "minimum_viable_critique": {{
    "is_4week_experiment_realistic": true|false,
    "concerns": ["..."],
    "alternative_minimum": "如不可行，最小验证应该改成什么"
  }}
}}
```

审核要求（v0.3 是理论闭环版，重点验证两个新章节）：
- 不敷衍，不当老好人。score 70 以上需要真有理由。
- ★★★ 重点核查：
  (a) §6 造葫芦画瓢方法论的理论根是否真站得住（同型学 / 范畴学 / 杜威 / Heidegger 引用是否准确；与借鸡下蛋的对比是否真把握住区别）
  (b) §6.2 仿品独立合法性的论证（"trace 拓扑永远不是真因果图，但有自己的合法性"）
  (c) §7.1 多瓢融合：不一致暴露 vs 掩盖的设计哲学；保序保证（≥60% / ≥70%）的可信度
  (d) §7.2 Popper 否证主义工程化：形态同构假设的可证伪条件是否真有抓手
  (e) §7.3 反确认偏误三机制：理论引用是否过度堆砌？反事实抽样是否真可行？
- 同时确认 v0.2 既有设计未被破坏（4 支柱 / 6 步 / 5 对象 / 7 层）
- 不要因工程细节扣 engineering_feasibility 分；该项主要看"理论上工程上可行"
- 不重复审符号学 v0.3 内容

严格输出 JSON，不允许 JSON 外文本。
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
    L.append("# SkyEye 进化理论 · DeepSeek-v4-pro 审核报告\n")
    L.append(f"> **模型**：{DEEPSEEK_MODEL}  ")
    L.append(f"> **时间**：{time.strftime('%Y-%m-%d %H:%M:%S')}  ")
    L.append(f"> **被审文档**：`docs/skyeye_evolution.md`\n")
    L.append("---\n")
    L.append("## 总评\n")
    L.append(f"- **判定**：`{verdict.get('overall_verdict', 'N/A')}`")
    L.append(f"- **总分**：{verdict.get('overall_score', 'N/A')}/100\n")
    L.append(f"{verdict.get('summary', '')}\n---\n")

    def render_block(title: str, key: str):
        b = verdict.get(key, {}) or {}
        L.append(f"## {title}（{b.get('score', 'N/A')}/100）\n")
        if b.get("strengths"):
            L.append("### 强项")
            for s in b["strengths"]:
                L.append(f"- {s}")
            L.append("")
        if b.get("issues"):
            L.append("### 问题")
            for i, issue in enumerate(b["issues"], 1):
                sev = (issue.get("severity") or "?").upper()
                where = issue.get("where", "?")
                L.append(f"\n**#{i} [{sev}] @ {where}**")
                L.append(f"- 问题：{issue.get('problem', '')}")
                L.append(f"- 建议：{issue.get('suggested_fix', '')}")
            L.append("")

    render_block("一、框架完备性", "framework_coherence")
    fc = verdict.get("framework_coherence", {})
    if fc.get("pillar_overlap_check"):
        L.append("### 支柱重叠检查")
        L.append("| 支柱 | 是否有重叠 | 是否有问题 | 备注 |")
        L.append("|---|---|---|---|")
        for p in fc["pillar_overlap_check"]:
            ov = "是" if p.get("overlap_present") else "否"
            pb = "是" if p.get("is_problematic") else "否"
            L.append(f"| {p.get('pillars','?')} | {ov} | {pb} | {p.get('note','')} |")
        L.append("")
    L.append("---\n")

    render_block("二、工程可行性", "engineering_feasibility")
    ef = verdict.get("engineering_feasibility", {})
    if ef.get("first_class_objects_check"):
        L.append("### 5 个新一等对象审查")
        L.append("| 对象 | 设计质量 | 关切 |")
        L.append("|---|---|---|")
        for o in ef["first_class_objects_check"]:
            concerns = "; ".join(o.get("concerns", []))
            L.append(f"| {o.get('object','?')} | {o.get('design_quality','?')} | {concerns} |")
        L.append("")
    L.append("---\n")

    pa = verdict.get("priority_and_dependencies", {}) or {}
    L.append(f"## 三、优先级与依赖（{pa.get('score', 'N/A')}/100）\n")
    L.append(f"**判定**：{pa.get('verdict','')}\n")
    L.append(f"**9 个月时间线现实吗**：{pa.get('9_month_timeline_realistic', 'N/A')} — {pa.get('timeline_note', '')}\n")
    if pa.get("issues"):
        L.append("### 排序问题")
        for i, issue in enumerate(pa["issues"], 1):
            sev = (issue.get("severity") or "?").upper()
            L.append(f"\n**#{i} [{sev}]**")
            L.append(f"- 关切：{issue.get('concern', '')}")
            L.append(f"- 建议：{issue.get('suggested_reorder', '')}")
        L.append("")
    L.append("---\n")

    cw = verdict.get("compatibility_with_existing", {}) or {}
    L.append(f"## 四、与现有 5 层的兼容性（{cw.get('score', 'N/A')}/100）\n")
    if cw.get("concerns"):
        for i, issue in enumerate(cw["concerns"], 1):
            sev = (issue.get("severity") or "?").upper()
            where = issue.get("where", "?")
            L.append(f"\n**#{i} [{sev}] @ {where}**")
            L.append(f"- 问题：{issue.get('problem', '')}")
            L.append(f"- 建议：{issue.get('suggested_fix', '')}")
        L.append("")
    L.append("---\n")

    si = verdict.get("semiotic_integration", {}) or {}
    L.append(f"## 五、与符号学 v0.3 的整合（{si.get('score', 'N/A')}/100）\n")
    L.append(f"**判定**：{si.get('verdict','')}\n")
    if si.get("issues"):
        for issue in si["issues"]:
            L.append(f"- {issue}")
        L.append("")
    L.append("---\n")

    if verdict.get("missing_dimensions"):
        L.append("## 六、文档遗漏维度\n")
        for m in verdict["missing_dimensions"]:
            L.append(f"- {m}")
        L.append("")

    if verdict.get("killer_questions"):
        L.append("## 七、致命提问\n")
        for q in verdict["killer_questions"]:
            L.append(f"- > {q}")
        L.append("")

    mvc = verdict.get("minimum_viable_critique", {}) or {}
    L.append("## 八、最小验证实验评估\n")
    L.append(f"- **4 周内出 6 步闭环现实吗**：{mvc.get('is_4week_experiment_realistic', 'N/A')}")
    if mvc.get("concerns"):
        L.append("- 关切：")
        for c in mvc["concerns"]:
            L.append(f"  - {c}")
    if mvc.get("alternative_minimum"):
        L.append(f"- **替代最小方案**：{mvc['alternative_minimum']}")
    L.append("")

    if verdict.get("go_no_go_conditions"):
        L.append("## 九、转 GO 的必要条件\n")
        for c in verdict["go_no_go_conditions"]:
            L.append(f"- {c}")
        L.append("")

    return "\n".join(L)


def main() -> int:
    if not DOC_PATH.exists():
        print(f"[FATAL] 主文档不存在：{DOC_PATH}", file=sys.stderr)
        return 2
    if not SEMIOTIC_DOC.exists():
        print(f"[WARN] 子文档不存在：{SEMIOTIC_DOC}（继续，但子文档摘要为空）")
        semiotic = ""
    else:
        semiotic = SEMIOTIC_DOC.read_text(encoding="utf-8")

    doc = DOC_PATH.read_text(encoding="utf-8")
    print(f"=== deepseek 审核 · SkyEye 进化理论 ===")
    print(f"  主文档:  {DOC_PATH} ({len(doc)} chars)")
    print(f"  子文档:  {SEMIOTIC_DOC.name} ({len(semiotic)} chars，截前 8000)")
    print(f"  model:   {DEEPSEEK_MODEL} reasoning_effort=high")
    print(f"  开始调用（预计 4-7 分钟）...")

    user_prompt = build_user_prompt(doc, semiotic)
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
    print(f"  overall:        {verdict.get('overall_verdict')} ({verdict.get('overall_score')}/100)")
    print(f"  framework:      {verdict.get('framework_coherence', {}).get('score')}/100")
    print(f"  engineering:    {verdict.get('engineering_feasibility', {}).get('score')}/100")
    print(f"  priority:       {verdict.get('priority_and_dependencies', {}).get('score')}/100")
    print(f"  compatibility:  {verdict.get('compatibility_with_existing', {}).get('score')}/100")
    print(f"  semiotic_int:   {verdict.get('semiotic_integration', {}).get('score')}/100")
    print(f"\n  md:   {OUT_PATH}")
    print(f"  json: {RAW_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
