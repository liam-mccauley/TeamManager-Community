import { db } from './db';

interface LogAuditParams {
  taskId: string;
  userId: string;
  action: string;
  details: string;
}

export async function logAudit(
  {
    taskId,
    userId,
    action,
    details,
  }: LogAuditParams,
  client: any = db
) {
  return client.auditLog.create({
    data: {
      taskId,
      userId,
      action,
      details,
    },
  });
}

export async function getTaskAuditLog(taskId: string) {
  return db.auditLog.findMany({
    where: { taskId },
    orderBy: { createdAt: 'asc' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          profileImage: true,
        },
      },
    },
  });
}
