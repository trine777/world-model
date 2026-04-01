# SEO Engine 生态深度推理分析报告

> 生成时间：2026-03-16
> 分析工具：WindBorne OS World Model Reasoning Engine
> 数据来源：`/风隐元枢/灵钉冶坊/成品库/seo_engine/`

---

## 目录

1. [SEO 域总览](#1-seo-域总览)
2. [三层架构拓扑](#2-三层架构拓扑)
3. [行技：seo_production_line 深度解析](#3-行技seo_production_line-深度解析)
4. [8 颗器官钉详解](#4-8-颗器官钉详解)
5. [IO 串联拓扑与数据流](#5-io-串联拓扑与数据流)
6. [延伸行械钉分析](#6-延伸行械钉分析)
7. [SEO 域内缺口分析](#7-seo-域内缺口分析)
8. [跨域串联机会](#8-跨域串联机会)
9. [演化路线图建议](#9-演化路线图建议)
10. [附录：全量钉清单与 IO 签名](#10-附录全量钉清单与-io-签名)

---

## 1. SEO 域总览

### 1.1 数量统计

| 指标 | 数值 |
|------|------|
| 器官钉（organ_nail） | 8 |
| 行技（technique） | 1 |
| 行械钉（action_nail） | 51 |
| 合计 | 60 |
| 全部版本 | S0.1-E0-A0-L1 |

### 1.2 钉类分布

| 类型 | 数量 | 说明 |
|------|------|------|
| 行技 | 1 | `seo_production_line`，编排 2 颗器官钉 + 6 延伸 |
| 器官钉（主干核心） | 2 | `seo_keyword_researcher`（6 行械）、`seo_article_writer`（7 行械） |
| 器官钉（前序研究） | 3 | `seo_site_auditor`、`seo_audience_researcher`、`seo_trend_scout`（各 5 行械） |
| 器官钉（策略层） | 1 | `seo_content_strategist`（5 行械） |
| 器官钉（批量轨道） | 1 | `seo_programmatic_generator`（5 行械，含质检循环） |
| 器官钉（深度分析） | 1 | `seo_competitor_analyzer`（5 行械，`ext_competitor_analysis` 的完整版） |
| 延伸行械钉 | 6 | `ext_competitor_analysis` 等，动态挂载到生产线 |
| 主干行械钉 | 2 | `detect_intent`、`assemble_delivery` |

### 1.3 认知原子论层级

```
┌─────────────────────────────────────────────────────────────────┐
│  Layer 2: 行技 (Technique)                                       │
│  seo_production_line                                             │
│    编排 2 颗器官钉 + 多条 call_chain + 复合职责                      │
│    依据: A6 三层分离律                                              │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │  Layer 1: 器官钉 (Organ Nail)                                │ │
│  │  seo_keyword_researcher, seo_article_writer, ...             │ │
│  │    编排 N 颗行械钉，单条 call_chain，单一职责                     │ │
│  │                                                               │ │
│  │  ┌─────────────────────────────────────────────────────────┐ │ │
│  │  │  Layer 0: 行械钉 (Action Nail)                           │ │ │
│  │  │  extract_seed_keywords, expand_keyword_universe, ...     │ │ │
│  │  │    单一认知原子操作 (构/生/判/变/保)                         │ │ │
│  │  └─────────────────────────────────────────────────────────┘ │ │
│  └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. 三层架构拓扑

SEO Engine 的 8 个器官钉 + 1 个行技形成了清晰的三层流水线架构：

```
═══════════════════════════════════════════════════════════════════════
  PRE-RESEARCH LAYER (前序研究层) ── 信息采集与洞察
═══════════════════════════════════════════════════════════════════════

  seo_site_auditor          seo_audience_researcher      seo_trend_scout
  站点内容审计               受众画像研究                   趋势侦察
  (5 行械钉)                (5 行械钉)                    (5 行械钉)
       │                         │                           │
       │ existing_coverage        │ writer_audience_context    │ trending_seeds
       │ strategist_input         │ brief                     │ strategist_input
       v                         v                           v
═══════════════════════════════════════════════════════════════════════
  STRATEGY LAYER (策略层) ── 宏观规划
═══════════════════════════════════════════════════════════════════════

                    seo_content_strategist
                    内容策略规划
                    (5 行械钉)
                         │
                         │ keyword_researcher_input
                         │ clusters + calendar
                         v
═══════════════════════════════════════════════════════════════════════
  PRODUCTION LAYER (生产层) ── 端到端内容生产
═══════════════════════════════════════════════════════════════════════

  ┌─────────── seo_production_line (行技) ───────────────────────┐
  │                                                               │
  │  [主干链 - 每次必跑]                                           │
  │                                                               │
  │  detect_intent ──► seo_keyword_researcher ──► seo_article_writer ──► assemble_delivery
  │       │               (器官钉, 6步)            (器官钉, 7步)          │
  │       │                    │                       │                │
  │       │                    v                       v                │
  │       │         ┌──── 延伸挂载点 ────────────────────────┐         │
  │       │         │                                        │         │
  │       │    @post_research              @post_write        │    @pre_deliver
  │       │         │                    ┌────┬────┬────┐     │         │
  │  mount_plan ──► │                    │    │    │    │     │         │
  │                 v                    v    v    v    v     │         v
  │       ext_competitor_    ext_content_ ext_ ext_ ext_     │   ext_technical_
  │       analysis           optimizer   geo  link schema    │   audit
  │       (竞品分析)         (E-E-A-T)  (GEO)(内链)(Schema)  │   (技术审计)
  │                          p1    p2    p3    p4            │
  └──────────────────────────────────────────────────────────┘

  ┌─────────── 批量轨道 (平行于主干) ─────────────────────────────┐
  │                                                               │
  │  seo_programmatic_generator                                   │
  │  批量程式化页面生成 (5 行械钉, 含质检循环)                        │
  │  替代 article_writer 做大规模页面生成                            │
  └───────────────────────────────────────────────────────────────┘
```

### 2.1 层间数据流方向

| 流向 | 上游 | 下游 | 传递字段 | 说明 |
|------|------|------|---------|------|
| 前序 -> 策略 | seo_site_auditor | seo_content_strategist | `strategist_input`, `existing_coverage` | 已有内容审计结果输入策略 |
| 前序 -> 策略 | seo_trend_scout | seo_content_strategist | `strategist_input`, `trending_seeds` | 趋势数据输入策略 |
| 前序 -> 生产 | seo_audience_researcher | seo_article_writer | `writer_audience_context`, `brief` | 受众画像直传写作 |
| 策略 -> 生产 | seo_content_strategist | seo_keyword_researcher | `keyword_researcher_input` | 策略转化为研究任务 |
| 生产内部 | seo_keyword_researcher | seo_article_writer | `writer_ready_input`（内含 `topic`, `audience_hint`） | 研究结果转化为写作输入 |
| 深度 -> 生产 | seo_competitor_analyzer | seo_article_writer | `writer_context` | 竞品洞察增强写作 |

---

## 3. 行技：seo_production_line 深度解析

### 3.1 行技 vs 器官钉的本质区别

| 维度 | 器官钉 (organ_nail) | 行技 (technique) |
|------|---------------------|-----------------|
| 编排对象 | N 颗行械钉 | 多颗器官钉 + 行械钉 |
| 调用链 | 单条 call_chain | 多条 call_chain 可交叉 |
| 职责 | 单一职责 | 复合职责 |
| 认知层级 | Layer 1（化学层） | Layer 2（工程层） |
| 依据 | A6 三层分离律 | A6 三层分离律 |

### 3.2 分子式

```
a0 → [organ_1(6步)] → {ext@post_research}
   → [organ_2(7步)] → {ext@post_write}
   → {ext@pre_deliver} → aF
```

其中：
- `a0` = `detect_intent`：构(extract, L-a-r -> K-t-m)，意图探测 + 挂载规划
- `organ_1` = `seo_keyword_researcher`：6 步循环化合物
- `organ_2` = `seo_article_writer`：7 步循环化合物
- `aF` = `assemble_delivery`：变(format, K-t-m + L-t-m -> L-t-f)，合并交付
- `{ext@...}` = 条件延伸，由 `detect_intent` 产出的 `mount_plan` 决定

### 3.3 三种调度模式

| 模式 | 触发条件 | 行为 | 步数 |
|------|---------|------|------|
| **full_production** | 默认，`mount_plan` 非空 | 主干全跑 + 按需挂延伸 | 4 + 0~6 |
| **optimize_only** | `production_intent == 'optimize_existing'` | 跳过研究+写作，直接走延伸 | 2 + N |
| **audit_only** | `production_intent == 'audit_only'` | 只跑意图探测 + 技术审计 + 交付 | 3 |

### 3.4 容错策略

```
detect_intent 失败
  └── 降级: 使用默认值 (full_production, mount_plan=[], market=通用)

任何延伸失败
  └── 跳过并记录 (skip_and_log), 不阻断主干

主干器官钉失败 (keyword_researcher 或 article_writer)
  └── 终止整个行技 (abort_with_error)
```

### 3.5 内容面变迁链

```
主干: L → K → K → K → L → D → L
      │   │   │   │   │   │   └── 最终交付 (Language-text-formatted)
      │   │   │   │   │   └──── 数据指标 (Data-behavioral-metrics)
      │   │   │   │   └──────── 文章正文 (Language-text-medium)
      │   │   │   └──────────── 关键词图谱 (Knowledge-thematic-model)
      │   │   └────────────────  关键词策略 (Knowledge-thematic-model)
      │   └──────────────────── 研究计划 (Knowledge-thematic-model)
      └────────────────────────  用户输入 (Language-ambient-raw)

面变次数: 3 (L→K, K→L, L→D) ── 中等复杂度
```

---

## 4. 8 颗器官钉详解

### 4.1 seo_keyword_researcher（主干核心 - 研究）

| 属性 | 值 |
|------|------|
| 构型 | 循环化合物 |
| 行械钉 | 6 颗 |
| 分子式 | `extract_seed_keywords -> expand_keyword_universe -> cluster_keywords -> assess_keyword_value -> detect_content_gaps -> generate_keyword_strategy` |
| 输入 | `seed_input`(string), `language`, `market`, `existing_content` |
| 输出 | `keyword_universe`, `topic`, `audience_hint`, `forged_by`, `forged_at`, `nail_version` |
| 下游串联 | -> `seo_article_writer` (via `topic`, `audience_hint`) |
| 下游串联 | -> `seo_trend_scout` (via `seed_keywords`) |

**调用链详解**：

```
extract_seed_keywords      构(extract)  从种子词提取核心关键词
        │
        v
expand_keyword_universe    生(generate) 扩展关键词宇宙（长尾、LSI、相关）
        │
        v
cluster_keywords           构(classify) 按主题/意图聚类
        │
        v
assess_keyword_value       判(evaluate) 评估搜索量、竞争度、商业价值
        │
        v
detect_content_gaps        判(detect)   对比已有内容，发现缺口
        │
        v
generate_keyword_strategy  生(compose)  产出关键词策略报告 + writer_ready_input
```

### 4.2 seo_article_writer（主干核心 - 写作）

| 属性 | 值 |
|------|------|
| 构型 | 循环化合物 |
| 行械钉 | 7 颗 |
| 分子式 | `extract_seo_intent -> generate_keyword_map -> compose_outline -> validate_outline_seo -> write_seo_body -> check_seo_quality -> format_seo_output` |
| 输入 | `topic`, `audience_hint`, `target_word_count`, `tone`, `language` |
| 输出 | `article`(object), `title`, `meta_description`, `body`, `quality_score` |
| 循环点 | `validate_outline_seo` / `check_seo_quality` 不通过时回退 |

**调用链详解**：

```
extract_seo_intent         构(extract)  从 topic 提取搜索意图
        │
        v
generate_keyword_map       生(generate) 生成关键词分布图
        │
        v
compose_outline            生(compose)  撰写文章大纲
        │
        v
validate_outline_seo       判(validate) SEO 大纲校验 ──fail──> 回退 compose_outline
        │ pass
        v
write_seo_body             生(create)   撰写正文
        │
        v
check_seo_quality          判(check)    SEO 质量检查 ──fail──> 回退 write_seo_body
        │ pass
        v
format_seo_output          变(format)   格式化最终输出
```

### 4.3 seo_audience_researcher（前序研究）

| 属性 | 值 |
|------|------|
| 构型 | 直链化合物 |
| 行械钉 | 5 颗 |
| 分子式 | `segment_audience -> analyze_search_behavior -> build_search_personas -> map_content_needs -> format_audience_brief` |
| 输入 | `niche_description`, `product_or_service`, `existing_audience_data` |
| 输出 | `brief`(string), `strategist_input`, `writer_audience_context` |
| 下游串联 | -> `fengyin_brand_article_writer` (via `brief`) [跨域] |
| 容错 | step_1 失败: 使用通用受众模板（初学者/进阶者/专家） |

### 4.4 seo_competitor_analyzer（深度分析）

| 属性 | 值 |
|------|------|
| 构型 | 直链化合物 |
| 行械钉 | 5 颗 |
| 分子式 | `identify_serp_competitors -> extract_competitor_signals -> compare_content_strategies -> find_differentiation_angles -> format_competitor_report` |
| 输入 | `target_keywords`(array), `domain`, `niche_description`, `serp_data`, `competitor_content` |
| 输出 | `report`(markdown), `writer_context`, `landscape_data`, `competitors`, `content_gaps`, `differentiation_angles` |
| 与延伸的关系 | `ext_competitor_analysis` 是其单步简化版，本钉是 5 步完整版 |

### 4.5 seo_content_strategist（策略层）

| 属性 | 值 |
|------|------|
| 构型 | 直链化合物 |
| 行械钉 | 5 颗 |
| 分子式 | `extract_market_themes -> build_topic_clusters -> analyze_content_landscape -> plan_editorial_calendar -> format_strategy_report` |
| 输入 | `domain_description`, `target_audience`, `existing_content`, `business_goals`, `publishing_capacity` |
| 输出 | `strategy_report`(markdown), `keyword_researcher_input`, `clusters`, `calendar` |
| 下游串联 | -> `seo_keyword_researcher` (via `keyword_researcher_input`) |
| 容错 | 所有 cluster `feasibility_score < 50` 时 abort |

### 4.6 seo_programmatic_generator（批量轨道）

| 属性 | 值 |
|------|------|
| 构型 | 循环化合物（含质检循环） |
| 行械钉 | 5 颗 |
| 分子式 | `extract_template_pattern -> build_data_schema -> generate_page_batch -> validate_batch_quality -> format_batch_output` |
| 循环点 | `validate_batch_quality` 不通过的页面回退到 `generate_page_batch` 重试（最多 2 次） |
| 输入 | `page_type`(enum), `pattern_description`, `data_rows`, `batch_size` |
| 输出 | `deliverable`, `summary`, `pages`(array) |
| 批处理策略 | 数据按 5 行一组分片，循环调用 |
| 页面类型 | city_landing, product_comparison, tool_directory, glossary, service_area, review_roundup |

### 4.7 seo_site_auditor（前序研究）

| 属性 | 值 |
|------|------|
| 构型 | 直链化合物 |
| 行械钉 | 5 颗 |
| 分子式 | `crawl_content_inventory -> assess_content_health -> detect_content_issues -> prioritize_actions -> format_audit_report` |
| 输入 | `site_domain`, `sitemap_url`, `page_list`, `gsc_data` |
| 输出 | `report`(markdown), `strategist_input`, `existing_coverage` |
| 下游串联 | -> `seo_content_strategist` (via `strategist_input`) |

### 4.8 seo_trend_scout（前序研究）

| 属性 | 值 |
|------|------|
| 构型 | 直链化合物 |
| 行械钉 | 5 颗 |
| 分子式 | `scan_trend_signals -> cluster_trends -> score_trend_opportunities -> generate_trend_actions -> format_trend_report` |
| 输入 | `industry`, `seed_keywords`(array), `time_horizon`(enum: short/medium/long), `trend_data` |
| 输出 | `report`(markdown), `strategist_input`, `trending_seeds` |
| 下游串联 | -> `seo_content_strategist` (via `strategist_input`) |
| 上游串联 | <- `seo_keyword_researcher` (via `seed_keywords`) |

---

## 5. IO 串联拓扑与数据流

### 5.1 域内 IO 串联（已验证）

| 生产者 | 消费者 | 字段 | 说明 |
|--------|--------|------|------|
| seo_keyword_researcher | seo_article_writer | `topic`, `audience_hint` | 主干核心链路 |
| seo_keyword_researcher | seo_trend_scout | `seed_keywords` | 研究结果反馈趋势侦察 |
| seo_content_strategist | seo_keyword_researcher | `keyword_researcher_input` | 策略驱动研究 |
| seo_site_auditor | seo_content_strategist | `strategist_input` | 审计结果输入策略 |
| seo_trend_scout | seo_content_strategist | `strategist_input` | 趋势输入策略 |
| seo_audience_researcher | seo_article_writer | `writer_audience_context` | 受众画像输入写作 |
| seo_competitor_analyzer | seo_article_writer | `writer_context` | 竞品洞察输入写作 |

### 5.2 完整编排链路

```
══════════════════════════════════════════════════════════════════════
  最小路径（纯主干，4 步）
══════════════════════════════════════════════════════════════════════

  用户: "帮我写一篇关于 Next.js 性能优化的文章"
    │
    v
  detect_intent ──► seo_keyword_researcher(6步) ──► seo_article_writer(7步) ──► assemble_delivery
                         │                              │
                         │ writer_ready_input            │ article
                         └──────────────────────────────-┘


══════════════════════════════════════════════════════════════════════
  最大路径（主干 + 全部延伸，10 步 + 内部步骤）
══════════════════════════════════════════════════════════════════════

  用户: "帮我写一篇关于 Next.js 性能优化的文章，分析竞品，
         做 E-E-A-T 优化，加 Schema，检查技术 SEO"
    │
    v
  detect_intent
    │ mount_plan: [competitor, content_optimizer, schema, technical_audit]
    v
  seo_keyword_researcher (6步)
    │
    v
  ext_competitor_analysis (竞品 SERP 分析)        @post_research
    │ enriches: article_writer.competitor_context
    v
  seo_article_writer (7步)
    │
    v
  ext_content_optimizer (E-E-A-T 深度优化)        @post_write, priority=1
    │ enriches: article (原地增强)
    v
  ext_schema_markup (Schema.org JSON-LD)          @post_write, priority=4
    │ enriches: delivery.appendix
    v
  ext_technical_audit (9 维技术审计)               @pre_deliver
    │ enriches: delivery.appendix
    v
  assemble_delivery
    │
    v
  统一交付包 (文章 + SEO 元数据 + 延伸报告)


══════════════════════════════════════════════════════════════════════
  全生态最大路径（含前序 + 策略）
══════════════════════════════════════════════════════════════════════

  seo_site_auditor ──► seo_content_strategist ──► seo_keyword_researcher ──► ...
         ^                      ^
  seo_trend_scout ──────────────┘
  seo_audience_researcher ──────────────────────► seo_article_writer(via writer_audience_context)
```

### 5.3 数据流矩阵

| 字段 | 产出方 | 消费方 | 类型 |
|------|--------|--------|------|
| `keyword_researcher_input` | content_strategist | keyword_researcher | object |
| `writer_ready_input` | keyword_researcher | production_line (内部映射) | object |
| `topic` + `audience_hint` | keyword_researcher | article_writer | string |
| `seed_keywords` | keyword_researcher | trend_scout | array |
| `writer_context` | competitor_analyzer | article_writer | object |
| `writer_audience_context` | audience_researcher | article_writer | object |
| `brief` | audience_researcher | brand_article_writer [跨域] | string |
| `strategist_input` | site_auditor, trend_scout | content_strategist | object |
| `existing_coverage` | site_auditor | content_strategist | object |
| `trending_seeds` | trend_scout | content_strategist | object |
| `keyword_strategy` | keyword_researcher | ext_competitor_analysis (延伸内部) | object |
| `mount_plan` | detect_intent | production_line 路由 | array |

---

## 6. 延伸行械钉分析

### 6.1 延伸架构

行技 `seo_production_line` 定义了 3 个挂载点（mount point），容纳 6 个延伸行械钉：

| 挂载点 | 位置 | 延伸 | 优先级 | 原子链 |
|--------|------|------|--------|--------|
| **post_research** | keyword_researcher 之后 | ext_competitor_analysis | - | 保+构+判+生 |
| **post_write** | article_writer 之后 | ext_content_optimizer | 1 | 构+判+生 |
| | | ext_geo_optimizer | 2 | 判+生 |
| | | ext_internal_linking | 3 | 构+判+变 |
| | | ext_schema_markup | 4 | 构+生 |
| **pre_deliver** | assemble_delivery 之前 | ext_technical_audit | - | 构+判 |

### 6.2 各延伸详解

#### ext_competitor_analysis（竞品 SERP 分析）

- **原子链**：保(query) -> 构(extract) -> 判(compare) -> 生(create)
- **触发条件**：用户提到竞品、竞争、打败对手、超越
- **输入**：`keyword_strategy`(来自 keyword_researcher), `topic`, `language`
- **输出**：`top_competitors`(array), `content_gaps`, `differentiation_angles`, `writer_context`
- **增强目标**：enriches `article_writer.input.competitor_context`
- **注意**：当前为 LLM 推演（非实时 SERP 数据），输出标注 [推演]
- **升级路径**：可被完整版 `seo_competitor_analyzer`（5 步器官钉）替换

#### ext_content_optimizer（E-E-A-T 深度优化）

- **原子链**：构(parse) -> 判(evaluate) -> 生(create)
- **触发条件**：提到高质量、深度、优化、E-E-A-T、权威
- **输入**：`article`, `keyword_map`, `search_intent`
- **输出**：`eeat_scores`(5 维: experience/expertise/authoritativeness/trustworthiness/readability), `optimized_body`, `snippet_sections`
- **增强目标**：enriches `article`（原地增强）
- **特色**：5 维 E-E-A-T 评分 + Featured Snippet 格式化

#### ext_geo_optimizer（AI 搜索引擎优化）

- **原子链**：判(evaluate) -> 生(create)
- **触发条件**：提到 AI 搜索、ChatGPT 引用、Perplexity、GEO
- **输入**：`article`, `keyword_map`
- **输出**：`geo_scores`(3 维: citability/structure_clarity/factual_density), `optimized_body`, `optimization_actions`
- **增强目标**：enriches `article`（原地增强）
- **创新性**：Generative Engine Optimization，优化 AI 可提取性

#### ext_internal_linking（内链策略注入）

- **原子链**：构(extract) -> 判(match) -> 变(transform)
- **触发条件**：提到内链、站内链接、topic cluster **且** 提供了 `site_context`
- **输入**：`article`, `site_context`（必须含 `existing_pages` 或 `sitemap_url`）
- **输出**：`links_inserted`(array), `optimized_body`, `link_strategy`
- **增强目标**：enriches `article`（原地增强）
- **前置条件**：无 `site_context` 时自动跳过

#### ext_schema_markup（结构化数据生成）

- **原子链**：构(extract) -> 生(create)
- **触发条件**：提到结构化数据、富摘要、FAQ、Schema
- **输入**：`article`, `search_intent`
- **输出**：`schema_types`(array), `json_ld`(string, 可直接嵌入 HTML), `faq_items`
- **增强目标**：enriches `delivery.appendix`
- **支持类型**：Article, FAQ, HowTo, BreadcrumbList, WebPage
- **内容面桥接**：K->C (A5 内容面转换律)

#### ext_technical_audit（技术 SEO 审计）

- **原子链**：构(extract) -> 判(check)
- **触发条件**：提到审计、技术检查、网站健康、Core Web Vitals
- **输入**：`article`, `site_context`(可选)
- **输出**：`audit_score`(0-100), `dimensions`(9 维: crawlability/indexability/url_structure/...)
- **增强目标**：enriches `delivery.appendix`
- **特点**：只判不改，输出审计报告

### 6.3 延伸组合矩阵

以下矩阵展示不同用户意图下的延伸组合：

| 场景 | competitor | optimizer | geo | linking | schema | audit | 总步数 |
|------|-----------|-----------|-----|---------|--------|-------|--------|
| 最简（纯写文） | - | - | - | - | - | - | 4 |
| 高质量文章 | - | x | - | - | - | - | 5 |
| 竞品突破 | x | x | - | - | - | - | 6 |
| AI 可见性 | - | x | x | - | x | - | 7 |
| 站点整合 | x | x | - | x | x | x | 10 |
| 纯审计 | - | - | - | - | - | x | 3 |
| 已有文章优化 | - | x | x | x | x | - | 6 |

---

## 7. SEO 域内缺口分析

### 7.1 已声明但未实现的能力

来自 `seo_production_line` 的 `scope.excludes` 和 `evolution.evolution_hints`：

| 缺口 | 来源 | 现状 | 紧迫度 |
|------|------|------|--------|
| **真实搜索量 API** | excludes | 当前全部基于 LLM 推演，无 DataForSEO/Ahrefs 接入 | 高 |
| **CMS 一键发布** | evolution_hints | 生产线止于交付包，不对接 WordPress/Ghost | 中 |
| **排名追踪与流量监控** | excludes | 无发布后效果追踪 | 中 |
| **外链建设策略** | excludes | 完全无 Off-page SEO 能力 | 中 |
| **内容日历延伸** | evolution_hints | `seo_content_strategist` 输出日历但无执行管理 | 低 |
| **标题 A/B 测试** | evolution_hints | 无标题变体测试能力 | 低 |
| **延伸并行执行** | evolution_hints | 同挂载点多延伸当前串行，未来可并发 | 低 |

### 7.2 架构层面的缺口

| 缺口 | 分析 | 建议 |
|------|------|------|
| **Post-publish 反馈环** | 生产线是开环的——内容产出后无效果追踪。无法知道文章发布后排名/流量/转化是否达标 | 锻造 `seo_performance_tracker` 器官钉，读取 GSC/GA4 数据，反馈给 strategist |
| **Content Refresh 工作流** | `seo_site_auditor` 能识别过时内容，但无自动刷新路径 | 锻造 `seo_content_refresher` 器官钉，或在 production_line 增加 `refresh` 调度模式 |
| **多语言 SEO 策略** | `seo_keyword_researcher` 接受 `language` 参数但无 hreflang 策略生成 | 锻造 `seo_multilingual_strategist` 或在 content_strategist 增加多语言模块 |
| **Local SEO** | 无本地化 SEO 能力（Google Business Profile、本地关键词、地图包） | 锻造 `local_seo_production_line` 行技（已列入 potential_children） |
| **外链 / Off-page** | 整个 SEO 域只覆盖 On-page，完全无 Off-page 策略 | 锻造 `seo_backlink_strategist` 器官钉 |
| **视频 SEO** | 无 YouTube SEO / 视频优化能力 | 锻造 `seo_video_optimizer` 或作为 production_line 延伸 |

### 7.3 具体锻造建议

#### Tier 1：高优先级

| 序号 | 建议锻造 | 类型 | IO 设计 | 理由 |
|------|---------|------|---------|------|
| 1 | **seo_performance_tracker** | 器官钉 | IN: `published_urls`, `gsc_credentials`, `tracking_period` / OUT: `performance_report`, `ranking_changes`, `traffic_data`, `keyword_researcher_feedback` | 闭合反馈环，让 strategist 和 keyword_researcher 获得真实效果数据 |
| 2 | **seo_backlink_strategist** | 器官钉 | IN: `target_url`, `competitor_backlinks`, `niche` / OUT: `link_building_plan`, `outreach_templates`, `prospect_list` | Off-page 完全空白，外链是 SEO 三大支柱之一 |
| 3 | **seo_serp_api_bridge** | 行械钉 | IN: `keywords`, `market` / OUT: `search_volumes`, `serp_features`, `competitor_urls` | 接入真实搜索数据 API（DataForSEO/Ahrefs），替代 LLM 推演 |

#### Tier 2：中优先级

| 序号 | 建议锻造 | 类型 | IO 设计 | 理由 |
|------|---------|------|---------|------|
| 4 | **seo_content_refresher** | 器官钉 | IN: `stale_pages`(from site_auditor), `current_serp_data` / OUT: `refresh_plan`, `refreshed_content` | 对接 site_auditor 的审计输出，自动刷新过时内容 |
| 5 | **ext_cms_publisher** | 延伸行械钉 | IN: `delivery_package`, `cms_config` / OUT: `publish_result`, `live_url` | 在 @post_deliver 新增挂载点，一键发布到 CMS |
| 6 | **seo_multilingual_strategist** | 器官钉 | IN: `primary_content`, `target_languages`, `markets` / OUT: `hreflang_config`, `translation_briefs`, `localization_plan` | 多语言 SEO 策略 |

#### Tier 3：低优先级（垂直行技分化）

| 序号 | 建议锻造 | 类型 | 理由 |
|------|---------|------|------|
| 7 | **ecommerce_seo_production_line** | 行技 | 电商场景：产品页优化、类目页、品牌词防御 |
| 8 | **local_seo_production_line** | 行技 | 本地化场景：Google Business、本地关键词、地图包 |
| 9 | **saas_seo_production_line** | 行技 | SaaS 场景：比较页、vs 页、集成页、功能页 |

### 7.4 SEO 域完整度评估

| 能力维度 | 覆盖状态 | 覆盖钉 |
|----------|----------|--------|
| 关键词研究 | 完整 | seo_keyword_researcher |
| 内容策略 | 完整 | seo_content_strategist |
| 内容写作（单篇） | 完整 | seo_article_writer |
| 内容写作（批量） | 完整 | seo_programmatic_generator |
| 受众研究 | 完整 | seo_audience_researcher |
| 竞品分析 | 完整 | seo_competitor_analyzer + ext_competitor_analysis |
| 趋势侦察 | 完整 | seo_trend_scout |
| 站点审计 | 完整 | seo_site_auditor + ext_technical_audit |
| E-E-A-T 优化 | 完整 | ext_content_optimizer |
| AI 搜索优化 (GEO) | 完整 | ext_geo_optimizer |
| 内链策略 | 完整 | ext_internal_linking |
| 结构化数据 | 完整 | ext_schema_markup |
| 全流程编排 | 完整 | seo_production_line (行技) |
| **效果追踪** | **空白** | 无 |
| **外链建设** | **空白** | 无 |
| **内容刷新** | **空白** | 无 |
| **CMS 发布** | **空白** | 无 |
| **多语言 SEO** | **空白** | 无 |
| **本地 SEO** | **空白** | 无 |
| **视频 SEO** | **空白** | 无 |

**完整度**：13/20 维度覆盖 = **65%**

---

## 8. 跨域串联机会

### 8.1 已确认的跨域串联

| 生产者 (seo_engine) | 消费者 (其他域) | 字段 | 场景 |
|---------------------|----------------|------|------|
| seo_audience_researcher | fengyin_brand_article_writer (content_workshop) | `brief` | 受众画像驱动品牌写作 |
| seo_audience_researcher | fengyin_brand_article_writer_面向_flow_cit (content_workshop) | `brief` | 同上，Flow City 版 |
| seo_keyword_researcher | ppt_agent (content_workshop) | `topic` | 关键词研究驱动 PPT 生成 |

### 8.2 潜在跨域串联（待探索）

| 生产者 | 消费者 | 可串联字段 | 场景 |
|--------|--------|-----------|------|
| seo_content_strategist | landing_forge (saas_builder) | `clusters` -> `product_description` | 策略规划驱动着陆页生成 |
| seo_keyword_researcher | design_foundation_generator (design_studio) | `topic` -> `brand_requirements` | 关键词策略影响设计系统 |
| seo_site_auditor | frontend_structure_designer (frontend_forge) | `existing_coverage` -> `feature_requirements` | 审计结果驱动前端重构 |
| ext_schema_markup | route_controller_generator (backend_forge) | `json_ld` -> `api_contract` | Schema.org 生成 API 端点 |
| seo_competitor_analyzer | architecture_designer (system_core) | `landscape_data` -> `requirements` | 竞品技术栈分析驱动架构 |

### 8.3 反向串联（其他域 -> SEO）

| 生产者 (其他域) | 消费者 (seo_engine) | 可串联字段 | 场景 |
|----------------|---------------------|-----------|------|
| spec_to_scaffold (runtime_forge) | protocol_extractor (contract_c) -> 间接到 SEO | `file_contents` | 运行时脚手架生成站点结构，可作为 site_context |
| world_modeler (system_core) | seo_content_strategist | `structured_model` -> `existing_content` | 世界模型洞察驱动内容策略 |

---

## 9. 演化路线图建议

### 9.1 短期（v2 演化）

所有 SEO 钉均为创世版本 `S0.1-E0-A0-L1`，建议优先演化：

| 钉 | v2 目标版本 | 演化方向 |
|----|-----------|---------|
| seo_keyword_researcher | S0.2-E0-A0-L1 | 接入真实搜索量 API；增加 SERP Feature 分析；支持负关键词排除 |
| seo_article_writer | S0.2-E0-A0-L1 | 增加多语言输出；长尾关键词密度自适应；内嵌 E-E-A-T 评分（不再依赖延伸） |
| seo_production_line | S0.2-E0-A0-L1 | 延伸并行执行；增加 `ext_content_calendar` 延伸；新增 `@post_deliver` 挂载点 |

### 9.2 中期（新钉锻造）

```
Phase 1: 闭合反馈环
  └── seo_performance_tracker (器官钉)
  └── seo_serp_api_bridge (行械钉, 供多钉复用)

Phase 2: Off-page 扩展
  └── seo_backlink_strategist (器官钉)
  └── ext_cms_publisher (延伸行械钉)

Phase 3: 内容生命周期
  └── seo_content_refresher (器官钉)
  └── seo_multilingual_strategist (器官钉)
```

### 9.3 长期（垂直行技分化）

```
seo_production_line (通用)
  ├── ecommerce_seo_production_line
  │     主干: keyword_researcher -> product_page_optimizer -> category_page_writer
  │     延伸: ext_price_comparison, ext_review_schema, ext_merchant_feed
  │
  ├── local_seo_production_line
  │     主干: local_keyword_researcher -> gmb_optimizer -> local_content_writer
  │     延伸: ext_citation_builder, ext_review_manager, ext_map_pack_optimizer
  │
  └── saas_seo_production_line
        主干: keyword_researcher -> comparison_page_writer / feature_page_writer
        延伸: ext_integration_page, ext_vs_page, ext_pricing_page
```

### 9.4 目标架构（完成全部演化后）

```
                              seo_performance_tracker
                                       ^
                                       │ feedback_loop
                                       │
  seo_site_auditor ──┐                 │
  seo_trend_scout ───┼──► seo_content_strategist ──► seo_multilingual_strategist
  seo_audience_researcher              │                        │
                                       v                        v
                     seo_production_line (行技)         translation_pipeline [跨域]
                     ├── detect_intent
                     ├── keyword_researcher ──► seo_serp_api_bridge
                     ├── ext_competitor_analysis
                     ├── article_writer / programmatic_generator
                     ├── ext_content_optimizer
                     ├── ext_geo_optimizer
                     ├── ext_internal_linking
                     ├── ext_schema_markup
                     ├── ext_technical_audit
                     ├── ext_cms_publisher [新]
                     └── assemble_delivery
                                       │
                                       v
                     seo_backlink_strategist ──► outreach_pipeline [跨域]
                                       │
                                       v
                     seo_content_refresher ──► (循环回到 production_line)
```

---

## 10. 附录：全量钉清单与 IO 签名

### 10.1 行技

| ID | 版本 | 构型 | 主干 | 延伸 | 输入 | 输出 |
|----|------|------|------|------|------|------|
| seo_production_line | S0.1-E0-A0-L1 | 动态多链化合物 | detect_intent -> keyword_researcher -> article_writer -> assemble_delivery | 6 延伸 @ 3 挂载点 | topic(required), audience_hint, target_word_count, tone, language, force_extensions, skip_extensions, site_context | article, seo_metadata, extensions_applied, extension_outputs, delivery_info |

### 10.2 器官钉

| ID | 版本 | 构型 | 行械钉数 | 输入 | 输出 |
|----|------|------|---------|------|------|
| seo_keyword_researcher | S0.1 | 循环 | 6 | seed_input, language, market, existing_content | keyword_universe, topic, audience_hint |
| seo_article_writer | S0.1 | 循环 | 7 | topic, audience_hint, target_word_count, tone, language | article, title, meta_description, body, quality_score |
| seo_audience_researcher | S0.1 | 直链 | 5 | niche_description, product_or_service, existing_audience_data | brief, strategist_input, writer_audience_context |
| seo_competitor_analyzer | S0.1 | 直链 | 5 | target_keywords, domain, niche_description, serp_data, competitor_content | report, writer_context, landscape_data, competitors, content_gaps |
| seo_content_strategist | S0.1 | 直链 | 5 | domain_description, target_audience, existing_content, business_goals, publishing_capacity | strategy_report, keyword_researcher_input, clusters, calendar |
| seo_programmatic_generator | S0.1 | 循环 | 5 | page_type, pattern_description, data_rows, batch_size, data_source | deliverable, summary, pages |
| seo_site_auditor | S0.1 | 直链 | 5 | site_domain, sitemap_url, page_list, gsc_data | report, strategist_input, existing_coverage |
| seo_trend_scout | S0.1 | 直链 | 5 | industry, seed_keywords, time_horizon, trend_data | report, strategist_input, trending_seeds |

### 10.3 行械钉（主干）

| ID | 家族 | 原子 | 方法 | 实现 |
|----|------|------|------|------|
| detect_intent | seo_production_line | 构(extract) | L-a-r -> K-t-m | llm_call (temperature=0.2) |
| assemble_delivery | seo_production_line | 变(format) | K-t-m + L-t-m -> L-t-f | python_func (纯数据组装) |

### 10.4 行械钉（延伸）

| ID | 挂载点 | 优先级 | 原子链 | 触发条件 | 实现 |
|----|--------|--------|--------|---------|------|
| ext_competitor_analysis | post_research | - | 保+构+判+生 | 竞品/竞争/打败/超越 | llm_call |
| ext_content_optimizer | post_write | 1 | 构+判+生 | 高质量/深度/E-E-A-T/权威 | llm_call |
| ext_geo_optimizer | post_write | 2 | 判+生 | AI搜索/ChatGPT/Perplexity/GEO | llm_call |
| ext_internal_linking | post_write | 3 | 构+判+变 | 内链/站内链接 + site_context | llm_call |
| ext_schema_markup | post_write | 4 | 构+生 | 结构化数据/富摘要/FAQ/Schema | llm_call |
| ext_technical_audit | pre_deliver | - | 构+判 | 审计/技术检查/Core Web Vitals | llm_call |

### 10.5 各器官钉行械钉清单

| 器官钉 | Step 1 | Step 2 | Step 3 | Step 4 | Step 5 | Step 6 | Step 7 |
|--------|--------|--------|--------|--------|--------|--------|--------|
| keyword_researcher | extract_seed_keywords | expand_keyword_universe | cluster_keywords | assess_keyword_value | detect_content_gaps | generate_keyword_strategy | - |
| article_writer | extract_seo_intent | generate_keyword_map | compose_outline | validate_outline_seo | write_seo_body | check_seo_quality | format_seo_output |
| audience_researcher | segment_audience | analyze_search_behavior | build_search_personas | map_content_needs | format_audience_brief | - | - |
| competitor_analyzer | identify_serp_competitors | extract_competitor_signals | compare_content_strategies | find_differentiation_angles | format_competitor_report | - | - |
| content_strategist | extract_market_themes | build_topic_clusters | analyze_content_landscape | plan_editorial_calendar | format_strategy_report | - | - |
| programmatic_generator | extract_template_pattern | build_data_schema | generate_page_batch | validate_batch_quality | format_batch_output | - | - |
| site_auditor | crawl_content_inventory | assess_content_health | detect_content_issues | prioritize_actions | format_audit_report | - | - |
| trend_scout | scan_trend_signals | cluster_trends | score_trend_opportunities | generate_trend_actions | format_trend_report | - | - |

---

## 附录 B：分析方法说明

本报告通过以下方法生成：

1. **YAML 深度解析**：逐文件读取 `seo_engine/` 下全部 60 个 YAML 文件，提取 nail 元信息、IO 签名、调用链、挂载点、容错策略
2. **行技发现**：识别到 `type: technique` 这一初始分析脚本未覆盖的钉类型，展开专项分析
3. **拓扑构建**：基于 `scope.excludes`、`input_mapping`、`output_key`、`enriches` 字段重建完整数据流图
4. **缺口识别**：
   - 对标 SEO 能力全景矩阵（On-page / Off-page / Technical / Content / Local / International / Video / Analytics）
   - 提取 `scope.excludes` 和 `evolution_hints` 中的自声明缺口
   - 分析开环（无反馈）架构的结构性盲区
5. **跨域分析**：IO 字段交叉比对 seo_engine 与其他 9 个域的串联可能性
