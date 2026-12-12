# Real-Time Order & Notification Platform (OrderOps AI)

A full-stack, event-driven monorepo where users browse products, place orders in an Angular 19 app, receive real-time order status notifications over WebSocket, and interact with an Agentic AI Order Operations Assistant.

## Architecture

```mermaid
flowchart LR
    UI["Angular 19 Frontend\n(Material + Signals + Socket.IO + SSE)"]
    OS["Order Service\n(Spring Boot 3 + JPA)"]
    NS["Notification Service\n(Node.js + Express + Socket.IO)"]
    AS["Agent Service\n(Node.js + Anthropic SDK)"]
    MCP["MCP Server\n(@modelcontextprotocol/sdk)"]
    DB[("MySQL 8.0")]
    RD[("Redis 7.2\n(Cache + Notif State + Agent State)")]
    KF["Apache Kafka (KRaft)\norder.created | order.status.updated\norder.created.dlq | agent.action.log"]

    UI -- "REST (/api/**)" --> OS
    OS -- "JPA" --> DB
    OS -- "Cache-Aside (@Cacheable)" --> RD
    OS -- "Publish (key=orderId)" --> KF
    KF -- "Consume (notification-group)" --> NS
    NS -- "Idempotency + Unread + History" --> RD
    NS -- "WebSocket (room=userId)" --> UI
    UI -- "POST /agent/chat (SSE)" --> AS
    AS -- "SSE Tool Calls" --> MCP
    MCP -- "REST" --> OS
    MCP -- "REST" --> NS
    AS -- "History + Approvals + Rate Limit" --> RD
    AS -- "Audit Log" --> KF
```

## Screenshots

### Products Catalog
![Products Catalog](docs/screenshots/products.png)

### Shopping Cart
![Shopping Cart](docs/screenshots/cart.png)

### My Orders & Real-Time Notification Badge
![My Orders](docs/screenshots/orders.png)

### Ops Assistant (Agentic AI)
![Ops Assistant](docs/screenshots/ops-assistant.png)

## Tech Stack

- **Frontend:** Angular 19 (standalone components, signals, Angular Material, `socket.io-client`)
- **Order Service:** Spring Boot 3 (Java 17), Spring Web, Spring Data JPA, Spring Kafka, Spring Data Redis, MySQL
- **Notification Service:** Node.js, Express, TypeScript, `kafkajs`, `socket.io`, `ioredis`
- **Agentic AI:** Node.js, TypeScript, `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`, `zod`, `ioredis`, `kafkajs`
- **Infrastructure:** Docker Compose (Apache Kafka in KRaft mode, Redis, MySQL)

## Setup Steps

1. **Start Infrastructure:** `docker compose -f infra/docker-compose.yml up -d`
2. **Start Order Service:** `cd order-service && mvn spring-boot:run` (`http://localhost:8080`)
3. **Start Notification Service:** `cd notification-service && node dist/index.js` (`http://localhost:3001`)
4. **Start MCP Server:** `cd mcp-server && node --import tsx src/index.ts` (`http://localhost:3002`)
5. **Start Agent Service:** `cd agent-service && $env:ANTHROPIC_API_KEY="sk-ant-..." && node dist/index.js` (`http://localhost:3003`)
6. **Start Angular Frontend:** `cd frontend && node ./node_modules/@angular/cli/bin/ng.js serve` (`http://localhost:4200`)

## Design Decisions

- **Why Kafka vs. Direct REST:** Decouples order creation latency and availability from notification delivery, absorbs traffic spikes, and allows new consumers without modifying the Order Service.
- **Partition Key Choice (`orderId`):** Guarantees strict per-order event ordering within a Kafka partition.
- **Cache-Aside Pattern:** `@Cacheable` in Redis (10-min TTL) with `@CacheEvict` on product updates and order placement.
- **Idempotent Consumers:** Atomic Redis `SET processed:event:<eventId> 1 EX 86400 NX` prevents duplicate notifications on Kafka at-least-once delivery.
- **Dead-Letter Queue (DLQ):** Retries 3 times on failure, then publishes to `order.created.dlq`.
- **Agent Guardrails & Human-in-the-Loop:** `update_order_status` pauses for operator approval in Redis (10-min TTL), enforces forward-only transitions, validates inputs with `zod`, rate-limits per session, and logs all actions to `agent.action.log`.
