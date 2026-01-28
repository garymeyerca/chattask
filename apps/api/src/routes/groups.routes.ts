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

const createGroupSchema = z.object({
  name: z.string().min(1).max(100),
});

const addMemberSchema = z.object({
  userId: z.string().uuid(),
});

// Get user's groups
router.get('/', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const groups = await prisma.group.findMany({
      where: {
        members: {
          some: { userId: req.userId },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          include: {
            sender: {
              select: {
                id: true,
                displayName: true,
              },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Format response
    const formattedGroups = groups.map((group) => ({
      id: group.id,
      name: group.name,
      avatarUrl: group.avatarUrl,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
      members: group.members.map((m) => ({
        id: m.id,
        userId: m.userId,
        user: m.user,
        role: m.role,
        joinedAt: m.joinedAt,
      })),
      lastMessage: group.messages[0] || null,
    }));

    res.json(formattedGroups);
  } catch (error) {
    next(error);
  }
});

// Create group
router.post('/', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const { name } = createGroupSchema.parse(req.body);

    const group = await prisma.group.create({
      data: {
        name,
        members: {
          create: {
            userId: req.userId!,
            role: 'owner',
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    res.status(201).json(group);
  } catch (error) {
    next(error);
  }
});

// Get group by ID
router.get(
  '/:id',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const group = await prisma.group.findUnique({
        where: { id: req.params.id },
        include: {
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                  displayName: true,
                  avatarUrl: true,
                  lastSeenAt: true,
                },
              },
            },
          },
          _count: {
            select: {
              messages: true,
              tasks: true,
            },
          },
        },
      });

      if (!group) {
        throw new AppError(404, 'Group not found');
      }

      res.json(group);
    } catch (error) {
      next(error);
    }
  }
);

// Update group
router.put(
  '/:id',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const { name } = createGroupSchema.parse(req.body);

      const group = await prisma.group.update({
        where: { id: req.params.id },
        data: { name },
        include: {
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
          },
        },
      });

      res.json(group);
    } catch (error) {
      next(error);
    }
  }
);

// Delete group (owner only)
router.delete(
  '/:id',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      // Check if user is owner
      const membership = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId: req.userId!,
            groupId: req.params.id,
          },
        },
      });

      if (membership?.role !== 'owner') {
        throw new AppError(403, 'Only the owner can delete the group');
      }

      await prisma.group.delete({
        where: { id: req.params.id },
      });

      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  }
);

// Add member to group
router.post(
  '/:id/members',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const { userId } = addMemberSchema.parse(req.body);

      // Check if user exists
      const user = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new AppError(404, 'User not found');
      }

      // Check if already a member
      const existingMember = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId,
            groupId: req.params.id,
          },
        },
      });

      if (existingMember) {
        throw new AppError(400, 'User is already a member');
      }

      const member = await prisma.groupMember.create({
        data: {
          userId,
          groupId: req.params.id,
          role: 'member',
        },
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
              avatarUrl: true,
            },
          },
        },
      });

      // Emit socket event for real-time update
      const io = req.app.get('io');
      io.to(`group:${req.params.id}`).emit('member-joined', {
        groupId: req.params.id,
        member,
      });

      res.status(201).json(member);
    } catch (error) {
      next(error);
    }
  }
);

// Remove member from group
router.delete(
  '/:id/members/:userId',
  authMiddleware,
  groupMemberMiddleware,
  async (req: AuthRequest, res, next) => {
    try {
      const targetUserId = req.params.userId;
      const groupId = req.params.id;

      // Get current user's membership
      const currentMembership = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId: req.userId!,
            groupId,
          },
        },
      });

      // Get target user's membership
      const targetMembership = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId: targetUserId,
            groupId,
          },
        },
      });

      if (!targetMembership) {
        throw new AppError(404, 'Member not found');
      }

      // Can remove yourself, or admins/owners can remove others
      const canRemove =
        targetUserId === req.userId ||
        currentMembership?.role === 'owner' ||
        (currentMembership?.role === 'admin' && targetMembership.role === 'member');

      if (!canRemove) {
        throw new AppError(403, 'Not authorized to remove this member');
      }

      // Owner cannot be removed
      if (targetMembership.role === 'owner') {
        throw new AppError(400, 'Cannot remove the group owner');
      }

      await prisma.groupMember.delete({
        where: {
          userId_groupId: {
            userId: targetUserId,
            groupId,
          },
        },
      });

      // Emit socket event
      const io = req.app.get('io');
      io.to(`group:${groupId}`).emit('member-left', {
        groupId,
        userId: targetUserId,
      });

      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
