import axios from 'axios';
import * as SecureStore from 'expo-secure-store';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

export const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  async (config) => {
    const token = await SecureStore.getItemAsync('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Clear auth on 401
      await SecureStore.deleteItemAsync('authToken');
      await SecureStore.deleteItemAsync('refreshToken');
      // The auth store will handle navigation
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authApi = {
  register: async (data: { email: string; password: string; displayName: string }) => {
    const response = await api.post('/auth/register', data);
    return response.data;
  },

  login: async (data: { email: string; password: string }) => {
    const response = await api.post('/auth/login', data);
    return response.data;
  },

  me: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },

  registerPushToken: async (token: string, platform: 'ios' | 'android') => {
    const response = await api.post('/auth/push-token', { token, platform });
    return response.data;
  },
};

// Groups API
export const groupsApi = {
  list: async () => {
    const response = await api.get('/groups');
    return response.data;
  },

  create: async (data: { name: string }) => {
    const response = await api.post('/groups', data);
    return response.data;
  },

  get: async (id: string) => {
    const response = await api.get(`/groups/${id}`);
    return response.data;
  },

  addMember: async (groupId: string, userId: string) => {
    const response = await api.post(`/groups/${groupId}/members`, { userId });
    return response.data;
  },

  removeMember: async (groupId: string, userId: string) => {
    const response = await api.delete(`/groups/${groupId}/members/${userId}`);
    return response.data;
  },
};

// Messages API
export const messagesApi = {
  list: async (groupId: string, cursor?: string) => {
    const response = await api.get(`/messages/groups/${groupId}/messages`, {
      params: { cursor, limit: 50 },
    });
    return response.data;
  },

  send: async (groupId: string, content: string) => {
    const response = await api.post(`/messages/groups/${groupId}/messages`, { content });
    return response.data;
  },

  convertToTask: async (
    messageId: string,
    data: {
      title?: string;
      description?: string;
      priority?: string;
      dueDate?: string;
      assigneeId?: string;
    }
  ) => {
    const response = await api.post(`/messages/${messageId}/convert-to-task`, data);
    return response.data;
  },
};

// Tasks API
export const tasksApi = {
  list: async (groupId: string, filters?: { status?: string; assignee?: string }) => {
    const response = await api.get(`/tasks/groups/${groupId}/tasks`, { params: filters });
    return response.data;
  },

  get: async (taskId: string) => {
    const response = await api.get(`/tasks/${taskId}`);
    return response.data;
  },

  create: async (
    groupId: string,
    data: {
      title: string;
      description?: string;
      priority?: string;
      dueDate?: string;
      assigneeId?: string;
    }
  ) => {
    const response = await api.post(`/tasks/groups/${groupId}/tasks`, data);
    return response.data;
  },

  update: async (
    taskId: string,
    data: {
      title?: string;
      description?: string;
      status?: string;
      priority?: string;
      dueDate?: string | null;
      assigneeId?: string | null;
    }
  ) => {
    const response = await api.patch(`/tasks/${taskId}`, data);
    return response.data;
  },

  delete: async (taskId: string) => {
    const response = await api.delete(`/tasks/${taskId}`);
    return response.data;
  },
};
