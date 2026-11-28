import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ADAPTER_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = path.resolve(ADAPTER_DIR, '..', '..');
export const MCP_ENTRY = path.join(PLUGIN_ROOT, 'src', 'mcp-server.js');
export const name = 'bizhi-companion';

export function getMcpServerConfig(extraEnv = {}) {
  return {
    name: 'bizhi-companion',
    transport: 'stdio',
    command: process.execPath,
    args: [MCP_ENTRY],
    env: {
      BIZHI_AGENT_CLI: 'dsh',
      ...extraEnv,
    },
  };
}

/**
 * Cordis / DeepSeek Harness 插件入口：
 * 若上下文提供 mcp / tools 注册服务则自动挂载 bizhi-companion MCP Server。
 */
export function apply(ctx, config = {}) {
  const server = getMcpServerConfig(config?.env || {});
  if (ctx?.mcp && typeof ctx.mcp.registerServer === 'function') {
    ctx.mcp.registerServer(server.name, server);
  } else if (ctx?.logger && typeof ctx.logger.info === 'function') {
    ctx.logger.info(`[bizhi-companion] 请将 ${path.join(ADAPTER_DIR, 'cordis.patch.example.yml')} 中的 @deepseek-ai/dsh-mcp-client 节点挂载到当前 dsh profile 的 cordis.patch.yml`);
  }
  return server;
}

export default { name, apply, getMcpServerConfig, PLUGIN_ROOT, MCP_ENTRY };
