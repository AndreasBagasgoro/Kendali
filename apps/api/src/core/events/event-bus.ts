import { EventEmitter } from 'events';
import { AppEvents } from './event-types';

class TypedEventEmitter extends EventEmitter {
  emit<K extends keyof AppEvents>(eventName: K, payload: AppEvents[K]): boolean {
    return super.emit(eventName, payload);
  }

  on<K extends keyof AppEvents>(eventName: K, listener: (payload: AppEvents[K]) => void): this {
    return super.on(eventName, listener);
  }
}

// Singleton instance dari event bus
export const eventBus = new TypedEventEmitter();
