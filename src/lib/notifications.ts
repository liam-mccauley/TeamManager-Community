import { db } from './db';
import { sendEmail } from './email';

interface CreateNotificationParams {
  userId: string;
  type: string;
  message: string;
  relatedTaskId?: string | null;
  companyId?: string | null;
}

export async function createNotification({
  userId,
  type,
  message,
  relatedTaskId = null,
  companyId = null,
}: CreateNotificationParams) {
  const notification = await db.notification.create({
    data: {
      userId,
      type,
      message,
      relatedTaskId,
      companyId,
    },
    include: {
      user: {
        select: {
          email: true,
          name: true,
        },
      },
    },
  });

  // Automatically trigger email notification in the background
  try {
    await sendEmail({
      to: notification.user.email,
      subject: `TeamManager Alert: ${type.replace(/_/g, ' ')}`,
      text: `Hello ${notification.user.name},\n\n${message}\n\nBest regards,\nTeamManager Operations Centre`,
    });
  } catch (error) {
    console.error('Failed to dispatch notification email:', error);
  }

  return notification;
}

export async function getUserNotifications(userId: string, companyId?: string) {
  return db.notification.findMany({
    where: {
      userId,
      ...(companyId
        ? {
            OR: [{ companyId }, { companyId: null }],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getUnreadCount(userId: string, companyId?: string) {
  return db.notification.count({
    where: {
      userId,
      isRead: false,
      ...(companyId
        ? {
            OR: [{ companyId }, { companyId: null }],
          }
        : {}),
    },
  });
}

export async function markAsRead(notificationId: string) {
  return db.notification.update({
    where: { id: notificationId },
    data: { isRead: true },
  });
}

export async function markAllAsRead(userId: string) {
  return db.notification.updateMany({
    where: {
      userId,
      isRead: false,
    },
    data: { isRead: true },
  });
}
