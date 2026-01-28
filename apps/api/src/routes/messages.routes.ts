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

const sendMessageSchema = z.object({
  content: z.string().min(1).max(5000),
});

// Get messages for a group (paginated)
router.get(
  '/groups/:groupId/messages',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const { cursor, limit = '50' } = req.query;
      const take = Math.min(parseInt(limit as string, 10), 100);

      const messages = await prisma.message.findMany({
        where: { groupId: req.params.groupId },
        take: take + 1, // Get one extra to check if there are more
        orderBy: { createdAt: 'desc' },
        cursor: cursor ? { id: cursor as string } : undefined,
        skip: cursor ? 1 : 0,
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

      const hasMore = messages.length > take;
      const data = hasMore ? messages.slice(0, -1) : messages;
      const nextCursor = hasMore ? data[data.length - 1]?.id : undefined;

      res.json({
        data,
        nextCursor,
        hasMore,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Send message (HTTP fallback, prefer Socket.IO)
router.post(
  '/groups/:groupId/messages',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const { content } = sendMessageSchema.parse(req.body);

      const message = await prisma.message.create({
        data: {
          groupId: req.params.groupId,
          senderId: req.userId!,
          content,
          type: 'text',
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

      // Update group's updatedAt
      await prisma.group.update({
        where: { id: req.params.groupId },
        data: { updatedAt: new Date() },
      });

      // Emit socket event
      const io = req.app.get('io');
      io.to(`group:${req.params.groupId}`).emit('new-message', message);

      res.status(201).json(message);
    } catch (error) {
      next(error);
    }
  }
);

// Convert message to task
router.post(
  '/:messageId/convert-to-task',
  authMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const messageId = req.params.messageId;

      // Get the message
      const message = await prisma.message.findUnique({
        where: { id: messageId },
        include: { group: true },
      });

      if (!message) {
        throw new AppError(404, 'Message not found');
      }

      // Check if user is member of the group
      const membership = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId: req.userId!,
            groupId: message.groupId,
          },
        },
      });

      if (!membership) {
        throw new AppError(403, 'Not a member of this group');
      }

      // Check if message already has a linked task
      if (message.linkedTaskId) {
        throw new AppError(400, 'Message already converted to a task');
      }

      const {
        title = message.content.slice(0, 200),
        description,
        priority = 'medium',
        dueDate,
        assigneeId,
      } = req.body;

      // Create task and link to message in a transaction
      const [task, updatedMessage, systemMessage] = await prisma.$transaction([
        // Create the task
        prisma.task.create({
          data: {
            groupId: message.groupId,
            title,
            description,
            priority,
            dueDate: dueDate ? new Date(dueDate) : null,
            assigneeId,
            creatorId: req.userId!,
            sourceMessageId: messageId,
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
        }),
        // Update message with task link
        prisma.message.update({
          where: { id: messageId },
          data: { linkedTaskId: undefined }, // Will be set after task creation
        }),
        // Create system message
        prisma.message.create({
          data: {
            groupId: message.groupId,
            senderId: req.userId!,
            content: `Created task: "${title}"`,
            type: 'task_created',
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
        }),
      ]);

      // Link the message to the task
      await prisma.message.update({
        where: { id: messageId },
        data: { linkedTaskId: task.id },
      });

      // Emit socket events
      const io = req.app.get('io');
      io.to(`group:${message.groupId}`).emit('task-created', task);
      io.to(`group:${message.groupId}`).emit('new-message', systemMessage);

      res.status(201).json(task);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
