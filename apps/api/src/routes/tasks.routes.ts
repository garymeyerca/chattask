import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/database';
import { AppError } from '../middleware/error.middleware';
import {
  authMiddleware,
  AuthRequest,
  groupMemberMiddleware,
} from '../middleware/auth.middleware';

const router = Router();

const createTaskSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().max(5000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dueDate: z.string().datetime().optional(),
  assigneeId: z.string().uuid().optional(),
});

const updateTaskSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().max(5000).optional(),
  status: z.enum(['open', 'in_progress', 'completed']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
});

// Get tasks for a group
router.get(
  '/groups/:groupId/tasks',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const { status, assignee } = req.query;

      const where: any = { groupId: req.params.groupId };

      if (status) {
        where.status = status as string;
      }

      if (assignee === 'me') {
        where.assigneeId = req.userId;
      } else if (assignee) {
        where.assigneeId = assignee as string;
      }

      const tasks = await prisma.task.findMany({
        where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        include: {
          creator: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
            },
          },
          assignee: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });

      res.json(tasks);
    } catch (error) {
      next(error);
    }
  }
);

// Create task in a group
router.post(
  '/groups/:groupId/tasks',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const data = createTaskSchema.parse(req.body);

      // If assigning to someone, verify they're a group member
      if (data.assigneeId) {
        const membership = await prisma.groupMember.findUnique({
          where: {
            userId_groupId: {
              userId: data.assigneeId,
              groupId: req.params.groupId,
            },
          },
        });

        if (!membership) {
          throw new AppError(400, 'Assignee is not a member of this group');
        }
      }

      const task = await prisma.task.create({
        data: {
          groupId: req.params.groupId,
          title: data.title,
          description: data.description,
          priority: data.priority || 'medium',
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          assigneeId: data.assigneeId,
          creatorId: req.userId!,
        },
        include: {
          creator: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
            },
          },
          assignee: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });

      // Create system message
      const systemMessage = await prisma.message.create({
        data: {
          groupId: req.params.groupId,
          senderId: req.userId!,
          content: `Created task: "${task.title}"`,
          type: 'task_created',
          linkedTaskId: task.id,
        },
        include: {
          sender: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
            },
          },
          linkedTask: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              assigneeId: true,
            },
          },
        },
      });

      // Emit socket events
      const io = req.app.get('io');
      io.to(`group:${req.params.groupId}`).emit('task-created', task);
      io.to(`group:${req.params.groupId}`).emit('new-message', systemMessage);

      res.status(201).json(task);
    } catch (error) {
      next(error);
    }
  }
);

// Get single task
router.get('/:taskId', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.taskId },
      include: {
        creator: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        assignee: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        group: {
          select: {
            id: true,
            name: true,
          },
        },
        sourceMessage: {
          select: {
            id: true,
            content: true,
            createdAt: true,
          },
        },
      },
    });

    if (!task) {
      throw new AppError(404, 'Task not found');
    }

    // Verify user is member of the group
    const membership = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: req.userId!,
          groupId: task.groupId,
        },
      },
    });

    if (!membership) {
      throw new AppError(403, 'Not authorized to view this task');
    }

    res.json(task);
  } catch (error) {
    next(error);
  }
});

// Update task
router.patch('/:taskId', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const data = updateTaskSchema.parse(req.body);

    const task = await prisma.task.findUnique({
      where: { id: req.params.taskId },
    });

    if (!task) {
      throw new AppError(404, 'Task not found');
    }

    // Verify user is member of the group
    const membership = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: req.userId!,
          groupId: task.groupId,
        },
      },
    });

    if (!membership) {
      throw new AppError(403, 'Not authorized to update this task');
    }

    // If changing assignee, verify they're a group member
    if (data.assigneeId) {
      const assigneeMembership = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId: data.assigneeId,
            groupId: task.groupId,
          },
        },
      });

      if (!assigneeMembership) {
        throw new AppError(400, 'Assignee is not a member of this group');
      }
    }

    // Handle completion
    const updateData: any = {
      ...data,
      dueDate: data.dueDate === null ? null : data.dueDate ? new Date(data.dueDate) : undefined,
    };

    if (data.status === 'completed' && task.status !== 'completed') {
      updateData.completedAt = new Date();
    } else if (data.status && data.status !== 'completed') {
      updateData.completedAt = null;
    }

    const updatedTask = await prisma.task.update({
      where: { id: req.params.taskId },
      data: updateData,
      include: {
        creator: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
          },
        },
        assignee: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    // Create system message if task completed
    if (data.status === 'completed' && task.status !== 'completed') {
      const systemMessage = await prisma.message.create({
        data: {
          groupId: task.groupId,
          senderId: req.userId!,
          content: `Completed task: "${updatedTask.title}"`,
          type: 'task_completed',
        },
        include: {
          sender: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });

      const io = req.app.get('io');
      io.to(`group:${task.groupId}`).emit('new-message', systemMessage);
    }

    // Emit socket event
    const io = req.app.get('io');
    io.to(`group:${task.groupId}`).emit('task-updated', updatedTask);

    res.json(updatedTask);
  } catch (error) {
    next(error);
  }
});

// Delete task
router.delete('/:taskId', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.taskId },
    });

    if (!task) {
      throw new AppError(404, 'Task not found');
    }

    // Verify user is member of the group (only creator or admin can delete)
    const membership = await prisma.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: req.userId!,
          groupId: task.groupId,
        },
      },
    });

    if (!membership) {
      throw new AppError(403, 'Not authorized to delete this task');
    }

    // Only creator, admins, or owners can delete
    const canDelete =
      task.creatorId === req.userId ||
      membership.role === 'owner' ||
      membership.role === 'admin';

    if (!canDelete) {
      throw new AppError(403, 'Only the task creator or group admins can delete tasks');
    }

    await prisma.task.delete({
      where: { id: req.params.taskId },
    });

    // Emit socket event
    const io = req.app.get('io');
    io.to(`group:${task.groupId}`).emit('task-deleted', { taskId: req.params.taskId });

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
