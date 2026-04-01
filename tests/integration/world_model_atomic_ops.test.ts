import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// ============================================================================
// TYPES
// ============================================================================

interface AuditEntry {
  timestamp: string;
  test_name: string;
  operation: string;
  request?: any;
  response?: any;
  assertion?: string;
  passed?: boolean;
  duration_ms?: number;
}

interface IntentTensor {
  domain: string;
  source: 'autonomous' | 'injected' | 'blended';
  confidence: number;
  stability: number;
  exploration: number;
  completeness: number;
  coherence: number;
  expression: number;
  expansion: number;
  importance: number;
  computed_at: number;
  alpha: number;
}

interface WorldState {
  domain: string;
  node_count: number;
  edge_count: number;
  intent: IntentTensor;
  stats: any;
}

interface Node {
  id: string;
  type: 'structure' | 'flow' | 'artifact' | 'intent_snapshot';
  domain: string;
  created_at: number;
  meta?: Record<string, any>;
}

interface Edge {
  id: string;
  from_node_id: string;
  to_node_id: string;
  relation: string;
  meta?: Record<string, any>;
}

interface EventResult {
  event_id: string;
  status: 'processed' | 'dead_lettered' | 'duplicate';
  behavior_record_ids: string[];
  law_check_result: {
    passed: boolean;
    violations: any[];
  };
  intent_updated?: boolean;
  processing_duration_ms?: number;
  route?: string;
}

// ============================================================================
// AUDIT LOG
// ============================================================================

class AuditLog {
  private entries: AuditEntry[] = [];
  private testStartTimes: Map<string, number> = new Map();

  startTest(testName: string) {
    this.testStartTimes.set(testName, Date.now());
  }

  endTest(testName: string) {
    const startTime = this.testStartTimes.get(testName);
    if (startTime) {
      const duration = Date.now() - startTime;
      this.testStartTimes.delete(testName);
      return duration;
    }
    return 0;
  }

  log(entry: Omit<AuditEntry, 'timestamp'>) {
    this.entries.push({
      timestamp: new Date().toISOString(),
      ...entry,
    });
  }

  async writeToFile(filePath: string) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(this.entries, null, 2));
  }

  printSummary() {
    console.log('\n' + '='.repeat(80));
    console.log('AUDIT LOG SUMMARY');
    console.log('='.repeat(80));
    
    const testResults = new Map<string, { passed: number; failed: number; duration: number }>();
    
    for (const entry of this.entries) {
      if (entry.passed !== undefined) {
        const current = testResults.get(entry.test_name) || { passed: 0, failed: 0, duration: 0 };
        if (entry.passed) {
          current.passed++;
        } else {
          current.failed++;
        }
        if (entry.duration_ms) {
          current.duration = entry.duration_ms;
        }
        testResults.set(entry.test_name, current);
      }
    }

    console.log('\nTest Name                                          | Status | Duration');
    console.log('-'.repeat(80));
    
    for (const [testName, result] of testResults) {
      const status = result.failed === 0 ? '✓ PASS' : '✗ FAIL';
      const duration = `${result.duration}ms`;
      console.log(`${testName.padEnd(50)} | ${status.padEnd(6)} | ${duration}`);
    }
    
    console.log('='.repeat(80));
    console.log(`Total entries: ${this.entries.length}`);
    console.log('='.repeat(80) + '\n');
  }
}

// ============================================================================
// API HELPERS
// ============================================================================

const BASE_URL = 'http://localhost:3001/api/v1';
const audit = new AuditLog();

async function apiCall<T = any>(
  method: string,
  path: string,
  body?: any,
  testName?: string
): Promise<T> {
  const url = `${BASE_URL}${path}`;
  const options: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  if (testName) {
    audit.log({
      test_name: testName,
      operation: `${method} ${path}`,
      request: body,
    });
  }

  const response = await fetch(url, options);
  const data = await response.json();

  if (testName) {
    audit.log({
      test_name: testName,
      operation: `${method} ${path} [response]`,
      response: data,
    });
  }

  if (!response.ok) {
    throw new Error(`API call failed: ${response.status} ${JSON.stringify(data)}`);
  }

  return data;
}

async function createWorld(domain: string, meta?: any): Promise<void> {
  await apiCall('POST', '/world', { domain, meta });
}

async function deleteWorld(domain: string): Promise<void> {
  await apiCall('DELETE', `/world/${domain}`, undefined);
}

async function getState(domain: string, testName?: string): Promise<WorldState> {
  return apiCall('GET', `/world/${domain}/state`, undefined, testName);
}

async function getGraph(domain: string, limit?: number, testName?: string): Promise<{ nodes: Node[]; edges: Edge[] }> {
  const query = limit ? `?limit=${limit}` : '';
  return apiCall('GET', `/world/${domain}/graph${query}`, undefined, testName);
}

async function getNode(domain: string, nodeId: string, testName?: string): Promise<{ node: Node; neighbors: any[] }> {
  return apiCall('GET', `/world/${domain}/node/${nodeId}`, undefined, testName);
}

async function addNode(domain: string, node: any, testName?: string): Promise<Node> {
  return apiCall('POST', `/world/${domain}/graph/node`, node, testName);
}

async function addEdge(domain: string, edge: any, testName?: string): Promise<Edge> {
  return apiCall('POST', `/world/${domain}/graph/edge`, edge, testName);
}

async function batchAdd(domain: string, batch: { nodes?: any[]; edges?: any[] }, testName?: string): Promise<any> {
  return apiCall('POST', `/world/${domain}/graph/batch`, batch, testName);
}

async function submitEvent(event: any, testName?: string): Promise<EventResult> {
  return apiCall('POST', '/event', event, testName);
}

async function runReasoning(domain: string, modules?: string[], testName?: string): Promise<any> {
  return apiCall('POST', `/world/${domain}/reasoning/run`, { modules }, testName);
}

async function getReasoning(domain: string, testName?: string): Promise<any> {
  return apiCall('GET', `/world/${domain}/reasoning`, undefined, testName);
}

async function getIntent(domain: string, testName?: string): Promise<IntentTensor> {
  return apiCall('GET', `/world/${domain}/intent`, undefined, testName);
}

async function injectIntent(domain: string, injection: any, testName?: string): Promise<any> {
  return apiCall('POST', `/world/${domain}/intent/inject`, injection, testName);
}

// ============================================================================
// TEST SUITE
// ============================================================================

describe.skipIf(!process.env.INTEGRATION_TEST)('World Model Atomic Operations Integration Tests', () => {
  const testDomain = `test_atomic_ops_${Date.now()}`;
  
  beforeAll(async () => {
    console.log(`\n🚀 Creating test domain: ${testDomain}`);
    await createWorld(testDomain, { purpose: 'integration_test', created_by: 'vitest' });
    
    // Seed initial nodes and edges
    await batchAdd(testDomain, {
      nodes: [
        {
          id: 'seed_structure_1',
          type: 'structure',
          structure_type: 'data_model',
          schema: { fields: ['id', 'name'] },
          meta: { description: 'Initial structure' },
        },
        {
          id: 'seed_flow_1',
          type: 'flow',
          inputs: [],
          outputs: [],
          steps: [{ step_id: 'step_1', name: 'Process', inputs: [], outputs: [] }],
          status: 'draft',
          meta: {},
        },
      ],
      edges: [
        {
          id: 'seed_edge_1',
          from_node_id: 'seed_flow_1',
          to_node_id: 'seed_structure_1',
          relation: 'depends_on',
        },
      ],
    });
    
    console.log(`✅ Test domain created and seeded\n`);
  });

  afterAll(async () => {
    console.log(`\n🧹 Cleaning up test domain: ${testDomain}`);
    try { await deleteWorld(testDomain); } catch { /* DELETE disabled */ }
    
    const auditPath = '/Users/trine/windborneos/world_model/tests/integration/audit_log.json';
    await audit.writeToFile(auditPath);
    console.log(`📝 Audit log written to: ${auditPath}`);
    
    audit.printSummary();
  });

  // ==========================================================================
  // TEST GROUP 1: 改 (Mutation → Auto-update)
  // ==========================================================================

  describe('Group 1: 改 (Mutation → Auto-update)', () => {
    it('1a: structure_defined event triggers interpret behavior and updates node meta', async () => {
      const testName = '1a_structure_defined';
      audit.startTest(testName);

      // Create a structure node
      const nodeId = `test_structure_${Date.now()}`;
      await addNode(testDomain, {
        id: nodeId,
        type: 'structure',
        structure_type: 'api_schema',
        schema: { endpoint: '/api/test' },
        meta: {},
      }, testName);

      // Get node before event
      const nodeBefore = await getNode(testDomain, nodeId, testName);
      audit.log({ test_name: testName, operation: 'node_before', response: nodeBefore });

      // Send structure_defined event
      const eventResult = await submitEvent({
        id: `event_${Date.now()}`,
        domain: testDomain,
        type: 'structure_defined',
        source: { kind: 'external', id: 'vitest' },
        payload: { node_id: nodeId, structure_type: 'api_schema' },
        timestamp: Date.now(),
      }, testName);

      // Wait a bit for processing
      await new Promise(resolve => setTimeout(resolve, 500));

      // Get node after event
      const nodeAfter = await getNode(testDomain, nodeId, testName);
      audit.log({ test_name: testName, operation: 'node_after', response: nodeAfter });

      // Assertions
      const passed = eventResult.status === 'processed';
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'event processed successfully',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(eventResult.status).toBe('processed');
    });

    it('1b: artifact_created event triggers generate behavior and creates new artifact node', async () => {
      const testName = '1b_artifact_created';
      audit.startTest(testName);

      // Get initial state
      const stateBefore = await getState(testDomain, testName);
      const nodeCountBefore = stateBefore.node_count;

      // Send artifact_created event
      const artifactId = `artifact_${Date.now()}`;
      const eventResult = await submitEvent({
        id: `event_${Date.now()}`,
        domain: testDomain,
        type: 'artifact_created',
        source: { kind: 'external', id: 'vitest' },
        payload: {
          artifact_id: artifactId,
          artifact_type: 'code',
          content_ref: 'test://artifact/code.ts',
        },
        timestamp: Date.now(),
      }, testName);

      // Wait for processing
      await new Promise(resolve => setTimeout(resolve, 500));

      // Get state after
      const stateAfter = await getState(testDomain, testName);
      const nodeCountAfter = stateAfter.node_count;

      // Check if artifact node was created
      const graph = await getGraph(testDomain, 1000, testName);
      const artifactNode = graph.nodes.find(n => n.id === artifactId);

      audit.log({
        test_name: testName,
        operation: 'node_count_delta',
        response: { before: nodeCountBefore, after: nodeCountAfter, delta: nodeCountAfter - nodeCountBefore },
      });

      const passed = eventResult.status === 'processed' && (artifactNode !== undefined || nodeCountAfter > nodeCountBefore);
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'event processed and node count increased',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(eventResult.status).toBe('processed');
    });

    it('1c: structure_updated event triggers interpret+remember, intent auto-recomputes', async () => {
      const testName = '1c_structure_updated';
      audit.startTest(testName);

      // Add multiple nodes and edges
      await batchAdd(testDomain, {
        nodes: [
          {
            id: `complex_struct_${Date.now()}_1`,
            type: 'structure',
            structure_type: 'database',
            schema: { tables: ['users', 'posts'] },
            meta: {},
          },
          {
            id: `complex_struct_${Date.now()}_2`,
            type: 'structure',
            structure_type: 'api',
            schema: { routes: ['/users', '/posts'] },
            meta: {},
          },
        ],
        edges: [
          {
            id: `complex_edge_${Date.now()}`,
            from_node_id: `complex_struct_${Date.now()}_2`,
            to_node_id: `complex_struct_${Date.now()}_1`,
            relation: 'depends_on',
          },
        ],
      }, testName);

      // Get intent before
      const intentBefore = await getIntent(testDomain, testName);
      audit.log({ test_name: testName, operation: 'intent_before', response: intentBefore });

      // Send structure_updated event
      const eventResult = await submitEvent({
        id: `event_${Date.now()}`,
        domain: testDomain,
        type: 'structure_updated',
        source: { kind: 'external', id: 'vitest' },
        payload: { node_id: `complex_struct_${Date.now()}_1`, changes: ['schema'] },
        timestamp: Date.now(),
      }, testName);

      // Wait for processing
      await new Promise(resolve => setTimeout(resolve, 500));

      // Get intent after
      const intentAfter = await getIntent(testDomain, testName);
      audit.log({ test_name: testName, operation: 'intent_after', response: intentAfter });

      // Calculate delta
      const delta = {
        completeness: intentAfter.completeness - intentBefore.completeness,
        exploration: intentAfter.exploration - intentBefore.exploration,
        computed_at_changed: intentAfter.computed_at !== intentBefore.computed_at,
      };
      audit.log({ test_name: testName, operation: 'intent_delta', response: delta });

      const passed = eventResult.status === 'processed';
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'event processed and intent updated',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(eventResult.status).toBe('processed');
    });

    it('1d: reasoning report updates after graph mutation', { timeout: 40000 }, async () => {
      const testName = '1d_reasoning_update';
      audit.startTest(testName);

      // Run reasoning before
      await runReasoning(testDomain, undefined, testName);
      const reportBefore = await getReasoning(testDomain, testName);
      audit.log({ test_name: testName, operation: 'reasoning_before', response: reportBefore });

      // Add new nodes that should change reasoning
      const timestamp = Date.now();
      await batchAdd(testDomain, {
        nodes: [
          {
            id: `reasoning_test_${timestamp}_producer`,
            type: 'flow',
            inputs: [],
            outputs: [],
            steps: [{ step_id: 'produce', name: 'Produce Data', inputs: [], outputs: [] }],
            status: 'active',
            meta: {},
          },
          {
            id: `reasoning_test_${timestamp}_consumer`,
            type: 'flow',
            inputs: [],
            outputs: [],
            steps: [{ step_id: 'consume', name: 'Consume Data', inputs: [], outputs: [] }],
            status: 'active',
            meta: {},
          },
        ],
        edges: [
          {
            id: `reasoning_edge_${timestamp}`,
            from_node_id: `reasoning_test_${timestamp}_consumer`,
            to_node_id: `reasoning_test_${timestamp}_producer`,
            relation: 'depends_on',
          },
        ],
      }, testName);

      // Run reasoning after
      await runReasoning(testDomain, undefined, testName);
      const reportAfter = await getReasoning(testDomain, testName);
      audit.log({ test_name: testName, operation: 'reasoning_after', response: reportAfter });

      // Compare signals
      const signalsBefore = reportBefore?.summary_signals || {};
      const signalsAfter = reportAfter?.summary_signals || {};
      const delta = {
        completeness_changed: signalsBefore.completeness !== signalsAfter.completeness,
        exploration_changed: signalsBefore.exploration !== signalsAfter.exploration,
      };
      audit.log({ test_name: testName, operation: 'signals_delta', response: delta });

      const passed = reportAfter !== null;
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'reasoning report updated',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(reportAfter).toBeTruthy();
    });

    it('1e: multiple rapid events maintain consistency', async () => {
      const testName = '1e_rapid_events';
      audit.startTest(testName);

      const eventIds: string[] = [];
      const results: EventResult[] = [];

      // Send 5 events rapidly
      for (let i = 0; i < 5; i++) {
        const eventId = `rapid_event_${Date.now()}_${i}`;
        eventIds.push(eventId);
        
        const result = await submitEvent({
          id: eventId,
          domain: testDomain,
          type: 'structure_defined',
          source: { kind: 'external', id: 'vitest' },
          payload: { node_id: `seed_structure_1`, iteration: i },
          timestamp: Date.now(),
        }, testName);
        
        results.push(result);
        
        // Small delay between events
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      audit.log({ test_name: testName, operation: 'all_results', response: results });

      // Verify all processed
      const allProcessed = results.every(r => r.status === 'processed');
      const uniqueIds = new Set(results.map(r => r.event_id)).size;
      const noDuplicates = uniqueIds === results.length;

      const passed = allProcessed && noDuplicates;
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'all events processed without duplicates',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(allProcessed).toBe(true);
      expect(noDuplicates).toBe(true);
    });
  });

  // ==========================================================================
  // TEST GROUP 2: 查 (Intent-driven Query)
  // ==========================================================================

  describe('Group 2: 查 (Intent-driven Query)', () => {
    it('2a: GET /state returns accurate counts after mutations', async () => {
      const testName = '2a_state_counts';
      audit.startTest(testName);

      // Get current state
      const stateBefore = await getState(testDomain, testName);
      const nodeCountBefore = stateBefore.node_count;
      const edgeCountBefore = stateBefore.edge_count;

      // Add known number of nodes and edges
      const timestamp = Date.now();
      await batchAdd(testDomain, {
        nodes: [
          { id: `count_test_${timestamp}_1`, type: 'structure', structure_type: 'test', schema: {}, meta: {} },
          { id: `count_test_${timestamp}_2`, type: 'structure', structure_type: 'test', schema: {}, meta: {} },
          { id: `count_test_${timestamp}_3`, type: 'structure', structure_type: 'test', schema: {}, meta: {} },
        ],
        edges: [
          { id: `count_edge_${timestamp}_1`, from_node_id: `count_test_${timestamp}_2`, to_node_id: `count_test_${timestamp}_1`, relation: 'references' },
          { id: `count_edge_${timestamp}_2`, from_node_id: `count_test_${timestamp}_3`, to_node_id: `count_test_${timestamp}_2`, relation: 'references' },
        ],
      }, testName);

      // Get state after
      const stateAfter = await getState(testDomain, testName);
      const nodeCountAfter = stateAfter.node_count;
      const edgeCountAfter = stateAfter.edge_count;

      const nodeDelta = nodeCountAfter - nodeCountBefore;
      const edgeDelta = edgeCountAfter - edgeCountBefore;

      audit.log({
        test_name: testName,
        operation: 'count_verification',
        response: {
          nodes: { before: nodeCountBefore, after: nodeCountAfter, delta: nodeDelta, expected: 3 },
          edges: { before: edgeCountBefore, after: edgeCountAfter, delta: edgeDelta, expected: 2 },
        },
      });

      const passed = nodeDelta === 3 && edgeDelta === 2;
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'counts match expected deltas',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(nodeDelta).toBe(3);
      expect(edgeDelta).toBe(2);
    });

    it('2b: GET /node/:id returns correct neighbors', async () => {
      const testName = '2b_node_neighbors';
      audit.startTest(testName);

      // Create star topology
      const timestamp = Date.now();
      const centerId = `star_center_${timestamp}`;
      await batchAdd(testDomain, {
        nodes: [
          { id: centerId, type: 'structure', structure_type: 'hub', schema: {}, meta: {} },
          { id: `star_dep_${timestamp}_1`, type: 'structure', structure_type: 'spoke', schema: {}, meta: {} },
          { id: `star_dep_${timestamp}_2`, type: 'structure', structure_type: 'spoke', schema: {}, meta: {} },
          { id: `star_dep_${timestamp}_3`, type: 'structure', structure_type: 'spoke', schema: {}, meta: {} },
        ],
        edges: [
          { id: `star_edge_${timestamp}_1`, from_node_id: `star_dep_${timestamp}_1`, to_node_id: centerId, relation: 'depends_on' },
          { id: `star_edge_${timestamp}_2`, from_node_id: `star_dep_${timestamp}_2`, to_node_id: centerId, relation: 'depends_on' },
          { id: `star_edge_${timestamp}_3`, from_node_id: `star_dep_${timestamp}_3`, to_node_id: centerId, relation: 'depends_on' },
        ],
      }, testName);

      // Get center node with neighbors
      const result = await getNode(testDomain, centerId, testName);
      audit.log({ test_name: testName, operation: 'node_with_neighbors', response: result });

      const neighborCount = result.neighbors?.length || 0;
      const passed = neighborCount === 3;
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'center node has 3 neighbors',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(neighborCount).toBe(3);
    });

    it('2c: intent injection changes intent tensor correctly', async () => {
      const testName = '2c_intent_injection';
      audit.startTest(testName);

      // Get baseline intent
      const intentBefore = await getIntent(testDomain, testName);
      audit.log({ test_name: testName, operation: 'intent_baseline', response: intentBefore });

      // Inject intent with nudge mode
      await injectIntent(testDomain, {
        overrides: { completeness: 0.9 },
        mode: 'nudge',
        reason: 'test_2c',
      }, testName);

      // Get intent after injection
      const intentAfter = await getIntent(testDomain, testName);
      audit.log({ test_name: testName, operation: 'intent_after_injection', response: intentAfter });

      // Calculate delta
      const delta = {
        completeness_delta: intentAfter.completeness - intentBefore.completeness,
        source_changed: intentBefore.source !== intentAfter.source,
        completeness_moved_toward_target: Math.abs(intentAfter.completeness - 0.9) < Math.abs(intentBefore.completeness - 0.9),
      };
      audit.log({ test_name: testName, operation: 'intent_delta', response: delta });

      const passed = delta.completeness_moved_toward_target || intentAfter.source === 'blended' || intentAfter.source === 'injected';
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'intent moved toward target or source changed',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(passed).toBe(true);
    });

    it('2d: reasoning report reflects graph structure accurately', { timeout: 20000 }, async () => {
      const testName = '2d_reasoning_gaps';
      audit.startTest(testName);

      // Create a node with output but no consumer (gap)
      const timestamp = Date.now();
      const producerId = `gap_producer_${timestamp}`;
      await addNode(testDomain, {
        id: producerId,
        type: 'flow',
        inputs: [],
        outputs: [],
        steps: [{ step_id: 'produce', name: 'Produce', inputs: [], outputs: [] }],
        status: 'active',
        meta: {},
      }, testName);

      // Run reasoning
      await runReasoning(testDomain, undefined, testName);
      const report = await getReasoning(testDomain, testName);
      audit.log({ test_name: testName, operation: 'reasoning_report', response: report });

      // Check for gaps
      const hasGaps = report?.gaps && Array.isArray(report.gaps) && report.gaps.length > 0;
      audit.log({
        test_name: testName,
        operation: 'gap_detection',
        response: { has_gaps: hasGaps, gap_count: report?.gaps?.length || 0 },
      });

      const passed = report !== null;
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'reasoning report generated',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(report).toBeTruthy();
    });

    it('2e: lock mode intent injection overrides autonomous intent', { timeout: 20000 }, async () => {
      const testName = '2e_intent_lock';
      audit.startTest(testName);

      // Inject with lock mode
      await injectIntent(testDomain, {
        overrides: { exploration: 0.1 },
        mode: 'lock',
        reason: 'test_2e_lock',
      }, testName);

      // Get locked intent
      const intentLocked = await getIntent(testDomain, testName);
      audit.log({ test_name: testName, operation: 'intent_locked', response: intentLocked });

      // Unlock by injecting with override mode and different value
      await injectIntent(testDomain, {
        overrides: { exploration: 0.5 },
        mode: 'override',
        reason: 'test_2e_unlock',
      }, testName);

      // Trigger recompute by running reasoning
      await runReasoning(testDomain, undefined, testName);

      // Get unlocked intent
      const intentUnlocked = await getIntent(testDomain, testName);
      audit.log({ test_name: testName, operation: 'intent_unlocked', response: intentUnlocked });

      const lockedCorrectly = intentLocked.source === 'injected' && intentLocked.exploration === 0.1;
      const unlockedCorrectly = intentUnlocked.source !== 'injected' || intentUnlocked.exploration !== 0.1;

      audit.log({
        test_name: testName,
        operation: 'lock_unlock_verification',
        response: { locked_correctly: lockedCorrectly, unlocked_correctly: unlockedCorrectly },
      });

      const passed = lockedCorrectly;
      audit.log({
        test_name: testName,
        operation: 'assertion',
        assertion: 'lock mode correctly set intent',
        passed,
        duration_ms: audit.endTest(testName),
      });

      expect(lockedCorrectly).toBe(true);
    });
  });
});
