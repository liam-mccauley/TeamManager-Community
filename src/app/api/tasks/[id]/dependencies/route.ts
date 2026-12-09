import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { detectCircularDependency, maskConfidentialTask } from '@/lib/task-dependencies';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const task = await db.task.findUnique({
    where: { id },
    select: { id: true, companyId: true, isConfidential: true, assignedToId: true },
  });

  if (!task || !hasAccessToTenant(actor, task)) {
    return new NextResponse('Task not found', { status: 404 });
  }

  // 1. Prerequisites (tasks this task is blocked by)
  const blockedBy = await db.taskDependency.findMany({
    where: { taskId: id },
    include: {
      dependsOn: {
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
          team: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  // 2. Downstream dependents (tasks blocked by this task)
  const blocking = await db.taskDependency.findMany({
    where: { dependsOnId: id },
    include: {
      task: {
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
          team: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const maskedBlockedBy = (blockedBy || []).map((dep: any) => ({
    ...dep,
    dependsOn: maskConfidentialTask(dep.dependsOn, actor.id),
  }));

  const maskedBlocking = (blocking || []).map((dep: any) => ({
    ...dep,
    task: maskConfidentialTask(dep.task, actor.id),
  }));

  return NextResponse.json({
    blockedBy: maskedBlockedBy,
    blocking: maskedBlocking,
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: taskId } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return new NextResponse('Bad Request: Invalid JSON', { status: 400 });
  }

  const { dependsOnId } = body;

  if (!dependsOnId || typeof dependsOnId !== 'string') {
    return new NextResponse('Bad Request: dependsOnId is required', { status: 400 });
  }

  // Self-dependency validation
  if (taskId === dependsOnId) {
    return new NextResponse('Bad Request: A task cannot depend on itself', { status: 400 });
  }

  // Fetch current task (downstream)
  const task = await db.task.findUnique({
    where: { id: taskId },
    include: { team: true },
  });

  if (!task || !hasAccessToTenant(actor, task)) {
    return new NextResponse('Task not found', { status: 404 });
  }

  // Fetch prerequisite task (upstream)
  const dependsOnTask = await db.task.findUnique({
    where: { id: dependsOnId },
    include: { team: true },
  });

  if (!dependsOnTask || !hasAccessToTenant(actor, dependsOnTask)) {
    return new NextResponse('Prerequisite task not found', { status: 404 });
  }

  // Cross-tenant protection
  if (task.companyId !== dependsOnTask.companyId) {
    return new NextResponse('Forbidden: Tasks belong to different organisations', { status: 403 });
  }

  // Confidential task protection:
  // If the prerequisite task is confidential, only its assigned owner can link it
  if (dependsOnTask.isConfidential && dependsOnTask.assignedToId !== actor.id) {
    return new NextResponse('Forbidden: Confidential tasks cannot be linked by non-assignees', { status: 403 });
  }

  // If the downstream task itself is confidential, non-assignees cannot modify its dependencies
  if (task.isConfidential && task.assignedToId !== actor.id) {
    return new NextResponse('Forbidden: Only the assigned owner can modify confidential tasks', { status: 403 });
  }

  // Check for circular dependencies
  const isCircular = await detectCircularDependency(taskId, dependsOnId);
  if (isCircular) {
    return new NextResponse('Bad Request: Circular dependency detected', { status: 400 });
  }

  // Check if link already exists
  const existing = await db.taskDependency.findFirst({
    where: {
      taskId,
      dependsOnId,
    },
  });

  if (existing) {
    return NextResponse.json(existing, { status: 200 });
  }

  // Create dependency link
  const newDependency = await db.taskDependency.create({
    data: {
      taskId,
      dependsOnId,
    },
    include: {
      dependsOn: {
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
          team: { select: { id: true, name: true } },
        },
      },
    },
  });

  return NextResponse.json(newDependency, { status: 201 });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: taskId } = await params;

  const task = await db.task.findUnique({
    where: { id: taskId },
    select: { id: true, companyId: true, isConfidential: true, assignedToId: true },
  });

  if (!task || !hasAccessToTenant(actor, task)) {
    return new NextResponse('Task not found', { status: 404 });
  }

  if (task.isConfidential && task.assignedToId !== actor.id) {
    return new NextResponse('Forbidden: Only the assigned owner can modify confidential tasks', { status: 403 });
  }

  const url = new URL(request.url);
  let dependencyId = url.searchParams.get('dependencyId');
  let dependsOnId = url.searchParams.get('dependsOnId');

  try {
    const body = await request.json();
    if (body?.dependencyId) dependencyId = body.dependencyId;
    if (body?.dependsOnId) dependsOnId = body.dependsOnId;
  } catch {
    // URL search params used
  }

  if (dependencyId) {
    const dep = await db.taskDependency.findUnique({
      where: { id: dependencyId },
    });
    if (!dep || dep.taskId !== taskId) {
      return new NextResponse('Dependency not found on this task', { status: 404 });
    }
    await db.taskDependency.delete({
      where: { id: dependencyId },
    });
  } else if (dependsOnId) {
    await db.taskDependency.deleteMany({
      where: {
        taskId,
        dependsOnId,
      },
    });
  } else {
    return new NextResponse('Bad Request: dependencyId or dependsOnId is required', { status: 400 });
  }

  return NextResponse.json({ success: true });
}
