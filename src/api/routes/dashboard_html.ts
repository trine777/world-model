// ============================================================
// Dashboard HTML（内联页面）
// 独立文件，避免 dashboard.ts 路由逻辑被大段 HTML 淹没
// ============================================================

export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>WindborneOS — World Model Dashboard</title>
<script src="https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js"><\/script>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"><\/script>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  :root {
    --bg: #0f1117; --panel: #161822; --panel2: #1e2030;
    --border: #2a2d3a; --text: #e0e0e0; --muted: #8892b0;
    --blue: #7eb8ff; --green: #50fa7b; --orange: #ffb86c;
    --red: #ff5555; --purple: #bd93f9; --cyan: #8be9fd;
  }
  html, body { height: 100%; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'PingFang SC', sans-serif;
    background: var(--bg); color: var(--text); overflow: hidden;
  }
  header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 18px; background: #141622; border-bottom: 1px solid var(--border);
    height: 56px;
  }
  .brand { display: flex; align-items: baseline; gap: 10px; }
  .brand h1 { font-size: 17px; font-weight: 650; color: var(--blue); letter-spacing: 0.2px; }
  .brand span { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.8px; }
  .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  select, input, button {
    background: var(--panel2); color: var(--text); border: 1px solid #3a3d4a;
    padding: 6px 10px; border-radius: 6px; font-size: 12px; outline: none;
  }
  input#api-key { width: 190px; font-family: ui-monospace, Menlo, monospace; }
  button { cursor: pointer; color: var(--blue); border-color: #3a4a6a; }
  button:hover { background: #24304a; }
  #status-dot { font-size: 12px; color: #555; white-space: nowrap; }
  .kpis {
    display: grid; grid-template-columns: repeat(6, minmax(100px, 1fr));
    gap: 10px; padding: 10px 18px 0; height: 88px;
  }
  .kpi {
    background: var(--panel); border: 1px solid var(--border); border-radius: 8px;
    padding: 10px 14px; display: flex; flex-direction: column; justify-content: center;
    min-width: 0;
  }
  .kpi .v { font-size: 24px; font-weight: 750; color: var(--blue); line-height: 1.1; }
  .kpi .l { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.7px; margin-top: 3px; }
  .kpi.health .v { font-size: 26px; }
  .grid {
    display: grid; gap: 10px; padding: 10px 18px 14px;
    grid-template-columns: 1fr 1fr 1fr;
    grid-template-rows: 1.35fr 1fr;
    height: calc(100vh - 56px - 88px - 10px);
    min-height: 520px;
  }
  .panel {
    background: var(--panel); border: 1px solid var(--border); border-radius: 9px;
    padding: 12px 14px; overflow: hidden; display: flex; flex-direction: column; min-height: 0;
  }
  .panel h2 {
    font-size: 11px; font-weight: 650; color: var(--muted);
    text-transform: uppercase; letter-spacing: 0.7px; margin-bottom: 8px;
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .panel h2 .tag { color: #555; font-weight: 500; text-transform: none; letter-spacing: 0; }
  .panel-body { flex: 1; position: relative; min-height: 0; }
  .graph { grid-column: 1 / span 2; grid-row: 1; }
  .risks { grid-column: 3; grid-row: 1; }
  .radar { grid-column: 1; grid-row: 2; }
  .timeline { grid-column: 2; grid-row: 2; }
  .perf { grid-column: 3; grid-row: 2; }
  #graph-svg { width: 100%; height: 100%; cursor: grab; display: block; }
  #graph-svg:active { cursor: grabbing; }
  .node-circle { cursor: pointer; }
  .node-circle:hover { stroke: #fff; stroke-width: 2px; }
  .node-label { pointer-events: none; user-select: none; }
  .link-path { fill: none; stroke-opacity: 0.42; }
  .tooltip {
    position: absolute; background: #11131d; border: 1px solid #3a3d4a;
    padding: 8px 11px; border-radius: 7px; font-size: 11px; line-height: 1.5;
    pointer-events: none; display: none; z-index: 20; max-width: 340px;
    box-shadow: 0 8px 30px rgba(0,0,0,0.45);
  }
  .tooltip b { color: #fff; }
  .tooltip .muted { color: var(--muted); }
  .graph-legend {
    display: flex; flex-wrap: wrap; gap: 12px; padding-top: 6px;
    font-size: 10px; color: var(--muted);
  }
  .graph-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
  .health-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 4px; }
  .health-score { font-size: 42px; font-weight: 800; line-height: 1; }
  .health-label { font-size: 13px; font-weight: 650; }
  .health-summary { font-size: 11px; color: var(--muted); line-height: 1.55; margin-bottom: 10px; }
  .risk-list { overflow: auto; flex: 1; min-height: 0; padding-right: 4px; }
  .risk-item {
    border-left: 3px solid var(--red); background: #1b1d2a;
    padding: 7px 9px; border-radius: 5px; margin-bottom: 6px;
  }
  .risk-item.warn { border-left-color: var(--orange); }
  .risk-item .t { font-size: 11px; font-weight: 650; color: #f0f0f0; }
  .risk-item .d { font-size: 10px; color: var(--muted); margin-top: 2px; line-height: 1.45; }
  .next { font-size: 10px; color: var(--blue); margin-top: 8px; line-height: 1.5; }
  .metric-cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-bottom: 8px; }
  .metric-card { background: var(--panel2); border-radius: 6px; padding: 7px 9px; }
  .metric-card .v { font-size: 17px; font-weight: 700; color: var(--blue); }
  .metric-card .l { font-size: 9px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.5px; }
  .metric-card.warn .v { color: var(--orange); }
  .metric-card.danger .v { color: var(--red); }
  canvas { max-width: 100%; max-height: 100%; }
  .empty {
    position: absolute; inset: 0; display: flex; align-items: center;
    justify-content: center; color: #555; font-size: 12px; text-align: center;
    padding: 16px; pointer-events: none;
  }
  .hidden { display: none !important; }
  .scroll::-webkit-scrollbar { width: 6px; }
  .scroll::-webkit-scrollbar-thumb { background: #333a4a; border-radius: 3px; }
  @media (max-width: 1180px) {
    body { overflow: auto; }
    .kpis { grid-template-columns: repeat(3, 1fr); height: auto; }
    .grid { grid-template-columns: 1fr 1fr; grid-template-rows: auto; height: auto; }
    .graph { grid-column: 1 / -1; height: 420px; }
    .risks { grid-column: 1 / -1; grid-row: auto; height: 300px; }
    .radar, .timeline, .perf { grid-column: auto; grid-row: auto; height: 280px; }
  }
</style>
</head>
<body>
<header>
  <div class="brand">
    <h1>WindborneOS</h1><span>World Dashboard</span>
  </div>
  <div class="controls">
    <select id="world-select"><option value="">— select world —</option></select>
    <input id="api-key" type="password" placeholder="API Key" autocomplete="off" spellcheck="false">
    <button id="connect">Connect</button>
    <span id="status-dot">● idle</span>
  </div>
</header>

<div class="kpis">
  <div class="kpi health"><div class="v" id="kpi-health">--</div><div class="l" id="kpi-health-label">Health</div></div>
  <div class="kpi"><div class="v" id="kpi-critical" style="color:var(--red)">--</div><div class="l">Critical signals</div></div>
  <div class="kpi"><div class="v" id="kpi-warn" style="color:var(--orange)">--</div><div class="l">Warnings</div></div>
  <div class="kpi"><div class="v" id="kpi-nodes">--</div><div class="l">Nodes</div></div>
  <div class="kpi"><div class="v" id="kpi-edges">--</div><div class="l">Edges</div></div>
  <div class="kpi"><div class="v" id="kpi-sources">--</div><div class="l">Source docs</div></div>
</div>

<main class="grid">
  <section class="panel graph">
    <h2>World Graph <span class="tag" id="graph-tag"></span></h2>
    <div class="panel-body" id="graph-container">
      <svg id="graph-svg"></svg>
      <div class="tooltip" id="graph-tooltip"></div>
      <div class="empty hidden" id="graph-empty">No graph data</div>
    </div>
    <div class="graph-legend">
      <span><i style="background:#7eb8ff"></i>structure</span>
      <span><i style="background:#50fa7b"></i>flow</span>
      <span><i style="background:#ffb86c"></i>artifact</span>
      <span><i style="background:#bd93f9"></i>concept</span>
      <span><i style="background:#ff5555"></i>critical signal</span>
      <span><i style="background:#ffb86c"></i>warn signal</span>
    </div>
  </section>

  <section class="panel risks">
    <h2>Health &amp; Risks <span class="tag" id="risk-tag"></span></h2>
    <div class="panel-body" style="display:flex;flex-direction:column;">
      <div class="health-head">
        <span class="health-score" id="risk-score">--</span>
        <span class="health-label" id="risk-label"></span>
      </div>
      <div class="health-summary" id="risk-summary">等待数据…</div>
      <div class="risk-list scroll" id="risk-list"></div>
      <div class="next" id="risk-next"></div>
    </div>
  </section>

  <section class="panel radar">
    <h2>Intent Tensor <span class="tag" id="intent-tag"></span></h2>
    <div class="panel-body"><canvas id="radar-chart"></canvas></div>
  </section>

  <section class="panel timeline">
    <h2>Event / Graph Timeline</h2>
    <div class="panel-body">
      <canvas id="timeline-chart"></canvas>
      <div class="empty" id="timeline-empty">No events or graph operations yet</div>
    </div>
  </section>

  <section class="panel perf">
    <h2>Performance</h2>
    <div class="panel-body" style="display:flex;flex-direction:column;">
      <div class="metric-cards" id="perf-cards"></div>
      <div style="position:relative;flex:1;min-height:0;">
        <canvas id="perf-chart"></canvas>
        <div class="empty hidden" id="perf-empty">No event latency yet</div>
      </div>
    </div>
  </section>
</main>

<script>
(function() {
  'use strict';
  var BASE = '/api/v1';
  var KEY_STORAGE = 'wm_api_key';
  var sel = document.getElementById('world-select');
  var keyInput = document.getElementById('api-key');
  var dot = document.getElementById('status-dot');
  var currentDomain = '';
  var authFailed = false;
  var radarChart = null, timelineChart = null, perfChart = null;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function getKey() {
    return (keyInput.value || sessionStorage.getItem(KEY_STORAGE) || '').trim();
  }
  function setStatus(text, color) {
    dot.textContent = text;
    dot.style.color = color;
  }

  async function fetchJSON(url) {
    var headers = {};
    var key = getKey();
    if (key) headers.Authorization = 'Bearer ' + key;
    try {
      var r = await fetch(url, { headers: headers });
      if (r.status === 401) {
        authFailed = true;
        setStatus('● API key required', 'var(--red)');
        keyInput.focus();
        return null;
      }
      if (!r.ok) return null;
      authFailed = false;
      return await r.json();
    } catch (e) {
      return null;
    }
  }

  // ── worlds ──
  async function loadWorlds() {
    if (authFailed) return;
    var data = await fetchJSON(BASE + '/world');
    if (!data) return;
    var opts = data.worlds || [];
    sel.innerHTML = '<option value="">— select world —</option>';
    opts.forEach(function(w) {
      var o = document.createElement('option');
      o.value = w.domain;
      o.textContent = w.domain + '  (' + (w.node_count || 0) + '/' + (w.edge_count || 0) + ')';
      sel.appendChild(o);
    });
    if (!currentDomain && opts.length > 0) currentDomain = opts[0].domain;
    if (currentDomain && opts.some(function(w) { return w.domain === currentDomain; })) {
      sel.value = currentDomain;
    } else if (opts.length > 0) {
      currentDomain = opts[0].domain;
      sel.value = currentDomain;
    }
  }
  sel.addEventListener('change', function() {
    currentDomain = sel.value;
    authFailed = false;
    refresh();
  });

  // ── graph ──
  var EDGE_COLORS = {
    depends_on: '#ff79c6', produces: '#50fa7b', references: '#8892b0',
    evolves_from: '#bd93f9', evaluated_by: '#ffb86c', feedback_to: '#8be9fd',
    cross_ref: '#6b7280', cross_depends: '#6b7280', identity: '#444b5a'
  };
  var STRUCTURE_COLORS = {
    pipeline_stage: '#ff79c6', organ: '#50fa7b', action_nail: '#7eb8ff',
    rule: '#7eb8ff', concept: '#bd93f9', output: '#50fa7b',
    action_item: '#ffb86c', quality: '#8be9fd', label: '#ff79c6',
    module: '#50fa7b', data: '#8892b0'
  };
  function nodeColor(n) {
    if (n.type === 'signal') {
      return n.severity === 'critical' ? '#ff5555' : n.severity === 'warn' ? '#ffb86c' : '#8892b0';
    }
    if (n.type === 'flow') return '#50fa7b';
    if (n.type === 'artifact') return '#ffb86c';
    if (n.type === 'concept') return '#bd93f9';
    if (n.type === 'observation') return '#8be9fd';
    if (n.type === 'incident') return '#ff5555';
    if (n.type === 'intent_snapshot') return '#ff79c6';
    if (n.type === 'structure') {
      var st = n.structure_type;
      if (!st) {
        if (n.id.indexOf('stage_') === 0) st = 'pipeline_stage';
        else if (n.id.indexOf('organ_') === 0) st = 'organ';
        else if (n.id.indexOf('nail_') === 0) st = 'action_nail';
        else st = 'structure';
      }
      return STRUCTURE_COLORS[st] || '#7eb8ff';
    }
    return '#8892b0';
  }
  function nodeRadius(n) {
    if (n.type === 'signal') return n.severity === 'critical' ? 9 : n.severity === 'warn' ? 7 : 5;
    if (n.type === 'flow') return 7;
    if (n.type === 'artifact') return 6;
    if (n.type === 'concept') return 6;
    if (n.id.indexOf('stage_') === 0) return 14;
    if (n.id.indexOf('organ_') === 0) return 9;
    if (n.id.indexOf('nail_') === 0) return 4;
    return 5;
  }
  function bindTooltip(selection, container, tooltip) {
    selection
      .on('mouseover', function(event, d) {
        tooltip.style.display = 'block';
        var title = d.name || d.label || d.id;
        var html = '<b>' + esc(title) + '</b><br><span class="muted">' + esc(d.id) + ' · ' + esc(d.type);
        if (d.structure_type) html += ' / ' + esc(d.structure_type);
        if (d.type === 'signal') html += ' · ' + esc(d.severity);
        html += '</span>';
        if (d.description) html += '<br>' + esc(d.description);
        if (d.severity) html += '<br><span style="color:var(--orange)">severity: ' + esc(d.severity) + '</span>';
        tooltip.innerHTML = html;
      })
      .on('mousemove', function(event) {
        var rect = container.getBoundingClientRect();
        var left = event.clientX - rect.left + 12;
        var top = event.clientY - rect.top - 10;
        if (left + 340 > rect.width) left = event.clientX - rect.left - 350;
        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
      })
      .on('mouseout', function() { tooltip.style.display = 'none'; });
  }

  function renderGraph(data) {
    var empty = document.getElementById('graph-empty');
    var tag = document.getElementById('graph-tag');
    if (typeof d3 === 'undefined') {
      empty.textContent = 'D3 加载失败：请检查 CDN 网络';
      empty.classList.remove('hidden');
      return;
    }
    var svg = d3.select('#graph-svg');
    svg.selectAll('*').remove();
    if (!data || !data.nodes || !data.nodes.length) {
      empty.textContent = 'No graph data';
      empty.classList.remove('hidden');
      tag.textContent = '';
      return;
    }
    empty.classList.add('hidden');
    var isPipeline = data.nodes.some(function(n) { return n.id.indexOf('stage_') === 0; });
    tag.textContent = data.nodes.length + ' nodes · ' + (data.links || []).length + ' edges';
    if (isPipeline) renderPipelineGraph(data, svg);
    else renderForceGraph(data, svg);
  }

  function renderPipelineGraph(data, svg) {
    var container = document.getElementById('graph-container');
    var tooltip = document.getElementById('graph-tooltip');
    var w = container.clientWidth, h = container.clientHeight;
    svg.attr('viewBox', '0 0 ' + w + ' ' + h);
    var stages = data.nodes.filter(function(n) { return n.id.indexOf('stage_') === 0; });
    var organs = data.nodes.filter(function(n) { return n.id.indexOf('organ_') === 0; });
    var nails = data.nodes.filter(function(n) { return n.id.indexOf('nail_') === 0; });
    var others = data.nodes.filter(function(n) { return n.id.indexOf('stage_') !== 0 && n.id.indexOf('organ_') !== 0 && n.id.indexOf('nail_') !== 0; });

    stages.sort(function(a, b) { return ((a.meta && a.meta.order) || 0) - ((b.meta && b.meta.order) || 0); });
    var organStage = {}, nailOrgan = {};
    (data.links || []).forEach(function(l) {
      var s = typeof l.source === 'object' ? l.source.id : l.source;
      var t = typeof l.target === 'object' ? l.target.id : l.target;
      if (s.indexOf('stage_') === 0 && t.indexOf('organ_') === 0 && l.relation === 'references') organStage[t] = s;
      if (s.indexOf('organ_') === 0 && t.indexOf('nail_') === 0 && l.relation === 'produces') nailOrgan[t] = s;
    });
    var stageOrgans = {};
    stages.forEach(function(s) { stageOrgans[s.id] = []; });
    organs.forEach(function(o) {
      var sid = organStage[o.id] || (stages[0] && stages[0].id);
      if (sid && stageOrgans[sid]) stageOrgans[sid].push(o);
    });
    var organNails = {};
    organs.forEach(function(o) { organNails[o.id] = []; });
    nails.forEach(function(n) {
      var oid = nailOrgan[n.id];
      if (oid && organNails[oid]) organNails[oid].push(n);
    });

    var colW = Math.max(170, (w - 40) / Math.max(1, stages.length));
    var pos = {}, maxY = 0;
    stages.forEach(function(s, si) {
      var cx = 20 + si * colW + colW / 2;
      pos[s.id] = { x: cx, y: 28 };
      var oy = 70;
      (stageOrgans[s.id] || []).forEach(function(o) {
        oy += 18;
        pos[o.id] = { x: cx - 18, y: oy };
        (organNails[o.id] || []).forEach(function(n) {
          oy += 18;
          pos[n.id] = { x: cx + 16, y: oy };
        });
        oy += 6;
      });
      if (oy > maxY) maxY = oy;
    });
    others.forEach(function(n, i) {
      pos[n.id] = { x: 40 + (i % 12) * 55, y: maxY + 50 + Math.floor(i / 12) * 34 };
    });
    var totalH = Math.max(h, maxY + (others.length ? 110 : 80));
    var g = svg.append('g');
    var zoom = d3.zoom().scaleExtent([0.3, 3]).on('zoom', function(e) { g.attr('transform', e.transform); });
    svg.call(zoom);
    svg.call(zoom.transform, d3.zoomIdentity.translate(8, 8).scale(Math.min(1, w / (stages.length * colW + 40))));

    stages.forEach(function(s, si) {
      var x = 20 + si * colW;
      g.append('rect').attr('x', x + 2).attr('y', 2).attr('width', colW - 4).attr('height', totalH - 4)
        .attr('rx', 8).attr('fill', '#1a1d2e').attr('stroke', '#2a2d3a').attr('opacity', si % 2 === 0 ? 0.55 : 0.3);
      g.append('text').attr('x', x + colW / 2).attr('y', 18).attr('text-anchor', 'middle')
        .attr('fill', '#8892b0').attr('font-size', '10px').attr('font-weight', '600')
        .text(((s.meta && s.meta.stage) || s.id.replace('stage_', '')).replace(/_/g, ' '));
    });

    var edgeG = g.append('g');
    (data.links || []).forEach(function(l) {
      var sId = typeof l.source === 'object' ? l.source.id : l.source;
      var tId = typeof l.target === 'object' ? l.target.id : l.target;
      var a = pos[sId], b = pos[tId];
      if (!a || !b) return;
      edgeG.append('path').attr('class', 'link-path')
        .attr('d', 'M' + a.x + ',' + a.y + ' C' + (a.x + (b.x - a.x) * 0.4) + ',' + a.y + ' ' + (b.x - (b.x - a.x) * 0.4) + ',' + b.y + ' ' + b.x + ',' + b.y)
        .attr('stroke', EDGE_COLORS[l.relation] || '#3a3d4a')
        .attr('stroke-width', l.relation === 'depends_on' ? 1.4 : 1);
    });

    var nodeG = g.append('g');
    data.nodes.forEach(function(n) {
      var p = pos[n.id]; if (!p) return;
      var c = nodeG.append('circle').datum(n).attr('class', 'node-circle')
        .attr('cx', p.x).attr('cy', p.y).attr('r', nodeRadius(n))
        .attr('fill', nodeColor(n)).attr('stroke', '#0f1117').attr('stroke-width', 1.4);
      bindTooltip(c, container, tooltip);
      if (n.id.indexOf('organ_') === 0) {
        nodeG.append('text').attr('class', 'node-label').attr('x', p.x + 13).attr('y', p.y + 4)
          .attr('fill', '#c0c8e0').attr('font-size', '10px')
          .text(((n.short_label || n.name || n.id).slice(0, 18)));
      }
    });
  }

  function renderForceGraph(data, svg) {
    var container = document.getElementById('graph-container');
    var tooltip = document.getElementById('graph-tooltip');
    var w = container.clientWidth, h = container.clientHeight;
    svg.attr('viewBox', '0 0 ' + w + ' ' + h);
    var nodes = data.nodes.map(function(n) { return Object.assign({}, n); });
    var links = (data.links || []).map(function(l) { return Object.assign({}, l); });
    var g = svg.append('g');
    var zoom = d3.zoom().scaleExtent([0.2, 4]).on('zoom', function(e) { g.attr('transform', e.transform); });
    svg.call(zoom);

    var linkG = g.append('g');
    var linksSel = linkG.selectAll('line').data(links).enter().append('line')
      .attr('stroke', function(l) { return EDGE_COLORS[l.relation] || '#3a3d4a'; })
      .attr('stroke-width', function(l) { return l.relation === 'depends_on' ? 1.4 : 1; })
      .attr('stroke-opacity', 0.5);

    var nodeG = g.append('g');
    var nodesSel = nodeG.selectAll('circle').data(nodes).enter().append('circle')
      .attr('class', 'node-circle')
      .attr('r', nodeRadius)
      .attr('fill', nodeColor)
      .attr('stroke', '#0f1117').attr('stroke-width', 1.4);
    bindTooltip(nodesSel, container, tooltip);

    var labelSel = nodeG.selectAll('text').data(nodes.filter(function(n) {
      return n.type === 'signal' || n.type === 'flow' || n.type === 'concept' || n.id.indexOf('mod_') === 0;
    })).enter().append('text')
      .attr('class', 'node-label').attr('fill', '#c0c8e0').attr('font-size', '9px')
      .text(function(n) { return (n.short_label || n.name || n.id).slice(0, 18); });

    var sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(function(n) { return n.id; }).distance(function(l) { return l.relation === 'depends_on' ? 50 : 38; }).strength(0.42))
      .force('charge', d3.forceManyBody().strength(-150))
      .force('center', d3.forceCenter(w / 2, h / 2))
      .force('collide', d3.forceCollide().radius(function(n) { return nodeRadius(n) + 6; }))
      .on('tick', function() {
        linksSel.attr('x1', function(l) { return l.source.x; }).attr('y1', function(l) { return l.source.y; })
          .attr('x2', function(l) { return l.target.x; }).attr('y2', function(l) { return l.target.y; });
        nodesSel.attr('cx', function(n) { return n.x; }).attr('cy', function(n) { return n.y; });
        labelSel.attr('x', function(n) { return n.x + nodeRadius(n) + 3; }).attr('y', function(n) { return n.y + 3; });
      });
    nodesSel.call(d3.drag()
      .on('start', function(e, n) { if (!e.active) sim.alphaTarget(0.25).restart(); n.fx = n.x; n.fy = n.y; })
      .on('drag', function(e, n) { n.fx = e.x; n.fy = e.y; })
      .on('end', function(e, n) { if (!e.active) sim.alphaTarget(0); n.fx = null; n.fy = null; }));
  }

  // ── intent radar ──
  function renderRadar(intent) {
    if (typeof Chart === 'undefined') return;
    var dims = ['stability', 'exploration', 'completeness', 'coherence', 'expression', 'expansion', 'importance'];
    var values = dims.map(function(d) { return intent && typeof intent[d] === 'number' ? intent[d] : 0; });
    document.getElementById('intent-tag').textContent = intent ? ('source=' + (intent.source || '?') + ' · conf=' + (intent.confidence == null ? '?' : intent.confidence)) : '';
    if (radarChart) {
      radarChart.data.datasets[0].data = values;
      radarChart.update();
      return;
    }
    radarChart = new Chart(document.getElementById('radar-chart'), {
      type: 'radar',
      data: {
        labels: dims.map(function(d) { return d.charAt(0).toUpperCase() + d.slice(1); }),
        datasets: [{ label: 'Intent', data: values, backgroundColor: 'rgba(126,184,255,0.18)', borderColor: '#7eb8ff', pointBackgroundColor: '#7eb8ff', borderWidth: 2, pointRadius: 2 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { r: { min: 0, max: 1, ticks: { stepSize: 0.25, color: '#555', backdropColor: 'transparent' }, grid: { color: '#2a2d3a' }, angleLines: { color: '#2a2d3a' }, pointLabels: { color: '#8892b0', font: { size: 10 } } } },
        plugins: { legend: { display: false } }
      }
    });
  }

  // ── timeline ──
  function renderTimeline(data) {
    var entries = (data && data.entries) || [];
    var empty = document.getElementById('timeline-empty');
    if (!entries.length) {
      empty.classList.remove('hidden');
      if (timelineChart) { timelineChart.destroy(); timelineChart = null; }
      return;
    }
    empty.classList.add('hidden');
    if (typeof Chart === 'undefined') return;
    var labels = entries.map(function(e) {
      var t = e.type || 'event';
      var target = e.target_id ? (' · ' + String(e.target_id).slice(0, 14)) : '';
      return t + target;
    });
    var durations = entries.map(function(e) { return e.duration_ms || 0; });
    var colors = entries.map(function(e) {
      return e.status === 'processed' ? '#50fa7b' : e.status === 'rejected' || e.status === 'violated' ? '#ff5555' : '#ffb86c';
    });
    if (timelineChart) {
      timelineChart.data.labels = labels;
      timelineChart.data.datasets[0].data = durations;
      timelineChart.data.datasets[0].backgroundColor = colors;
      timelineChart.update();
      return;
    }
    timelineChart = new Chart(document.getElementById('timeline-chart'), {
      type: 'bar',
      data: { labels: labels, datasets: [{ label: 'Duration (ms)', data: durations, backgroundColor: colors, borderRadius: 3 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: '#666', maxRotation: 60, font: { size: 8 } }, grid: { color: '#1e2030' } },
          y: { ticks: { color: '#666', font: { size: 9 } }, grid: { color: '#2a2d3a' }, title: { display: true, text: 'ms', color: '#8892b0', font: { size: 9 } } }
        },
        plugins: { legend: { display: false } }
      }
    });
  }

  // ── performance ──
  function renderPerf(data) {
    var m = (data && data.metrics) || {};
    var cards = [
      { label: 'Total Events', value: m.total_events || 0 },
      { label: 'p99 Latency', value: (m.p99_duration_ms || 0) + 'ms', warn: (m.p99_duration_ms || 0) > 40 },
      { label: 'SLA Violations', value: m.sla_violations || 0, danger: (m.sla_violations || 0) > 0 },
      { label: 'Processed', value: m.processed || 0 }
    ];
    document.getElementById('perf-cards').innerHTML = cards.map(function(c) {
      return '<div class="metric-card' + (c.danger ? ' danger' : c.warn ? ' warn' : '') + '"><div class="v">' + esc(c.value) + '</div><div class="l">' + esc(c.label) + '</div></div>';
    }).join('');

    var recent = (data && data.recent) || [];
    var empty = document.getElementById('perf-empty');
    if (!recent.length) {
      empty.classList.remove('hidden');
      if (perfChart) { perfChart.destroy(); perfChart = null; }
      return;
    }
    empty.classList.add('hidden');
    if (typeof Chart === 'undefined') return;
    var labels = recent.map(function(e, i) { return (e.event_id || ('e' + i)).slice(0, 8); });
    var durations = recent.map(function(e) { return e.duration_ms || 0; });
    if (perfChart) {
      perfChart.data.labels = labels;
      perfChart.data.datasets[0].data = durations;
      perfChart.update();
      return;
    }
    perfChart = new Chart(document.getElementById('perf-chart'), {
      type: 'line',
      data: { labels: labels, datasets: [{ label: 'Duration (ms)', data: durations, borderColor: '#7eb8ff', backgroundColor: 'rgba(126,184,255,0.1)', fill: true, tension: 0.3, pointRadius: 2 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: '#666', font: { size: 8 }, maxRotation: 45 }, grid: { color: '#1e2030' } },
          y: { ticks: { color: '#666', font: { size: 9 } }, grid: { color: '#2a2d3a' } }
        },
        plugins: { legend: { display: false } }
      }
    });
  }

  // ── health / risks ──
  function renderOverview(data) {
    var h = (data && data.health) || { score: 0, label: '?', summary: '无数据' };
    var score = h.score;
    var color = score >= 80 ? 'var(--green)' : score >= 50 ? 'var(--orange)' : 'var(--red)';
    document.getElementById('kpi-health').textContent = score;
    document.getElementById('kpi-health').style.color = color;
    document.getElementById('kpi-health-label').textContent = 'Health · ' + (h.label || '?');
    document.getElementById('risk-score').textContent = score;
    document.getElementById('risk-score').style.color = color;
    document.getElementById('risk-label').textContent = h.label || '';
    document.getElementById('risk-label').style.color = color;
    document.getElementById('risk-summary').textContent = h.summary || '';

    var stats = (data && data.signals && data.signals.stats) || { critical: 0, warn: 0, info: 0 };
    document.getElementById('kpi-critical').textContent = stats.critical;
    document.getElementById('kpi-warn').textContent = stats.warn;
    document.getElementById('kpi-nodes').textContent = (data && data.node_count) || 0;
    document.getElementById('kpi-edges').textContent = (data && data.edge_count) || 0;
    document.getElementById('kpi-sources').textContent = (data && data.source_count) || 0;
    document.getElementById('risk-tag').textContent = stats.critical + ' critical · ' + stats.warn + ' warn';

    var items = ((data && data.signals && data.signals.items) || []).filter(function(s) { return s.severity === 'critical'; }).slice(0, 8);
    var list = document.getElementById('risk-list');
    if (!items.length) {
      list.innerHTML = '<div class="empty" style="position:static;color:#555;font-size:11px;">无 critical signal</div>';
    } else {
      list.innerHTML = items.map(function(s) {
        var desc = String(s.description || '');
        if (desc.length > 130) desc = desc.slice(0, 130) + '…';
        return '<div class="risk-item"><div class="t">' + esc(s.name || s.id) + '</div><div class="d">' + esc(desc) + '</div></div>';
      }).join('');
    }
    document.getElementById('risk-next').textContent = (data && data.next_iteration) || '';
  }

  // ── refresh ──
  async function refresh() {
    if (!currentDomain) {
      setStatus('● idle', '#555');
      return;
    }
    if (authFailed) return;
    setStatus('● loading', 'var(--orange)');
    var domain = encodeURIComponent(currentDomain);
    var results = await Promise.all([
      fetchJSON(BASE + '/world/' + domain + '/viz/graph'),
      fetchJSON(BASE + '/world/' + domain + '/intent'),
      fetchJSON(BASE + '/world/' + domain + '/viz/timeline?limit=60'),
      fetchJSON(BASE + '/world/' + domain + '/viz/perf'),
      fetchJSON(BASE + '/world/' + domain + '/viz/overview')
    ]);
    if (authFailed) {
      setStatus('● API key required', 'var(--red)');
      return;
    }
    renderGraph(results[0] || { nodes: [], links: [] });
    renderRadar(results[1]);
    renderTimeline(results[2]);
    renderPerf(results[3]);
    renderOverview(results[4]);
    setStatus('● live', 'var(--green)');
  }

  async function tick() {
    await loadWorlds();
    if (currentDomain) await refresh();
  }

  // ── init ──
  var savedKey = sessionStorage.getItem(KEY_STORAGE) || '';
  if (savedKey) keyInput.value = savedKey;
  document.getElementById('connect').addEventListener('click', function() {
    var key = keyInput.value.trim();
    if (key) sessionStorage.setItem(KEY_STORAGE, key);
    else sessionStorage.removeItem(KEY_STORAGE);
    authFailed = false;
    tick();
  });
  keyInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') document.getElementById('connect').click();
  });

  tick();
  setInterval(tick, 10000);
})();
<\/script>
</body>
</html>`;
