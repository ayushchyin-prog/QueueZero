import { NotificationType, prisma } from '@smart-canteen/database';
import { emitNotificationEvent } from '../sockets';
import { logger } from '../config/logger';

export async function createAndSendNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown>;
}) {
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      data: input.data ? (input.data as object) : undefined,
    },
  });

  emitNotificationEvent(input.userId, notification);
  logger.debug('Notification sent', { userId: input.userId, type: input.type });
  return notification;
}
