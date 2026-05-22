#!/usr/bin/env python3
"""
review_semiotic_theory.py

让 deepseek-v4-pro 从三个维度审核 docs/semiotic_theory_upgrade.md：
  1. 理论严谨性（Saussure/Peirce/Hjelmslev/Lotman/Greimas/Eco/Barthes 引用是否准确？是否有强行套用？）
  2. 工程可行性（升级点能落地吗？schema 设计有问题吗？性能/迁移风险评估了吗？）
  3. 优先级合理性（P0-P3 的排序站得住脚吗？依赖关系正确吗？）

用法:
  DEEPSEEK_API_KEY=sk-... python3 scripts/review_semiotic_theory.py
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
DOC_PATH = ROOT / "docs" / "semiotic_theory_upgrade.md"
OUT_PATH = ROOT / "docs" / "semiotic_theory_upgrade.review.md"
RAW_PATH = ROOT / "docs" / "semiotic_theory_upgrade.review.json"

DEEPSEEK_BASE_URL = os.environ.get("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
DEEPSEEK_MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-v4-pro")


SYSTEM_PROMPT = """\
你是一位双背景的资深审核者：
- 学术：符号学博士级理解，熟读 Saussure《普通语言学教程》、Peirce《Collected Papers》、Hjelmslev《语言理论导论》、Lotman《符号圈》、Greimas《结构语义学》、Eco《符号学理论》《诠释的限度》、Barthes《神话学》《符号学原理》
- 工程：15 年分布式系统 / 知识图谱 / 类型系统设计经验，熟悉 TypeScript、范畴论在工程中的应用、领域驱动设计

你的审核风格：
- 直率，不当老好人
- 区分"理论引用是否准确" vs "理论是否真的解决了工程问题"
- 工程视角看到性能 / 迁移 / 边界 case 风险时直接点出
- 优先级排序看到依赖错配时质疑

你必须输出严格 JSON 格式，遵循下面给出的 schema。"""


def build_user_prompt(doc: str) -> str:
    return f"""\
以下是 World Model（世界模型内核，TypeScript 实现，5 层架构 Behavior→Object→Law→Reasoning→Intent）的「符号学升级理论 v0.1 草案」。

请你从三个维度做严肃审核，并输出 JSON 格式结论。

=== 待审文档 ===
{doc}
=== 文档结束 ===

请按以下 JSON schema 输出审核：

```json
{{
  "overall_verdict": "GO" | "CONDITIONAL_GO" | "BLOCK",
  "overall_score": <0-100>,
  "summary": "≤200 字一段话总评",

  "theoretical_rigor": {{
    "score": <0-100>,
    "strengths": ["..."],
    "issues": [
      {{
        "severity": "high|medium|low",
        "where": "文档具体章节/位置",
        "claim": "原文是怎么说的",
        "problem": "理论上有什么问题（具体到引用准确性、概念误用、强行套用等）",
        "suggested_fix": "怎么改"
      }}
    ]
  }},

  "engineering_feasibility": {{
    "score": <0-100>,
    "strengths": ["..."],
    "issues": [
      {{
        "severity": "high|medium|low",
        "where": "文档章节",
        "problem": "工程上的问题（schema 设计/性能/迁移/兼容性/可测试性等）",
        "suggested_fix": "..."
      }}
    ]
  }},

  "priority_ordering": {{
    "score": <0-100>,
    "verdict": "对 P0-P3 排序的整体判断",
    "issues": [
      {{
        "severity": "high|medium|low",
        "concern": "具体哪个升级点该升/降优先级，为什么",
        "suggested_reorder": "..."
      }}
    ],
    "dependency_check": [
      {{
        "upgrade_id": "UPGRADE-XX",
        "claimed_dependency": "...",
        "ok": true | false,
        "note": "..."
      }}
    ]
  }},

  "missing_dimensions": [
    "审核者认为文档遗漏的重要符号学视角或工程视角"
  ],

  "killer_question": "审核者最想质疑作者的一个问题（用来检验作者是否真的想清楚）",

  "go_no_go_conditions": [
    "如果 verdict=CONDITIONAL_GO，列出转 GO 必须满足的条件"
  ]
}}
```

注意：
- 不要敷衍夸赞。score 70 以上需要真有理由。
- 对每个理论支柱（Saussure/Peirce/Hjelmslev/Lotman/Greimas/Eco/Barthes），至少抽查一个升级点，看引用是否准确。
- 对工程可行性，特别关注：interpretant 表膨胀、schema 双层迁移、SignType 正交维度的实际收益、C-Language 一等公民对 LLM 输出空间的约束效果、Greimas 方阵的张力守恒律是否真有数学一致性。
- 优先级排序看依赖：UPGRADE-04 依赖 5.3，UPGRADE-05 依赖 5.2，UPGRADE-07 依赖 5.4——这些 dependency 真站得住吗？

严格输出 JSON，不允许在 JSON 外有任何文本（包括 markdown 围栏）。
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
        "max_tokens": 32000,           # thinking + 长 verdict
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
    lines = []
    lines.append("# 符号学升级理论 · DeepSeek-v4-pro 审核报告\n")
    lines.append(f"> **模型**：{DEEPSEEK_MODEL}  ")
    lines.append(f"> **时间**：{time.strftime('%Y-%m-%d %H:%M:%S')}  ")
    lines.append(f"> **被审文档**：`docs/semiotic_theory_upgrade.md`\n")
    lines.append("---\n")

    lines.append(f"## 总评\n")
    lines.append(f"- **判定**：`{verdict.get('overall_verdict', 'N/A')}`")
    lines.append(f"- **总分**：{verdict.get('overall_score', 'N/A')}/100\n")
    lines.append(f"{verdict.get('summary', '')}\n")
    lines.append("---\n")

    def render_block(title: str, key: str):
        block = verdict.get(key, {})
        lines.append(f"## {title}（{block.get('score', 'N/A')}/100）\n")
        if block.get("strengths"):
            lines.append("### 强项")
            for s in block["strengths"]:
                lines.append(f"- {s}")
            lines.append("")
        if block.get("issues"):
            lines.append("### 问题清单")
            for i, issue in enumerate(block["issues"], 1):
                sev = issue.get("severity", "?").upper()
                where = issue.get("where", "?")
                lines.append(f"\n**#{i} [{sev}] @ {where}**")
                if "claim" in issue:
                    lines.append(f"- 原文主张：{issue['claim']}")
                lines.append(f"- 问题：{issue.get('problem', '')}")
                lines.append(f"- 建议：{issue.get('suggested_fix', '')}")
            lines.append("")

    render_block("一、理论严谨性", "theoretical_rigor")
    lines.append("---\n")
    render_block("二、工程可行性", "engineering_feasibility")
    lines.append("---\n")

    po = verdict.get("priority_ordering", {})
    lines.append(f"## 三、优先级合理性（{po.get('score', 'N/A')}/100）\n")
    lines.append(f"**判定**：{po.get('verdict', '')}\n")
    if po.get("issues"):
        lines.append("### 排序问题")
        for i, issue in enumerate(po["issues"], 1):
            sev = issue.get("severity", "?").upper()
            lines.append(f"\n**#{i} [{sev}]**")
            lines.append(f"- 关切：{issue.get('concern', '')}")
            lines.append(f"- 建议：{issue.get('suggested_reorder', '')}")
        lines.append("")
    if po.get("dependency_check"):
        lines.append("### 依赖检查")
        lines.append("| 升级项 | 声称依赖 | 是否站得住 | 备注 |")
        lines.append("|---|---|---|---|")
        for d in po["dependency_check"]:
            ok = "✓" if d.get("ok") else "✗"
            lines.append(f"| {d.get('upgrade_id', '?')} | {d.get('claimed_dependency', '?')} | {ok} | {d.get('note', '')} |")
        lines.append("")
    lines.append("---\n")

    if verdict.get("missing_dimensions"):
        lines.append("## 四、文档遗漏维度\n")
        for m in verdict["missing_dimensions"]:
            lines.append(f"- {m}")
        lines.append("")

    if verdict.get("killer_question"):
        lines.append("## 五、致命一问\n")
        lines.append(f"> {verdict['killer_question']}\n")

    if verdict.get("go_no_go_conditions"):
        lines.append("## 六、转 GO 的必要条件\n")
        for c in verdict["go_no_go_conditions"]:
            lines.append(f"- {c}")
        lines.append("")

    return "\n".join(lines)


def main() -> int:
    if not DOC_PATH.exists():
        print(f"[FATAL] 文档不存在：{DOC_PATH}", file=sys.stderr)
        return 2

    doc = DOC_PATH.read_text(encoding="utf-8")
    print(f"=== deepseek 审核 · 符号学升级理论 ===")
    print(f"  doc:   {DOC_PATH} ({len(doc)} chars)")
    print(f"  model: {DEEPSEEK_MODEL}")
    print(f"  开始调用（reasoning_effort=high，预计 3-6 分钟）...")

    user_prompt = build_user_prompt(doc)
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
    # 同时保存格式化 JSON
    RAW_PATH.write_text(json.dumps(verdict, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\n=== verdict ===")
    print(f"  overall:    {verdict.get('overall_verdict')} ({verdict.get('overall_score')}/100)")
    print(f"  rigor:      {verdict.get('theoretical_rigor', {}).get('score')}/100")
    print(f"  feasibility:{verdict.get('engineering_feasibility', {}).get('score')}/100")
    print(f"  priority:   {verdict.get('priority_ordering', {}).get('score')}/100")
    print(f"\n  md:         {OUT_PATH}")
    print(f"  json:       {RAW_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
