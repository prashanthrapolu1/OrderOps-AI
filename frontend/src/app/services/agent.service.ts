import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AgentTraceItem {
  toolName: string;
  input: unknown;
  output?: string;
  isError?: boolean;
}

export interface PendingApproval {
  approvalId: string;
  toolName: string;
  input: { orderId: number; newStatus: string };
  currentStatus?: string;
}

@Injectable({ providedIn: 'root' })
export class AgentService {
  readonly sessionId = signal<string>(`ops-${Math.random().toString(36).slice(2, 10)}`);
  readonly messages = signal<ChatMessage[]>([]);
  readonly traces = signal<AgentTraceItem[]>([]);
  readonly pendingApproval = signal<PendingApproval | null>(null);
  readonly streaming = signal<boolean>(false);

  async sendMessage(text: string): Promise<void> {
    if (!text.trim() || this.streaming()) return;

    this.messages.update((m) => [...m, { role: 'user', text }]);
    this.messages.update((m) => [...m, { role: 'assistant', text: '' }]);
    this.streaming.set(true);

    await this.streamSse(`${environment.agentApiUrl}/agent/chat`, {
      sessionId: this.sessionId(),
      message: text,
    });
  }

  async respondToApproval(approve: boolean): Promise<void> {
    const pending = this.pendingApproval();
    if (!pending || this.streaming()) return;

    this.pendingApproval.set(null);
    this.streaming.set(true);

    await this.streamSse(`${environment.agentApiUrl}/agent/approvals/${pending.approvalId}`, {
      approve,
    });
  }

  private async streamSse(url: string, body: unknown): Promise<void> {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const chunk of chunks) {
          const lines = chunk.split('\n');
          const eventLine = lines.find((l) => l.startsWith('event: '));
          const dataLine = lines.find((l) => l.startsWith('data: '));
          if (!eventLine || !dataLine) continue;

          const event = eventLine.slice(7).trim();
          const data = JSON.parse(dataLine.slice(6));
          this.handleSseEvent(event, data);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.appendAssistantText(`\n[Error: ${msg}]`);
    } finally {
      this.streaming.set(false);
    }
  }

  private handleSseEvent(event: string, data: Record<string, unknown>): void {
    if (event === 'token') {
      this.appendAssistantText(String(data['text'] || ''));
    } else if (event === 'tool_call') {
      this.traces.update((t) => [
        ...t,
        { toolName: String(data['toolName']), input: data['input'] },
      ]);
    } else if (event === 'tool_result') {
      this.traces.update((t) => {
        const copy = [...t];
        const last = copy[copy.length - 1];
        if (last && last.toolName === data['toolName'] && last.output === undefined) {
          copy[copy.length - 1] = {
            ...last,
            output: String(data['output']),
            isError: Boolean(data['isError']),
          };
        }
        return copy;
      });
    } else if (event === 'approval_required') {
      this.pendingApproval.set(data as unknown as PendingApproval);
    } else if (event === 'error') {
      this.appendAssistantText(`\n[Error: ${String(data['message'])}]`);
    }
  }

  private appendAssistantText(chunk: string): void {
    this.messages.update((msgs) => {
      const copy = [...msgs];
      const last = copy[copy.length - 1];
      if (last && last.role === 'assistant') {
        copy[copy.length - 1] = { ...last, text: last.text + chunk };
      } else {
        copy.push({ role: 'assistant', text: chunk });
      }
      return copy;
    });
  }
}
