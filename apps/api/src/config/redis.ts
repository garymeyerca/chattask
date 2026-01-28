import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 3,
  retryDelayOnFailover: 100,
});

redis.on('error', (err) => {
  console.error('Redis connection error:', err);
});

redis.on('connect', () => {
  console.log('Redis connected');
});

// Helper functions for presence and typing
export const presenceKey = (userId: string) => `presence:${userId}`;
export const typingKey = (groupId: string) => `typing:${groupId}`;

export async function setUserOnline(userId: string): Promise<void> {
  await redis.set(presenceKey(userId), 'online', 'EX', 300); // 5 min TTL
}

export async function setUserOffline(userId: string): Promise<void> {
  await redis.del(presenceKey(userId));
}

export async function isUserOnline(userId: string): Promise<boolean> {
  const status = await redis.get(presenceKey(userId));
  return status === 'online';
}

export async function setTyping(groupId: string, userId: string): Promise<void> {
  await redis.sadd(typingKey(groupId), userId);
  await redis.expire(typingKey(groupId), 5); // Auto-expire after 5 seconds
}

export async function clearTyping(groupId: string, userId: string): Promise<void> {
  await redis.srem(typingKey(groupId), userId);
}

export async function getTypingUsers(groupId: string): Promise<string[]> {
  return redis.smembers(typingKey(groupId));
}
