import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { config } from './config';
import { NotificationPayload } from './types';

let io: Server | null = null;

/**
 * Initializes Socket.IO and allows clients to join a room keyed by their userId.
 */
export function initSocketIO(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket: Socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`);

    socket.on('join', (userId: string) => {
      if (!userId) return;
      socket.join(userId);
      console.log(`[Socket.IO] Socket ${socket.id} joined room: ${userId}`);
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

/**
 * Emits a live notification event to all sockets in the target user's room.
 */
export function emitNotificationToUser(
  userId: string,
  notification: NotificationPayload,
  unreadCount: number
): void {
  if (!io) return;
  io.to(userId).emit('notification', { notification, unreadCount });
}
