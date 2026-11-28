import { randomUUID } from 'node:crypto';
import { addEvent, kvGetJson, kvSetJson } from './db.js';
import { logger } from './logger.js';
import { agentBackendOrder, callAgentCli, callMcpSampling } from './agent-llm.js';
import { nowIso } from './util.js';

const INBOX_KEY = 'agent_inbox';
const MAX_TASKS = 50;

function escapeRe(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseAgentBridgeCommand(text, settings = {}) {
  const mode = settings?.qq?.agentBridgeMode || 'command';
  if (mode === 'off') return null;
  const raw = String(text || '').trim();
  if (!raw) return null;
  const prefix = String(settings?.qq?.agentBridgePrefix || '/agent').trim() || '/agent';
  const prefixRe = new RegExp(`^${escapeRe(prefix)}(?:[\\s:：]+([\\s\\S]+))?$`, 'i');
  const pm = raw.match(prefixRe);
  if (pm) {
    const prompt = String(pm[1] || '').trim();
    if (!prompt) return { prompt: '', empty: true, trigger: 'prefix' };
    return { prompt: prompt.slice(0, 4000), trigger: 'prefix' };
  }
  const natural = raw.match(/^(?:让|叫|通知|派|帮我叫)\s*agent\s*[：:，,\s]*([\s\S]+)$/i);
  if (natural) {
    const prompt = String(natural[1] || '').trim();
    if (prompt) return { prompt: prompt.slice(0, 4000), trigger: 'natural' };
  }
  return null;
}

function readInbox() {
  const rows = kvGetJson(INBOX_KEY, []);
  return Array.isArray(rows) ? rows.filter((item) => item && typeof item.id === 'string') : [];
}

function writeInbox(rows) {
  kvSetJson(INBOX_KEY, rows.slice(0, MAX_TASKS));
}

export function enqueueAgentTask({ prompt, source = 'qq', userId = '', receiptKey = '', mode = 'inbox' } = {}) {
  const clean = String(prompt || '').trim().slice(0, 4000);
  if (!clean) throw new Error('Agent 指令不能为空');
  const rows = readInbox();
  if (receiptKey) {
    const existing = rows.find((item) => item.receiptKey === receiptKey);
    if (existing) return existing;
  }
  const at = nowIso();
  const task = {
    id: randomUUID(),
    prompt: clean,
    source: String(source || 'qq').slice(0, 20),
    userId: String(userId || '').slice(0, 32),
    receiptKey: String(receiptKey || '').slice(0, 128),
    mode: String(mode || 'inbox').slice(0, 20),
    status: 'pending',
    reply: '',
    error: '',
    createdAt: at,
    updatedAt: at,
  };
  writeInbox([task, ...rows]);
  addEvent('agent_inbox', '收到 QQ 发给宿主 Agent 的指令', { id: task.id, preview: clean.slice(0, 80) });
  return task;
}

export function listAgentTasks({ status = 'all', limit = 20 } = {}) {
  const rows = readInbox();
  const filtered = status && status !== 'all' ? rows.filter((item) => item.status === status) : rows;
  return filtered.slice(0, Math.max(1, Math.min(50, Number(limit) || 20)));
}

export function getAgentTask(id) {
  return readInbox().find((item) => item.id === String(id || '')) || null;
}

export function updateAgentTask(id, patch = {}) {
  const rows = readInbox();
  const index = rows.findIndex((item) => item.id === String(id || ''));
  if (index < 0) return null;
  const next = { ...rows[index], ...patch, updatedAt: nowIso() };
  rows[index] = next;
  writeInbox(rows);
  return next;
}

export function completeAgentTask(id, { reply = '', error = '', status = 'replied' } = {}) {
  const current = getAgentTask(id);
  if (!current) throw new Error('Agent 指令任务不存在');
  const next = updateAgentTask(id, {
    status: status === 'failed' ? 'failed' : 'replied',
    reply: String(reply || '').slice(0, 4000),
    error: String(error || '').slice(0, 400),
  });
  addEvent('agent_inbox_done', '宿主 Agent 已处理 QQ 远程指令', { id: next.id, status: next.status });
  return next;
}

export function dismissAgentTask(id, reason = '') {
  const current = getAgentTask(id);
  if (!current) throw new Error('Agent 指令任务不存在');
  return updateAgentTask(id, { status: 'dismissed', error: String(reason || '').slice(0, 200) });
}

export function agentInboxSummary() {
  const rows = readInbox();
  const counts = { pending: 0, running: 0, replied: 0, failed: 0, dismissed: 0, total: rows.length };
  for (const row of rows) {
    if (Object.hasOwn(counts, row.status)) counts[row.status] += 1;
  }
  return { ...counts, latestPending: rows.find((row) => row.status === 'pending') || null };
}

export async function runQqAgentBridge({ prompt, settings, receiptKey = '', userId = '', sendReply = null }) {
  const mode = settings?.qq?.agentBridgeMode || 'command';
  const task = enqueueAgentTask({ prompt, source: 'qq', userId, receiptKey, mode });
  if (mode === 'inbox') {
    const notice = `已放进 Agent 收件箱（#${task.id.slice(0, 8)}），宿主 Agent 看到后就会处理并回你。`;
    if (sendReply) await sendReply(notice);
    return { task, dispatched: 'inbox', reply: notice };
  }

  const order = agentBackendOrder().filter((item) => item === 'mcp-sampling' || item === 'agent-cli');
  if (!order.length) {
    const notice = `当前宿主 Agent 未开放直连执行，任务已放进收件箱（#${task.id.slice(0, 8)}），可在 Agent 内查看并回复。`;
    if (sendReply) await sendReply(notice);
    return { task, dispatched: 'inbox', reply: notice };
  }

  updateAgentTask(task.id, { status: 'running' });
  const messages = [
    {
      role: 'system',
      content: '你是连接在 BiZhi（小知）插件上的宿主 Agent。主人通过 QQ 给你发来一条远程控制指令。请直接执行或回答需求，并输出简洁、清晰、适合手机 QQ 阅读的中文结果（不要长篇套话）。',
    },
    { role: 'user', content: task.prompt },
  ];

  for (const via of order) {
    try {
      const result = via === 'mcp-sampling'
        ? await callMcpSampling(messages, { maxTokens: 1200, temperature: 0.4, timeoutMs: 90000 })
        : await callAgentCli(messages, { timeoutMs: (settings?.model?.agentCliTimeoutSeconds || 120) * 1000 });
      const reply = String(result.content || '').trim() || '（Agent 已执行，但没有返回文本）';
      const done = completeAgentTask(task.id, { reply, status: 'replied' });
      if (sendReply) await sendReply(reply);
      return { task: done, dispatched: via, reply };
    } catch (error) {
      logger.warn('QQ 远程控制 Agent 执行失败', { via, error: error.message });
      if (error?.fallbackable && order.indexOf(via) < order.length - 1) continue;
      if (mode === 'auto') {
        const queued = updateAgentTask(task.id, { status: 'pending', error: error.message });
        const notice = `直连执行未完成（${error.message.slice(0, 60)}），已保留到 Agent 收件箱（#${task.id.slice(0, 8)}）。`;
        if (sendReply) await sendReply(notice);
        return { task: queued, dispatched: 'inbox', reply: notice };
      }
      const failed = completeAgentTask(task.id, { status: 'failed', error: error.message });
      const errText = `Agent 没执行成：${error.message.slice(0, 120)}`;
      if (sendReply) await sendReply(errText);
      return { task: failed, dispatched: 'failed', reply: errText };
    }
  }
  return { task, dispatched: 'inbox', reply: '' };
}
