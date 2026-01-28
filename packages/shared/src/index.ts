// User types
export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  lastSeenAt: string;
  createdAt: string;
}

export interface UserWithToken {
  user: User;
  token: string;
  refreshToken: string;
}

// Group types
export interface Group {
  id: string;
  name: string;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  members?: GroupMember[];
  lastMessage?: Message;
  unreadCount?: number;
}

export interface GroupMember {
  id: string;
  userId: string;
  user: User;
  groupId: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
}

// Message types
export type MessageType = 'text' | 'task_created' | 'task_completed';

export interface Message {
  id: string;
  groupId: string;
  senderId: string;
  sender: User;
  content: string;
  type: MessageType;
  createdAt: string;
  linkedTaskId?: string;
  linkedTask?: Task;
}

// Task types
export type TaskStatus = 'open' | 'in_progress' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface Task {
  id: string;
  groupId: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
  completedAt?: string;
  creatorId: string;
  creator: User;
  assigneeId?: string;
  assignee?: User;
  sourceMessageId?: string;
  createdAt: string;
  updatedAt: string;
}

// API Request/Response types
export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface CreateGroupRequest {
  name: string;
}

export interface CreateTaskRequest {
  title: string;
  description?: string;
  priority?: TaskPriority;
  dueDate?: string;
  assigneeId?: string;
}

export interface ConvertToTaskRequest {
  title?: string;
  description?: string;
  priority?: TaskPriority;
  dueDate?: string;
  assigneeId?: string;
}

export interface UpdateTaskRequest {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string;
  assigneeId?: string;
}

// Socket event types
export interface SendMessagePayload {
  groupId: string;
  content: string;
  tempId: string;
}

export interface TypingPayload {
  groupId: string;
  userId: string;
  userName: string;
}

export interface TaskUpdatePayload {
  taskId: string;
  updates: UpdateTaskRequest;
}

// Pagination
export interface PaginatedResponse<T> {
  data: T[];
  nextCursor?: string;
  hasMore: boolean;
}
