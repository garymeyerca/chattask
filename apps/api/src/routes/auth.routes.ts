import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/database';
import { AppError } from '../middleware/error.middleware';
import {
  authMiddleware,
  AuthRequest,
  generateToken,
  generateRefreshToken,
} from '../middleware/auth.middleware';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  displayName: z.string().min(1).max(50),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const pushTokenSchema = z.object({
  token: z.string(),
  platform: z.enum(['ios', 'android']),
});

// Register
router.post('/register', async (req, res, next) => {
  try {
    const { email, password, displayName } = registerSchema.parse(req.body);

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new AppError(400, 'Email already registered');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName,
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        lastSeenAt: true,
        createdAt: true,
      },
    });

    const token = generateToken(user.id);
    const refreshToken = generateRefreshToken(user.id);

    res.status(201).json({
      user,
      token,
      refreshToken,
    });
  } catch (error) {
    next(error);
  }
});

// Login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new AppError(401, 'Invalid credentials');
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);

    if (!validPassword) {
      throw new AppError(401, 'Invalid credentials');
    }

    // Update last seen
    await prisma.user.update({
      where: { id: user.id },
      data: { lastSeenAt: new Date() },
    });

    const token = generateToken(user.id);
    const refreshToken = generateRefreshToken(user.id);

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        lastSeenAt: user.lastSeenAt,
        createdAt: user.createdAt,
      },
      token,
      refreshToken,
    });
  } catch (error) {
    next(error);
  }
});

// Get current user
router.get('/me', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        lastSeenAt: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Register push token
router.post('/push-token', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const { token, platform } = pushTokenSchema.parse(req.body);

    // Upsert push token
    await prisma.pushToken.upsert({
      where: { token },
      update: {
        userId: req.userId!,
        platform,
      },
      create: {
        userId: req.userId!,
        token,
        platform,
      },
    });

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// Delete push token (logout)
router.delete('/push-token/:token', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    await prisma.pushToken.deleteMany({
      where: {
        token: req.params.token,
        userId: req.userId,
      },
    });

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
