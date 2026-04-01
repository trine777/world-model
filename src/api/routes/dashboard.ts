// ============================================================
// VIZ: Dashboard 可视化路由
// GET /viz/graph, /viz/timeline, /viz/perf — JSON 数据端点
// GET /dashboard — 内联 HTML 仪表盘页面
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { Errors } from "../errors.js";

// ── JSON API 端点（挂载在 /api/v1/world 下） ──────────────

export function dashboardRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // GET /world/:domain/viz/graph — D3 力导向图数据
  app.get("/:domain/viz/graph", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const snapshot = world.graph.snapshot();
    const nodes = snapshot.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      label: n.id,
      domain: n.domain,
      version: n.version,
      meta: n.meta,
    }));
    const links = snapshot.edges.map((e) => ({
      source: e.from_node_id,
      target: e.to_node_id,
      relation: e.relation,
      id: e.id,
    }));

    return c.json({ nodes, links });
  });

  // GET /world/:domain/viz/timeline — 事件流时间线
  app.get("/:domain/viz/timeline", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const limitParam = c.req.query("limit");
    const limit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 50, 1), 500) : 50;

    const allEntries = world.eventLog.list();
    const recent = allEntries.slice(-limit);

    const entries = recent.map((entry) => ({
      event_id: entry.event.id,
      type: entry.event.type,
      source_kind: entry.event.source.kind,
      timestamp: entry.received_at,
      status: entry.processing_result
        ? (entry.processing_result.law_violations.length > 0 ? "violated" : "processed")
        : (entry.validation_result.valid ? "pending" : "rejected"),
      route: "rule" as const,
      duration_ms: entry.processing_duration_ms ?? 0,
      behavior_types: entry.processing_result?.behavior_record_ids ?? [],
      law_passed: entry.processing_result
        ? entry.processing_result.law_violations.length === 0
        : false,
    }));

    return c.json({ entries });
  });

  // GET /world/:domain/viz/perf — 性能指标
  app.get("/:domain/viz/perf", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const metrics = world.performanceMonitor.getMetrics();
    const allEntries = world.performanceMonitor.getEntries();
    const recent = allEntries.slice(-50);

    return c.json({ metrics, recent });
  });

  return app;
}

// ── HTML Dashboard 页面（挂载在 /dashboard） ──────────────

export function dashboardPage(manager: WorldManager): Hono {
  const app = new Hono();

  app.get("/", (c) => {
    return c.html(DASHBOARD_HTML);
  });

  return app;
}

// ── 内联 HTML ─────────────────────────────────────────────

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>WindborneOS — World Model Dashboard</title>
<script src="https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js"><\/script>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"><\/script>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: #0f1117; color: #e0e0e0;
  }
  header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 24px; background: #161822; border-bottom: 1px solid #2a2d3a;
  }
  header h1 { font-size: 18px; font-weight: 600; color: #7eb8ff; }
  header select {
    background: #1e2030; color: #e0e0e0; border: 1px solid #3a3d4a;
    padding: 6px 12px; border-radius: 6px; font-size: 14px;
  }
  .grid {
    display: grid; grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr; gap: 12px;
    padding: 12px; height: calc(100vh - 56px);
  }
  .panel {
    background: #161822; border: 1px solid #2a2d3a; border-radius: 8px;
    padding: 16px; overflow: hidden; display: flex; flex-direction: column;
  }
  .panel h2 {
    font-size: 13px; font-weight: 600; color: #8892b0;
    text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;
  }
  .panel-body { flex: 1; position: relative; min-height: 0; }
  #graph-svg { width: 100%; height: 100%; cursor: grab; }
  #graph-svg:active { cursor: grabbing; }
  .node-circle { cursor: pointer; transition: opacity 0.2s; }
  .node-circle:hover { opacity: 0.8; }
  .node-label { pointer-events: none; user-select: none; }
  .link-path { fill: none; stroke-opacity: 0.5; }
  .link-path.depends_on { stroke: #ff79c6; stroke-dasharray: 4 2; }
  .link-path.produces { stroke: #50fa7b; }
  .link-path.references { stroke: #8892b0; stroke-dasharray: 2 2; }
  .stage-bg { fill: #1a1d2e; stroke: #2a2d3a; rx: 8; }
  .stage-label { fill: #8892b0; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
  .legend { font-size: 11px; }
  .legend rect { rx: 3; }
  .legend text { fill: #8892b0; }
  .tooltip {
    position: absolute; background: #1e2030; border: 1px solid #3a3d4a;
    padding: 8px 12px; border-radius: 6px; font-size: 12px;
    pointer-events: none; display: none; z-index: 10;
  }
  .metric-cards {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px;
  }
  .metric-card {
    background: #1e2030; border-radius: 6px; padding: 10px; text-align: center;
  }
  .metric-card .value {
    font-size: 22px; font-weight: 700; color: #7eb8ff;
  }
  .metric-card .label {
    font-size: 11px; color: #8892b0; margin-top: 2px;
  }
  .metric-card.warn .value { color: #ffb86c; }
  .metric-card.danger .value { color: #ff5555; }
  canvas { max-width: 100%; max-height: 100%; }
  .no-data {
    display: flex; align-items: center; justify-content: center;
    height: 100%; color: #555; font-size: 14px;
  }
</style>
</head>
<body>
<header>
  <h1>WindborneOS World Dashboard</h1>
  <div>
    <select id="world-select"><option value="">— select world —</option></select>
    <span id="status-dot" style="margin-left:8px;font-size:12px;color:#555;">● idle</span>
  </div>
</header>
<div class="grid">
  <div class="panel">
    <h2>World Graph Topology</h2>
    <div class="panel-body" id="graph-container">
      <svg id="graph-svg"></svg>
      <div class="tooltip" id="graph-tooltip"></div>
    </div>
  </div>
  <div class="panel">
    <h2>Intent Tensor Radar</h2>
    <div class="panel-body"><canvas id="radar-chart"></canvas></div>
  </div>
  <div class="panel">
    <h2>Event Flow Timeline</h2>
    <div class="panel-body"><canvas id="timeline-chart"></canvas></div>
  </div>
  <div class="panel">
    <h2>Performance Dashboard</h2>
    <div class="panel-body">
      <div class="metric-cards" id="perf-cards"></div>
      <canvas id="perf-chart" style="max-height:calc(100% - 80px);"></canvas>
    </div>
  </div>
</div>

<script>
(function() {
  const BASE = '/api/v1';
  const sel = document.getElementById('world-select');
  const dot = document.getElementById('status-dot');
  let currentDomain = '';
  let radarChart = null, timelineChart = null, perfChart = null;

  const TYPE_COLORS = {
    structure: '#7eb8ff', flow: '#50fa7b', artifact: '#ffb86c',
    intent_snapshot: '#ff79c6', default: '#8892b0'
  };
  const STRUCTURE_COLORS = {
    pipeline_stage: '#ff79c6', organ: '#50fa7b', action_nail: '#7eb8ff'
  };
  function nodeColor(d) {
    if (d.type === 'structure' && d.meta) {
      const st = d.meta.structure_type || (d.id.startsWith('stage_') ? 'pipeline_stage' : d.id.startsWith('organ_') ? 'organ' : 'action_nail');
      if (STRUCTURE_COLORS[st]) return STRUCTURE_COLORS[st];
    }
    return TYPE_COLORS[d.type] || TYPE_COLORS.default;
  }
  function nodeRadius(d) {
    if (d.id && d.id.startsWith('stage_')) return 14;
    if (d.id && d.id.startsWith('organ_')) return 10;
    return 5;
  }

  // ── Fetch helpers ──
  async function fetchJSON(url) {
    try {
      const r = await fetch(url);
      if (!r.ok) return null;
      return r.json();
    } catch { return null; }
  }

  // ── World selector ──
  async function loadWorlds() {
    const data = await fetchJSON(BASE + '/world');
    if (!data) return;
    const opts = data.worlds || [];
    sel.innerHTML = '<option value="">— select world —</option>';
    opts.forEach(w => {
      const o = document.createElement('option');
      o.value = w.domain; o.textContent = w.domain;
      sel.appendChild(o);
    });
    if (currentDomain && opts.find(w => w.domain === currentDomain)) {
      sel.value = currentDomain;
    } else if (!currentDomain && opts.length > 0) {
      currentDomain = opts[0].domain;
      sel.value = currentDomain;
      refresh();
    }
  }
  sel.addEventListener('change', () => { currentDomain = sel.value; refresh(); });

  // ── Graph (hierarchical canvas layout) ──
  function renderGraph(data) {
    const container = document.getElementById('graph-container');
    const svg = d3.select('#graph-svg');
    svg.selectAll('*').remove();
    if (!data || !data.nodes.length) {
      svg.append('text').attr('x', '50%').attr('y', '50%')
        .attr('text-anchor', 'middle').attr('fill', '#555').attr('font-size', '14px')
        .text('No graph data — use POST /graph/batch to load nodes');
      return;
    }

    const w = container.clientWidth, h = container.clientHeight;
    svg.attr('viewBox', '0 0 ' + w + ' ' + h);

    const tooltip = document.getElementById('graph-tooltip');

    // Classify nodes
    const stages = data.nodes.filter(n => n.id.startsWith('stage_'));
    const organs = data.nodes.filter(n => n.id.startsWith('organ_'));
    const nails = data.nodes.filter(n => n.id.startsWith('nail_'));
    const others = data.nodes.filter(n => !n.id.startsWith('stage_') && !n.id.startsWith('organ_') && !n.id.startsWith('nail_'));

    // Sort stages by schema.order
    stages.sort((a, b) => ((a.meta && a.meta.order) || 0) - ((b.meta && b.meta.order) || 0));
    // Fallback: sort by pipeline order from links
    if (stages.length > 0 && stages[0].meta && stages[0].meta.stage) {
      // Use link topology to determine order
      const stageOrder = new Map();
      const stageLinks = data.links.filter(l => {
        const src = typeof l.source === 'object' ? l.source.id : l.source;
        const tgt = typeof l.target === 'object' ? l.target.id : l.target;
        return src.startsWith('stage_') && tgt.startsWith('stage_') && l.relation === 'depends_on';
      });
      // Find root (no incoming stage edge)
      const hasIncoming = new Set(stageLinks.map(l => typeof l.target === 'object' ? l.target.id : l.target));
      let root = stages.find(s => !hasIncoming.has(s.id));
      if (!root) root = stages[0];
      // BFS order
      const ordered = [];
      const visited = new Set();
      const queue = [root.id];
      while (queue.length > 0) {
        const sid = queue.shift();
        if (visited.has(sid)) continue;
        visited.add(sid);
        ordered.push(sid);
        stageLinks.forEach(l => {
          const src = typeof l.source === 'object' ? l.source.id : l.source;
          const tgt = typeof l.target === 'object' ? l.target.id : l.target;
          if (src === sid && !visited.has(tgt)) queue.push(tgt);
        });
      }
      // Add any unvisited stages
      stages.forEach(s => { if (!visited.has(s.id)) ordered.push(s.id); });
      stages.sort((a, b) => ordered.indexOf(a.id) - ordered.indexOf(b.id));
    }

    // Build organ→stage mapping from links
    const organStageMap = {};
    data.links.forEach(l => {
      const src = typeof l.source === 'object' ? l.source.id : l.source;
      const tgt = typeof l.target === 'object' ? l.target.id : l.target;
      if (src.startsWith('stage_') && tgt.startsWith('organ_') && l.relation === 'references') {
        organStageMap[tgt] = src;
      }
    });

    // Build nail→organ mapping from links
    const nailOrganMap = {};
    data.links.forEach(l => {
      const src = typeof l.source === 'object' ? l.source.id : l.source;
      const tgt = typeof l.target === 'object' ? l.target.id : l.target;
      if (src.startsWith('organ_') && tgt.startsWith('nail_') && l.relation === 'produces') {
        nailOrganMap[tgt] = src;
      }
    });

    // Group organs by stage
    const stageOrgans = {};
    stages.forEach(s => { stageOrgans[s.id] = []; });
    organs.forEach(o => {
      const sid = organStageMap[o.id];
      if (sid && stageOrgans[sid]) stageOrgans[sid].push(o);
      else if (stages.length > 0) stageOrgans[stages[0].id].push(o);
    });

    // Group nails by organ
    const organNails = {};
    organs.forEach(o => { organNails[o.id] = []; });
    nails.forEach(n => {
      const oid = nailOrganMap[n.id];
      if (oid && organNails[oid]) organNails[oid].push(n);
    });

    // Layout constants
    const STAGE_COL_W = Math.max(160, (w - 40) / stages.length);
    const STAGE_PAD_X = 20;
    const STAGE_Y = 10;
    const ORGAN_START_Y = 50;
    const NAIL_R = 4;
    const ORGAN_R = 9;
    const STAGE_R = 14;
    const ROW_H = 18;

    // Compute positions
    const posMap = {};
    let maxY = 0;

    stages.forEach((s, si) => {
      const cx = STAGE_PAD_X + si * STAGE_COL_W + STAGE_COL_W / 2;
      const cy = STAGE_Y + STAGE_R + 4;
      posMap[s.id] = { x: cx, y: cy };

      const myOrgans = stageOrgans[s.id] || [];
      let oy = ORGAN_START_Y;

      myOrgans.forEach((o) => {
        oy += ROW_H;
        posMap[o.id] = { x: cx - 20, y: oy };

        const myNails = organNails[o.id] || [];
        myNails.forEach((n) => {
          oy += ROW_H;
          posMap[n.id] = { x: cx + 15, y: oy };
        });
        oy += 6;
      });
      if (oy > maxY) maxY = oy;
    });

    // Place others at bottom
    others.forEach((n, i) => {
      posMap[n.id] = { x: 60 + i * 30, y: maxY + 40 };
    });

    const totalH = Math.max(h, maxY + 80);

    // Zoom + pan
    const g = svg.append('g');
    const zoom = d3.zoom()
      .scaleExtent([0.3, 3])
      .on('zoom', (e) => { g.attr('transform', e.transform); });
    svg.call(zoom);

    // Initial fit
    const scale = Math.min(1, w / (stages.length * STAGE_COL_W + 40), h / totalH);
    svg.call(zoom.transform, d3.zoomIdentity.translate(10, 10).scale(scale));

    // Draw stage background columns
    stages.forEach((s, si) => {
      const x = STAGE_PAD_X + si * STAGE_COL_W;
      g.append('rect')
        .attr('class', 'stage-bg')
        .attr('x', x + 2).attr('y', 2)
        .attr('width', STAGE_COL_W - 4).attr('height', totalH - 4)
        .attr('opacity', si % 2 === 0 ? 0.3 : 0.15);

      const label = (s.meta && s.meta.stage) || s.id.replace('stage_', '');
      g.append('text')
        .attr('class', 'stage-label')
        .attr('x', x + STAGE_COL_W / 2).attr('y', 18)
        .attr('text-anchor', 'middle')
        .text(label.replace(/_/g, ' '));
    });

    // Draw edges (before nodes so they're behind)
    const EDGE_COLORS = { depends_on: '#ff79c6', produces: '#50fa7b', references: '#8892b0' };
    const edgeG = g.append('g');
    data.links.forEach(l => {
      const srcId = typeof l.source === 'object' ? l.source.id : l.source;
      const tgtId = typeof l.target === 'object' ? l.target.id : l.target;
      const src = posMap[srcId];
      const tgt = posMap[tgtId];
      if (!src || !tgt) return;

      const rel = l.relation || 'references';
      const color = EDGE_COLORS[rel] || '#3a3d4a';

      // Curved path
      const dx = tgt.x - src.x;
      const dy = tgt.y - src.y;
      const cx1 = src.x + dx * 0.4;
      const cy1 = src.y;
      const cx2 = tgt.x - dx * 0.4;
      const cy2 = tgt.y;

      edgeG.append('path')
        .attr('class', 'link-path ' + rel)
        .attr('d', 'M' + src.x + ',' + src.y + ' C' + cx1 + ',' + cy1 + ' ' + cx2 + ',' + cy2 + ' ' + tgt.x + ',' + tgt.y)
        .attr('stroke', color)
        .attr('stroke-width', rel === 'depends_on' ? 1.5 : 1)
        .attr('marker-end', 'url(#arrow-' + rel + ')');
    });

    // Arrow markers
    const defs = svg.append('defs');
    Object.entries(EDGE_COLORS).forEach(([rel, color]) => {
      defs.append('marker')
        .attr('id', 'arrow-' + rel)
        .attr('viewBox', '0 0 10 10')
        .attr('refX', 10).attr('refY', 5)
        .attr('markerWidth', 6).attr('markerHeight', 6)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M0,0 L10,5 L0,10 Z')
        .attr('fill', color).attr('opacity', 0.7);
    });

    // Draw nodes
    const nodeG = g.append('g');
    data.nodes.forEach(d => {
      const pos = posMap[d.id];
      if (!pos) return;
      const r = nodeRadius(d);
      const color = nodeColor(d);

      nodeG.append('circle')
        .attr('class', 'node-circle')
        .attr('cx', pos.x).attr('cy', pos.y)
        .attr('r', r).attr('fill', color)
        .attr('stroke', '#0f1117').attr('stroke-width', 1.5)
        .on('mouseover', (e) => {
          tooltip.style.display = 'block';
          const label = (d.meta && (d.meta.english || d.meta.name)) || d.id;
          const desc = (d.meta && d.meta.description) || '';
          const atom = (d.meta && d.meta.atom) || '';
          tooltip.innerHTML = '<b>' + label + '</b><br><span style="color:#8892b0">' + d.id + '</span>'
            + (desc ? '<br>' + desc : '')
            + (atom ? '<br><span style="color:#ffb86c">atom: ' + atom + '</span>' : '');
        })
        .on('mousemove', (e) => {
          const rect = container.getBoundingClientRect();
          tooltip.style.left = (e.clientX - rect.left + 12) + 'px';
          tooltip.style.top = (e.clientY - rect.top - 10) + 'px';
        })
        .on('mouseout', () => { tooltip.style.display = 'none'; });

      // Labels for stages and organs
      if (d.id.startsWith('stage_')) {
        // Stage label already drawn above
      } else if (d.id.startsWith('organ_')) {
        const name = (d.meta && (d.meta.english || d.meta.name)) || d.id.replace('organ_', '');
        nodeG.append('text')
          .attr('class', 'node-label')
          .attr('x', pos.x + ORGAN_R + 4).attr('y', pos.y + 4)
          .attr('fill', '#c0c8e0').attr('font-size', '10px')
          .text(name.length > 20 ? name.slice(0, 18) + '..' : name);
      }
    });

    // Legend
    const legendG = g.append('g').attr('class', 'legend').attr('transform', 'translate(10,' + (totalH - 60) + ')');
    const legendItems = [
      { color: '#ff79c6', label: 'Stage', r: STAGE_R },
      { color: '#50fa7b', label: 'Organ', r: ORGAN_R },
      { color: '#7eb8ff', label: 'Nail', r: NAIL_R },
    ];
    legendItems.forEach((item, i) => {
      legendG.append('circle').attr('cx', 10).attr('cy', i * 18).attr('r', item.r).attr('fill', item.color);
      legendG.append('text').attr('x', 28).attr('y', i * 18 + 4).text(item.label);
    });
    const edgeLegend = [
      { color: '#ff79c6', label: 'depends_on', dash: '4 2' },
      { color: '#50fa7b', label: 'produces', dash: '' },
      { color: '#8892b0', label: 'references', dash: '2 2' },
    ];
    edgeLegend.forEach((item, i) => {
      const y = (legendItems.length + i) * 18;
      legendG.append('line').attr('x1', 2).attr('y1', y).attr('x2', 20).attr('y2', y)
        .attr('stroke', item.color).attr('stroke-width', 1.5)
        .attr('stroke-dasharray', item.dash);
      legendG.append('text').attr('x', 28).attr('y', y + 4).text(item.label);
    });
  }

  //─ Radar (Chart.js) ──
  function renderRadar(intent) {
    const ctx = document.getElementById('radar-chart');
    const dims = ['confidence','stability','exploration','completeness','coherence','expression','expansion'];
    const values = dims.map(d => intent ? (intent[d] ?? 0) : 0);

    if (radarChart) {
      radarChart.data.datasets[0].data = values;
      radarChart.update(); return;
    }
    radarChart = new Chart(ctx, {
      type: 'radar',
      data: {
        labels: dims.map(d => d.charAt(0).toUpperCase() + d.slice(1)),
        datasets: [{
          label: 'Current Intent',
          data: values,
          backgroundColor: 'rgba(126,184,255,0.2)',
          borderColor: '#7eb8ff', pointBackgroundColor: '#7eb8ff',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { r: { min: 0, max: 1, ticks: { stepSize: 0.2, color: '#555' }, grid: { color: '#2a2d3a' }, pointLabels: { color: '#8892b0', font: { size: 11 } } } },
        plugins: { legend: { labels: { color: '#8892b0' } } }
      }
    });
  }

  // ── Timeline (Chart.js bar) ──
  function renderTimeline(data) {
    const ctx = document.getElementById('timeline-chart');
    const entries = (data && data.entries) || [];
    const labels = entries.map((e, i) => e.event_id || ('e' + i));
    const durations = entries.map(e => e.duration_ms);
    const colors = entries.map(e => e.status === 'processed' ? '#50fa7b' : e.status === 'rejected' ? '#ff5555' : '#ffb86c');

    if (timelineChart) {
      timelineChart.data.labels = labels;
      timelineChart.data.datasets[0].data = durations;
      timelineChart.data.datasets[0].backgroundColor = colors;
      timelineChart.update(); return;
    }
    timelineChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: 'Duration (ms)', data: durations, backgroundColor: colors, borderRadius: 3 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: '#555', maxRotation: 45 }, grid: { color: '#1e2030' } },
          y: { ticks: { color: '#555' }, grid: { color: '#2a2d3a' }, title: { display: true, text: 'ms', color: '#8892b0' } }
        },
        plugins: { legend: { display: false } }
      }
    });
  }

  // ── Perf dashboard ──
  function renderPerf(data) {
    const cards = document.getElementById('perf-cards');
    const m = (data && data.metrics) || {};
    const cardDefs = [
      { label: 'Total Events', value: m.total_events ?? 0 },
      { label: 'p99 Latency', value: (m.p99_duration_ms ?? 0) + 'ms', warn: (m.p99_duration_ms ?? 0) > 40 },
      { label: 'SLA Violations', value: m.sla_violations ?? 0, danger: (m.sla_violations ?? 0) > 0 },
      { label: 'Throughput', value: m.processed ?? 0 },
    ];
    cards.innerHTML = cardDefs.map(cd =>
      '<div class="metric-card' + (cd.danger ? ' danger' : cd.warn ? ' warn' : '') + '">' +
      '<div class="value">' + cd.value + '</div><div class="label">' + cd.label + '</div></div>'
    ).join('');

    const ctx = document.getElementById('perf-chart');
    const recent = (data && data.recent) || [];
    const labels = recent.map((e, i) => e.event_id ? e.event_id.slice(0, 8) : '' + i);
    const durations = recent.map(e => e.duration_ms);

    if (perfChart) {
      perfChart.data.labels = labels;
      perfChart.data.datasets[0].data = durations;
      perfChart.update(); return;
    }
    perfChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{ label: 'Duration (ms)', data: durations, borderColor: '#7eb8ff', backgroundColor: 'rgba(126,184,255,0.1)', fill: true, tension: 0.3, pointRadius: 2 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: '#555', maxRotation: 45 }, grid: { color: '#1e2030' } },
          y: { ticks: { color: '#555' }, grid: { color: '#2a2d3a' } }
        },
        plugins: { legend: { display: false } }
      }
    });
  }

  // ── Refresh loop ──
  async function refresh() {
    if (!currentDomain) {
      dot.textContent = '● idle'; dot.style.color = '#555'; return;
    }
    dot.textContent = '● loading'; dot.style.color = '#ffb86c';

    const [graphData, intentData, timelineData, perfData] = await Promise.all([
      fetchJSON(BASE + '/world/' + currentDomain + '/viz/graph'),
      fetchJSON(BASE + '/world/' + currentDomain + '/intent'),
      fetchJSON(BASE + '/world/' + currentDomain + '/viz/timeline'),
      fetchJSON(BASE + '/world/' + currentDomain + '/viz/perf'),
    ]);

    renderGraph(graphData || { nodes: [], links: [] });
    renderRadar(intentData);
    renderTimeline(timelineData);
    renderPerf(perfData);

    dot.textContent = '● live'; dot.style.color = '#50fa7b';
  }

  loadWorlds();
  setInterval(() => { loadWorlds(); if (currentDomain) refresh(); }, 5000);
})();
<\/script>
</body>
</html>`;
