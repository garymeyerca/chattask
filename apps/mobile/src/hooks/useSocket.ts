import { useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import {
  connectSocket,
  disconnectSocket,
  getSocket,
  SocketMessage,
  SocketTask,
  TypingPayload,
} from '../services/socket';

export function useSocket() {
  const { isAuthenticated, token } = useAuthStore();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated || !token) {
      disconnectSocket();
      return;
    }

    const setupSocket = async () => {
      try {
        const socket = await connectSocket();

        // Handle new messages
        socket.on('new-message', (message: SocketMessage) => {
          // Update messages cache
          queryClient.setQueryData<{ pages: any[] }>(
            ['messages', message.groupId],
            (old) => {
              if (!old?.pages) return old;
              return {
                ...old,
                pages: old.pages.map((page, index) =>
                  index === 0
                    ? { ...page, data: [message, ...page.data] }
                    : page
                ),
              };
            }
          );

          // Invalidate groups list to update last message
          queryClient.invalidateQueries({ queryKey: ['groups'] });
        });

        // Handle task events
        socket.on('task-created', (task: SocketTask) => {
          queryClient.setQueryData<SocketTask[]>(
            ['tasks', task.groupId],
            (old) => (old ? [task, ...old] : [task])
          );
        });

        socket.on('task-updated', (task: SocketTask) => {
          queryClient.setQueryData<SocketTask[]>(
            ['tasks', task.groupId],
            (old) =>
              old?.map((t) => (t.id === task.id ? task : t)) || [task]
          );
        });

        socket.on('task-deleted', ({ taskId }: { taskId: string }) => {
          // We need to invalidate all task queries since we don't know the groupId
          queryClient.invalidateQueries({ queryKey: ['tasks'] });
        });

        // Handle member events
        socket.on('member-joined', ({ groupId, member }: any) => {
          queryClient.invalidateQueries({ queryKey: ['groups', groupId] });
        });

        socket.on('member-left', ({ groupId, userId }: any) => {
          queryClient.invalidateQueries({ queryKey: ['groups', groupId] });
        });

        // Handle errors
        socket.on('error', (error: { message: string }) => {
          console.error('Socket error:', error.message);
        });

        socket.on('disconnect', () => {
          console.log('Socket disconnected');
        });

        socket.on('reconnect', () => {
          console.log('Socket reconnected');
          // Refetch data after reconnection
          queryClient.invalidateQueries({ queryKey: ['groups'] });
          queryClient.invalidateQueries({ queryKey: ['messages'] });
          queryClient.invalidateQueries({ queryKey: ['tasks'] });
        });
      } catch (error) {
        console.error('Failed to connect socket:', error);
      }
    };

    setupSocket();

    return () => {
      disconnectSocket();
    };
  }, [isAuthenticated, token, queryClient]);
}

// Hook for chat-specific socket interactions
export function useChatSocket(groupId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    // Join the group room
    socket.emit('join-group', groupId);

    return () => {
      socket.emit('leave-group', groupId);
    };
  }, [groupId]);

  const sendMessage = useCallback(
    (content: string, tempId: string) => {
      const socket = getSocket();
      if (!socket) return;

      socket.emit('send-message', { groupId, content, tempId });
    },
    [groupId]
  );

  const startTyping = useCallback(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.emit('typing-start', groupId);
  }, [groupId]);

  const stopTyping = useCallback(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.emit('typing-stop', groupId);
  }, [groupId]);

  const updateTask = useCallback(
    (taskId: string, updates: { status?: string; assigneeId?: string | null }) => {
      const socket = getSocket();
      if (!socket) return;

      socket.emit('task-update', { taskId, updates });
    },
    []
  );

  return {
    sendMessage,
    startTyping,
    stopTyping,
    updateTask,
  };
}

// Hook for typing indicators
export function useTypingIndicator(groupId: string) {
  const [typingUsers, setTypingUsers] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleTyping = (data: TypingPayload) => {
      if (data.groupId !== groupId) return;

      setTypingUsers((prev) => {
        const next = new Map(prev);
        next.set(data.userId, data.userName);
        return next;
      });

      // Auto-remove after 3 seconds
      setTimeout(() => {
        setTypingUsers((prev) => {
          const next = new Map(prev);
          next.delete(data.userId);
          return next;
        });
      }, 3000);
    };

    const handleStopTyping = (data: { groupId: string; userId: string }) => {
      if (data.groupId !== groupId) return;

      setTypingUsers((prev) => {
        const next = new Map(prev);
        next.delete(data.userId);
        return next;
      });
    };

    socket.on('user-typing', handleTyping);
    socket.on('user-stopped-typing', handleStopTyping);

    return () => {
      socket.off('user-typing', handleTyping);
      socket.off('user-stopped-typing', handleStopTyping);
    };
  }, [groupId]);

  return Array.from(typingUsers.values());
}

import { useState } from 'react';
