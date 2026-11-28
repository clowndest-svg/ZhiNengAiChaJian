import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.join(process.cwd(), 'data', `test-memory-tide-${process.pid}`);
fs.mkdirSync(dataDir, { recursive: true });
process.env.BIZHI_DATA_DIR = dataDir;
process.env.BIZHI_NO_BACKUP = '1';

const db = await import('../src/db.js');
const memory = await import('../src/memory.js');
const forgetting = await import('../src/forgetting.js');
const intentions = await import('../src/intentions.js');

db.initDb(path.join(dataDir, 'test.db'));

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();

function resetMemoryTables() {
  const conn = db.getDb();
  conn.exec("DELETE FROM memories; DELETE FROM messages; DELETE FROM kv WHERE key IN ('daily_digests', 'open_intentions') OR key LIKE 'memory_versions:%' OR key LIKE 'memory_superseded:%';");
}

test('last_used_at 复温：旧记忆被召回后从最近使用时刻重新开始衰减', () => {
  const now = Date.now();
  const cold = { importance: 3, use_count: 1, updated_at: ago(180), last_used_at: null };
  const warmed = { ...cold, last_used_at: ago(1) };
  assert.ok(forgetting.memoryStrength(warmed, now) > forgetting.memoryStrength(cold, now) * 3, '刚被想起过的旧记忆强度应大幅回升');
  assert.ok(forgetting.memoryRemainingHalfDays(warmed, now) > 10, '复温后剩余半衰期应重新拉长');
  assert.equal(forgetting.memoryHalfLifeDays({ importance: 3, use_count: 4 }), forgetting.memoryHalfLifeDays({ importance: 3, useCount: 4 }), '兼容数据库字段名 use_count');
});

test('月亮潮汐：近几天提过的话题会把相关旧记忆自动拉到前面，话题过去后自动退潮', () => {
  resetMemoryTables();
  const session = db.getActiveSession();
  const travel = db.addMemory({ layer: 'mid', content: '他说：「我去杭州西湖出差时喜欢住靠湖边的老酒店」', importance: 3, mergeSimilar: false });
  const unrelated = db.addMemory({ layer: 'mid', content: '他说：「他周末偶尔会在家自己煮重庆牛油火锅」', importance: 3, mergeSimilar: false });
  db.getDb().prepare('UPDATE memories SET updated_at = ?, created_at = ? WHERE id IN (?, ?)').run(ago(100), ago(100), travel.id, unrelated.id);

  // 昨天私聊提到杭州西湖出差
  const msg = db.addMessage({ sessionId: session.id, role: 'user', content: '下周要安排杭州西湖出差行程，顺便订酒店', channel: 'qq' });
  db.getDb().prepare('UPDATE messages SET created_at = ? WHERE id = ?').run(ago(1), msg.id);

  // 今天这句没提“杭州/西湖”，但潮汐仍应把出差旧记忆拉到第一位
  const block = memory.getMemoryBlock({
    query: '帮我看看带什么折叠伞合适',
    settings: { memory: { retrieveBudgetTokens: 1200, retrieveCount: 5 } },
    recordUsage: false,
  });
  assert.equal(block.mid[0]?.id, travel.id, '与近几天话题关联的旧记忆应通过潮汐排在首位');

  // 把消息推到 5 天前，应自然退潮
  db.getDb().prepare('UPDATE messages SET created_at = ? WHERE id = ?').run(ago(5), msg.id);
  const afterEbb = memory.buildTideContext();
  assert.equal(memory.tideScore(afterEbb, travel.content), 0, '超出潮汐时间窗口后应自然退潮');
});

test('潮汐隐私隔离与防误触：群聊/访客消息绝不进潮汐，模板词和虚词不触发潮汐', () => {
  resetMemoryTables();
  const session = db.getActiveSession();
  db.addMessage({ sessionId: session.id, role: 'user', content: '群友在聊冰岛极光摄影机位和三脚架', channel: 'qq-group' });
  db.addMessage({ sessionId: session.id, role: 'user', content: '访客在问冰岛极光旅游攻略', channel: 'qq-guest' });
  const tide = memory.buildTideContext();
  assert.equal(memory.tideScore(tide, '他说：「我想去冰岛看极光拍照片」'), 0, '群聊和访客消息绝不能污染主人潮汐');

  // 日常虚词与“他说：「」”模板外壳不能误触潮汐
  db.addMessage({ sessionId: session.id, role: 'user', content: '今天真的有点累哈哈，明天再看看', channel: 'web' });
  const noisyTide = memory.buildTideContext();
  assert.equal(memory.tideScore(noisyTide, '他说：「今天有点事，明天再说」'), 0, '纯虚词和模板外壳不应触发潮汐加权');
});

test('惦记事项和日记摘要也能贡献潮汐引力', () => {
  resetMemoryTables();
  intentions.addIntention({ text: '记得问他牙科复查洗牙疼不疼', reason: '他怕看牙医', dueInHours: 12 });
  const tide = memory.buildTideContext();
  assert.ok(memory.tideScore(tide, '他说：「上次去牙科洗牙复查特别紧张」') > 0, '未完成惦记应拉起关联旧记忆');
});

test('冷热分层保护铁律：核心/长期/次重要/常用/手动更正记忆永不入冷仓，低权沉底记忆移入冷仓', () => {
  resetMemoryTables();
  const core = db.addMemory({ layer: 'core', content: '核心档案永不沉底', importance: 5, mergeSimilar: false });
  const long = db.addMemory({ layer: 'long', content: '长期周记永不沉底', importance: 5, mergeSimilar: false });
  const importantMid = db.addMemory({ layer: 'mid', content: '次重要回忆重要度四也不入冷仓', importance: 4, mergeSimilar: false });
  const frequentMid = db.addMemory({ layer: 'mid', content: '常被提起的旧回忆也不入冷仓', importance: 2, mergeSimilar: false });
  const revisedMid = db.addMemory({ layer: 'mid', content: '用户亲手改过的旧记忆也不入冷仓', importance: 2, mergeSimilar: false });
  const staleLow = db.addMemory({ layer: 'mid', content: '很久以前随口提过的一次性旧键盘型号', importance: 2, mergeSimilar: false });
  const staleMid = db.addMemory({ layer: 'mid', content: '四个月前买过的一盒普通绿茶', importance: 3, mergeSimilar: false });
  const recentLow = db.addMemory({ layer: 'mid', content: '前几天刚记下的普通小事', importance: 2, mergeSimilar: false });

  // 全部标成很久以前（除了 recentLow）
  const oldIds = [core.id, long.id, importantMid.id, frequentMid.id, revisedMid.id, staleLow.id, staleMid.id];
  for (const id of oldIds) {
    db.getDb().prepare('UPDATE memories SET updated_at = ?, created_at = ? WHERE id = ?').run(ago(140), ago(140), id);
  }
  db.getDb().prepare('UPDATE memories SET use_count = 6 WHERE id = ?').run(frequentMid.id);
  const currentRevised = db.getDb().prepare('SELECT updated_at FROM memories WHERE id = ?').get(revisedMid.id);
  db.reviseMemory(revisedMid.id, '用户亲手改过的旧记忆（保留热区）', currentRevised.updated_at);
  db.getDb().prepare('UPDATE memories SET updated_at = ?, created_at = ? WHERE id = ?').run(ago(140), ago(140), revisedMid.id);
  db.getDb().prepare('UPDATE memories SET updated_at = ?, created_at = ? WHERE id = ?').run(ago(10), ago(10), recentLow.id);

  const res = db.archiveStaleMemories();
  assert.equal(res.archived, 2, `应仅归档 2 条沉底记忆，实际 ${res.archived}`);
  assert.ok(res.ids.includes(staleLow.id) && res.ids.includes(staleMid.id));

  // 热区列表不再包含沉底记忆，冷仓列表完整保留它们（绝不物理删除）
  const hotIds = new Set(db.searchableMidMemories(100).map((m) => m.id));
  const coldIds = new Set(db.searchableArchivedMidMemories(100).map((m) => m.id));
  assert.equal(hotIds.has(staleLow.id), false);
  assert.equal(hotIds.has(staleMid.id), false);
  assert.equal(coldIds.has(staleLow.id), true);
  assert.equal(coldIds.has(staleMid.id), true);
  assert.equal(hotIds.has(importantMid.id), true, '重要度>=4必须留在热区');
  assert.equal(hotIds.has(frequentMid.id), true, '常用记忆必须留在热区');
  assert.equal(hotIds.has(revisedMid.id), true, '人工更正记忆必须留在热区');
  assert.equal(hotIds.has(recentLow.id), true, '近期普通记忆留在热区');
  assert.equal(db.countArchivedMemories(), 2);
});

test('冷仓自动打捞与复活：潮汐或相关查询命中冷仓记忆后，自动上浮并复活回热区', () => {
  resetMemoryTables();
  const session = db.getActiveSession();
  const buried = db.addMemory({ layer: 'mid', content: '他说：「以前配电脑用的机械键盘青轴太吵了」', importance: 2, mergeSimilar: false });
  const hot = db.addMemory({ layer: 'mid', content: '他说：「平时喝乌龙茶不喜欢太甜」', importance: 3, mergeSimilar: false });
  db.getDb().prepare('UPDATE memories SET updated_at = ?, created_at = ? WHERE id = ?').run(ago(120), ago(120), buried.id);

  const archived = db.archiveStaleMemories();
  assert.equal(archived.archived, 1);
  assert.equal(db.countArchivedMemories(), 1);

  // 平时聊无关内容，不会捞出冷仓记忆
  const idle = memory.getMemoryBlock({
    query: '今晚吃什么',
    settings: { memory: { retrieveBudgetTokens: 1200, retrieveCount: 5 } },
    recordUsage: false,
  });
  assert.equal(idle.mid.some((m) => m.id === buried.id), false, '无关问题不应打捞冷仓记忆');

  // 近期潮汐提到了机械键盘青轴，再随口问个相关问题 -> 自动从冷仓打捞并复活回热区
  db.addMessage({ sessionId: session.id, role: 'user', content: '最近办公想换一把静音机械键盘，不要青轴', channel: 'web' });
  const revived = memory.getMemoryBlock({
    query: '预算五百左右有推荐吗',
    settings: { memory: { retrieveBudgetTokens: 1200, retrieveCount: 5 } },
    recordUsage: true,
  });
  assert.ok(revived.mid.some((m) => m.id === buried.id), '强潮汐应能从冷仓把沉底记忆打捞上来');

  const row = db.getDb().prepare('SELECT archived, use_count, last_used_at FROM memories WHERE id = ?').get(buried.id);
  assert.equal(row.archived, 0, '被打捞并使用的冷仓记忆应自动复活回热区');
  assert.equal(row.use_count, 1);
  assert.ok(row.last_used_at, '复活后应记录最新使用时间');
  assert.equal(db.countArchivedMemories(), 0);
  assert.ok(hot.id);
});

test.after(() => {
  db.closeDb();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
