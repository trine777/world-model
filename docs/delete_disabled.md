# 世界删除：软删除已启用，硬删除仍禁用

## 当前状态（2026-12-04 起）

- **软删除（归档）已启用**：`DELETE /api/v1/world/:domain`
  - 设置 `meta.status = "archived"` + `meta.archived_at`
  - 默认不出现在 `GET /api/v1/world`；`?include_archived=1` 可见
  - 数据（节点/边/图操作）完整保留
- **恢复**：`POST /api/v1/world/:domain/restore`
- **硬删除仍禁用**：等权限系统落地后再开

## 对账

归档不检查数据完整性。删除前建议先跑：

```bash
curl -s $WM/api/v1/world/<domain>/verify | jq
# ok=false 时：
curl -s -X POST $WM/api/v1/world/<domain>/repair | jq
```

verify 用 `graph_ops` 重放期望状态，报告 `missing_nodes / missing_edges /
extra_nodes / extra_edges`；repair 按最后一条 `after` 快照补回缺失项
（extra 只报告，不删除）。

## 背景

历史上 `trace_e2e` 出现过 `graph_ops=1 / world_nodes=0` 的漂移，
因此对账能力与软删除一起上线（见 `src/api/reconcile.ts`）。
