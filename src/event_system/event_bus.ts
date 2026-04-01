import type { ExecutionEvent } from "../behavior_layer/types.js";

export type EventHandler = (event: ExecutionEvent) => void | Promise<void>;

export interface EventBus {
  publish(event: ExecutionEvent): Promise<void>;
  subscribe(handler: EventHandler): void;
  subscribeByDomain(domain: string, handler: EventHandler): void;
  unsubscribe(handler: EventHandler): void;
  unsubscribeByDomain(domain: string, handler: EventHandler): void;
}

export class InMemoryEventBus implements EventBus {
  private readonly globalHandlers = new Set<EventHandler>();
  private readonly domainHandlers = new Map<string, Set<EventHandler>>();
  private readonly domainChains = new Map<string, Promise<void>>();

  subscribe(handler: EventHandler): void {
    this.globalHandlers.add(handler);
  }

  subscribeByDomain(domain: string, handler: EventHandler): void {
    const handlers = this.domainHandlers.get(domain) ?? new Set<EventHandler>();
    handlers.add(handler);
    this.domainHandlers.set(domain, handlers);
  }

  unsubscribe(handler: EventHandler): void {
    this.globalHandlers.delete(handler);
    for (const handlers of this.domainHandlers.values()) {
      handlers.delete(handler);
    }
  }

  unsubscribeByDomain(domain: string, handler: EventHandler): void {
    this.domainHandlers.get(domain)?.delete(handler);
  }

  publish(event: ExecutionEvent): Promise<void> {
    const previous = this.domainChains.get(event.domain) ?? Promise.resolve();
    const next = previous
      .then(() => this.dispatch(event))
      .catch((error) => {
        throw error;
      });
    this.domainChains.set(event.domain, next.catch(() => undefined));
    return next;
  }

  private async dispatch(event: ExecutionEvent): Promise<void> {
    for (const handler of this.globalHandlers) {
      await handler(event);
    }
    const domainSpecific = this.domainHandlers.get(event.domain) ?? new Set<EventHandler>();
    for (const handler of domainSpecific) {
      await handler(event);
    }
  }
}

