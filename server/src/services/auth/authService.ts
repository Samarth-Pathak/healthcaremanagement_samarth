import { prisma } from '../../config/db.js';
import { env } from '../../config/env.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { BadRequestError, ConflictError, UnauthorizedError } from '../../utils/errors.js';
import { RegisterInput, LoginInput } from '../../validators/authValidator.js';

export interface TokenPayload {
  userId: string;
  email: string;
  role: Role;
  patientProfileId?: string;
  doctorProfileId?: string;
}

export class AuthService {
  /**
   * Register a new user with their role-specific profile
   */
  static async register(data: RegisterInput) {
    const existing = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existing) {
      throw new ConflictError('EMAIL_EXISTS', 'A user with this email address already exists.');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: data.email,
          passwordHash,
          role: data.role,
        },
      });

      if (data.role === Role.PATIENT) {
        await tx.patientProfile.create({
          data: {
            userId: newUser.id,
            name: data.name,
            phone: data.phone,
            dateOfBirth: data.dateOfBirth,
            gender: data.gender,
          },
        });
      } else if (data.role === Role.DOCTOR) {
        await tx.doctorProfile.create({
          data: {
            userId: newUser.id,
            name: data.name,
            specialization: data.specialization || 'General Medicine',
            bio: data.bio,
            slotDurationMinutes: data.slotDurationMinutes || 30,
          },
        });
      }

      return newUser;
    });

    return this.getUserWithProfile(user.id);
  }

  /**
   * Authenticate credentials and return signed JWT + profile
   */
  static async login(data: LoginInput) {
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        patientProfile: true,
        doctorProfile: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const isMatch = await bcrypt.compare(data.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const payload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      patientProfileId: user.patientProfile?.id,
      doctorProfileId: user.doctorProfile?.id,
    };

    const token = jwt.sign(payload, env.JWT_SECRET, {
      expiresIn: '7d',
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        patientProfile: user.patientProfile,
        doctorProfile: user.doctorProfile,
      },
    };
  }

  /**
   * Fetch full user profile with related records
   */
  static async getUserWithProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        patientProfile: true,
        doctorProfile: {
          include: {
            workingHours: true,
          },
        },
        calendarConnection: {
          select: {
            provider: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedError('AUTH_USER_NOT_FOUND', 'User session is no longer valid.');
    }

    return user;
  }
}
