import { Server, Socket } from 'socket.io';
import { prisma } from '../config/database';
import { verifyToken } from '../middleware/auth.middleware';
import {
  setUserOnline,
  setUserOffline,
  setTyping,
  clearTyping,
} from '../config/redis';

interface AuthenticatedSocket extends Socket {
  userId: string;
  userName: string;
}

export function initializeSocket(io: Server) {
  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const payload = verifyToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, displayName: true },
      });

      if (!user) {
        return next(new Error('User not found'));
      }

      (socket as AuthenticatedSocket).userId = user.id;
      (socket as AuthenticatedSocket).userName = user.displayName;
      next();
    } catch (error) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', async (socket: Socket) => {
    const authSocket = socket as AuthenticatedSocket;
    console.log(`User connected: ${authSocket.userId}`);

    // Set user online
    await setUserOnline(authSocket.userId);

    // Update last seen in database
    await prisma.user.update({
      where: { id: authSocket.userId },
      data: { lastSeenAt: new Date() },
    });

    // Join user to their groups
    const memberships = await prisma.groupMember.findMany({
      where: { userId: authSocket.userId },
      select: { groupId: true },
    });

    memberships.forEach(({ groupId }) => {
      socket.join(`group:${groupId}`);
    });

    // Broadcast online status to all user's groups
    memberships.forEach(({ groupId }) => {
      socket.to(`group:${groupId}`).emit('user-online', {
        userId: authSocket.userId,
      });
    });

    // Handle joining a specific group (for when navigating to chat)
    socket.on('join-group', async (groupId: string) => {
      // Verify membership
      const membership = await prisma.groupMember.findUnique({
        where: {
          userId_groupId: {
            userId: authSocket.userId,
            groupId,
          },
        },
      });

      if (membership) {
        socket.join(`group:${groupId}`);
      }
    });

    // Handle leaving a group
    socket.on('leave-group', (groupId: string) => {
      socket.leave(`group:${groupId}`);
    });

    // Handle sending messages
    socket.on('send-message', async (data: {
      groupId: string;
      content: string;
      tempId: string;
    }) => {
      try {
        // Verify membership
        const membership = await prisma.groupMember.findUnique({
          where: {
            userId_groupId: {
              userId: authSocket.userId,
              groupId: data.groupId,
            },
          },
        });

        if (!membership) {
          socket.emit('error', { message: 'Not a member of this group' });
          return;
        }

        // Create message
        const message = await prisma.message.create({
          data: {
            groupId: data.groupId,
            senderId: authSocket.userId,
            content: data.content,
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
          where: { id: data.groupId },
          data: { updatedAt: new Date() },
        });

        // Clear typing indicator
        await clearTyping(data.groupId, authSocket.userId);

        // Confirm to sender
        socket.emit('message-sent', {
          tempId: data.tempId,
          message,
        });

        // Broadcast to group (including sender for consistency)
        io.to(`group:${data.groupId}`).emit('new-message', message);

        // TODO: Send push notifications to offline users
      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle typing indicators
    socket.on('typing-start', async (groupId: string) => {
      await setTyping(groupId, authSocket.userId);
      socket.to(`group:${groupId}`).emit('user-typing', {
        groupId,
        userId: authSocket.userId,
        userName: authSocket.userName,
      });
    });

    socket.on('typing-stop', async (groupId: string) => {
      await clearTyping(groupId, authSocket.userId);
      socket.to(`group:${groupId}`).emit('user-stopped-typing', {
        groupId,
        userId: authSocket.userId,
      });
    });

    // Handle task updates via socket
    socket.on('task-update', async (data: {
      taskId: string;
      updates: {
        status?: string;
        assigneeId?: string | null;
      };
    }) => {
      try {
        const task = await prisma.task.findUnique({
          where: { id: data.taskId },
        });

        if (!task) {
          socket.emit('error', { message: 'Task not found' });
          return;
        }

        // Verify membership
        const membership = await prisma.groupMember.findUnique({
          where: {
            userId_groupId: {
              userId: authSocket.userId,
              groupId: task.groupId,
            },
          },
        });

        if (!membership) {
          socket.emit('error', { message: 'Not authorized' });
          return;
        }

        // Update task
        const updateData: any = { ...data.updates };

        if (data.updates.status === 'completed' && task.status !== 'completed') {
          updateData.completedAt = new Date();
        } else if (data.updates.status && data.updates.status !== 'completed') {
          updateData.completedAt = null;
        }

        const updatedTask = await prisma.task.update({
          where: { id: data.taskId },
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

        // Broadcast update
        io.to(`group:${task.groupId}`).emit('task-updated', updatedTask);

        // Create system message if completed
        if (data.updates.status === 'completed' && task.status !== 'completed') {
          const systemMessage = await prisma.message.create({
            data: {
              groupId: task.groupId,
              senderId: authSocket.userId,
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

          io.to(`group:${task.groupId}`).emit('new-message', systemMessage);
        }
      } catch (error) {
        console.error('Error updating task:', error);
        socket.emit('error', { message: 'Failed to update task' });
      }
    });

    // Handle disconnect
    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${authSocket.userId}`);

      // Set user offline
      await setUserOffline(authSocket.userId);

      // Update last seen
      const lastSeenAt = new Date();
      await prisma.user.update({
        where: { id: authSocket.userId },
        data: { lastSeenAt },
      });

      // Broadcast offline status
      memberships.forEach(({ groupId }) => {
        socket.to(`group:${groupId}`).emit('user-offline', {
          userId: authSocket.userId,
          lastSeenAt: lastSeenAt.toISOString(),
        });
      });
    });
  });
}
