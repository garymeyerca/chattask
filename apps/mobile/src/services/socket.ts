import { io, Socket } from 'socket.io-client';
import * as SecureStore from 'expo-secure-store';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

let socket: Socket | null = null;

export const getSocket = (): Socket | null => socket;

export const connectSocket = async (): Promise<Socket> => {
  if (socket?.connected) {
    return socket;
  }

  const token = await SecureStore.getItemAsync('authToken');

  if (!token) {
    throw new Error('No auth token');
  }

  socket = io(API_URL, {
    auth: { token },
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return new Promise((resolve, reject) => {
    if (!socket) {
      reject(new Error('Socket not initialized'));
      return;
    }

    socket.on('connect', () => {
      console.log('Socket connected');
      resolve(socket!);
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      reject(error);
    });
  });
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

// Socket event types
export interface SocketMessage {
  id: string;
  groupId: string;
  senderId: string;
  sender: {
    id: string;
    displayName: string;
    avatarUrl?: string;
  };
  content: string;
  type: string;
  createdAt: string;
  linkedTask?: {
    id: string;
    title: string;
    status: string;
    priority: string;
  };
}

export interface SocketTask {
  id: string;
  groupId: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  dueDate?: string;
  completedAt?: string;
  creator: {
    id: string;
    displayName: string;
    avatarUrl?: string;
  };
  assignee?: {
    id: string;
    displayName: string;
    avatarUrl?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface TypingPayload {
  groupId: string;
  userId: string;
  userName: string;
}
