import { JsonPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AgentService } from '../../services/agent.service';

@Component({
  selector: 'app-ops-assistant',
  standalone: true,
  imports: [
    JsonPipe,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatExpansionModule,
  ],
  template: `
    <div class="page-container">
      <h2>Ops Assistant</h2>

      <mat-card class="chat-card">
        <mat-card-content class="messages">
          @if (agent.messages().length === 0) {
            <p class="muted">
              Ask me to inspect orders, check product stock, view notifications, or update order status.
            </p>
          }
          @for (msg of agent.messages(); track $index) {
            <div class="msg" [class.user]="msg.role === 'user'" [class.assistant]="msg.role === 'assistant'">
              <strong>{{ msg.role === 'user' ? 'You' : 'Ops Assistant' }}:</strong>
              <div class="msg-text">{{ msg.text || (agent.streaming() ? 'Thinking...' : '') }}</div>
            </div>
          }
        </mat-card-content>

        @if (agent.pendingApproval(); as approval) {
          <mat-card class="approval-card">
            <mat-card-header>
              <mat-card-title>Approval Required</mat-card-title>
              <mat-card-subtitle>{{ approval.toolName }}</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              <p>
                Update Order <strong>#{{ approval.input.orderId }}</strong> from
                <strong>{{ approval.currentStatus }}</strong> to
                <strong>{{ approval.input.newStatus }}</strong>?
              </p>
            </mat-card-content>
            <mat-card-actions align="end">
              <button mat-button color="warn" (click)="agent.respondToApproval(false)">Reject</button>
              <button mat-flat-button color="primary" (click)="agent.respondToApproval(true)">Approve</button>
            </mat-card-actions>
          </mat-card>
        }

        <mat-card-actions class="input-row">
          <mat-form-field appearance="outline" class="prompt-input">
            <mat-label>Ask Ops Assistant...</mat-label>
            <input
              matInput
              [ngModel]="prompt()"
              (ngModelChange)="prompt.set($event)"
              (keyup.enter)="send()"
              [disabled]="agent.streaming()"
            />
          </mat-form-field>
          <button
            mat-flat-button
            color="primary"
            [disabled]="agent.streaming() || !prompt().trim()"
            (click)="send()"
          >
            <mat-icon>send</mat-icon>
            Send
          </button>
        </mat-card-actions>
      </mat-card>

      @if (agent.traces().length > 0) {
        <mat-expansion-panel class="trace-panel">
          <mat-expansion-panel-header>
            <mat-panel-title>Agent trace ({{ agent.traces().length }} tool calls)</mat-panel-title>
          </mat-expansion-panel-header>

          @for (trace of agent.traces(); track $index) {
            <div class="trace-item">
              <div><strong>Tool:</strong> {{ trace.toolName }}</div>
              <div><strong>Input:</strong> <code>{{ trace.input | json }}</code></div>
              @if (trace.output !== undefined) {
                <div><strong>Output:</strong> <code>{{ trace.output }}</code></div>
              }
            </div>
          }
        </mat-expansion-panel>
      }
    </div>
  `,
  styles: [`
    .chat-card {
      padding: 8px;
    }
    .messages {
      max-height: 400px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 12px;
    }
    .msg {
      padding: 10px 14px;
      border-radius: 8px;
      white-space: pre-wrap;
    }
    .msg.user {
      background: #e3f2fd;
      align-self: flex-end;
      max-width: 80%;
    }
    .msg.assistant {
      background: #f1f3f4;
      align-self: flex-start;
      max-width: 85%;
    }
    .approval-card {
      margin: 12px 0;
      border: 1px solid #ff9800;
      background: #fff8e1;
    }
    .input-row {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .prompt-input {
      flex: 1;
    }
    .trace-panel {
      margin-top: 16px;
    }
    .trace-item {
      padding: 8px 0;
      border-bottom: 1px solid #eee;
      font-size: 0.85rem;
      word-break: break-word;
    }
    .muted {
      color: #666;
    }
  `],
})
export class OpsAssistantComponent {
  readonly agent = inject(AgentService);
  readonly prompt = signal('');

  send(): void {
    const text = this.prompt().trim();
    if (!text) return;
    this.prompt.set('');
    this.agent.sendMessage(text);
  }
}
