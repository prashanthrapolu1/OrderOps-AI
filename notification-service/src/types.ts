export interface OrderCreatedEvent {
  eventId: string;
  eventType: 'ORDER_CREATED';
  orderId: number;
  userId: string;
  status: string;
  totalAmount: number;
  createdAt: string;
}

export interface OrderStatusUpdatedEvent {
  eventId: string;
  eventType: 'ORDER_STATUS_UPDATED';
  orderId: number;
  userId: string;
  previousStatus: string;
  newStatus: string;
  updatedAt: string;
}

export type OrderEvent = OrderCreatedEvent | OrderStatusUpdatedEvent;

export interface NotificationPayload {
  id: string;
  orderId: number;
  userId: string;
  type: 'ORDER_CREATED' | 'ORDER_STATUS_UPDATED';
  title: string;
  message: string;
  timestamp: string;
}
