# 删除功能已禁用

## 当前状态

删除世界的功能已被**临时禁用**，等待完整的权限管控系统实现。

## 影响范围

- **禁用端点**: `DELETE /api/v1/world/:domain`
- **返回状态**: `403 FORBIDDEN`
- **错误信息**: "Delete operation is disabled. Contact administrator for access."

## 测试验证

```bash
# 尝试删除世界
curl -X DELETE http://localhost:3001/api/v1/world/test_world

# 返回
{
  "code": "FORBIDDEN",
  "message": "Delete operation is disabled. Contact administrator for access.",
  "timestamp": 1772533091569
}
```

## 其他功能正常

以下功能不受影响：

- ✅ 创建世界: `POST /world/register`
- ✅ 列出世界: `GET /world`
- ✅ 查询世界: `GET /world/:domain/graph`
- ✅ 健康检查: `GET /world/:domain/guidance`
- ✅ 自动修复: `POST /world/:domain/guidance/apply`
- ✅ 可视化: `GET /world/:domain/viz/graph`

## 后续计划

待实现完整的权限管控系统后，删除功能将重新启用，包括：

1. **认证系统** - API Key / JWT
2. **角色权限** - Viewer / Developer / Admin
3. **二次确认** - 删除操作需要确认头 `X-Confirm-Delete: {domain}`
4. **审计日志** - 记录所有删除操作
5. **告警机制** - 高危操作实时通知

## 修改文件

- `src/api/errors.ts` - 添加 `Errors.forbidden()` 方法
- `src/api/routes/world.ts` - 禁用删除端点

## 恢复方法

如需临时恢复删除功能（仅开发环境），修改 `src/api/routes/world.ts:58-62`：

```typescript
// 当前（禁用）
app.delete("/:domain", (c) => {
  throw Errors.forbidden("Delete operation is disabled. Contact administrator for access.");
});

// 恢复（无权限控制）
app.delete("/:domain", (c) => {
  const domain = c.req.param("domain");
  if (!manager.has(domain)) throw Errors.notFound("World", domain);
  manager.delete(domain);
  return c.json({ deleted: true, domain });
});
```

**警告**: 恢复后任何人都可以删除世界，仅用于开发测试。
