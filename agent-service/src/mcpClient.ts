import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { config } from './config';

export interface McpToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface McpToolExecutor {
  listTools(): Promise<McpToolDefinition[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<string>;
}

export class HttpMcpClient implements McpToolExecutor {
  private client: Client | null = null;

  async connect(): Promise<void> {
    if (this.client) return;
    const transport = new SSEClientTransport(new URL(config.mcpServerUrl));
    const client = new Client(
      { name: 'agent-service-client', version: '1.0.0' },
      { capabilities: {} }
    );
    await client.connect(transport);
    this.client = client;
    console.log(`[MCP Client] Connected to ${config.mcpServerUrl}`);
  }

  async listTools(): Promise<McpToolDefinition[]> {
    await this.connect();
    const result = await this.client!.listTools();
    return result.tools.map((t) => ({
      name: t.name,
      description: t.description || '',
      input_schema: (t.inputSchema as Record<string, unknown>) || { type: 'object', properties: {} },
    }));
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<string> {
    await this.connect();
    const result = await this.client!.callTool({ name, arguments: args });
    const content = result.content as Array<{ type: string; text?: string }>;
    return content
      .filter((c) => c.type === 'text' && c.text)
      .map((c) => c.text)
      .join('\n');
  }
}
