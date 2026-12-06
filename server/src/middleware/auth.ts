import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthPayload {
  userId: string;
  email: string;
  role: 'TUTOR' | 'STUDENT';
  tutorProfileId?: string;
  studentProfileId?: string;
}

export interface AuthedRequest extends Request {
  user?: AuthPayload;
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-prod';

// Выдаём пользователю JWT-пропуск на 7 дней после входа
export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

// Middleware-охранник: проверяет, что в запросе есть валидный JWT-токен (иначе 401)
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }

  try {
    const token = header.slice(7);
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    // Сохраняем данные из токена в req.user, чтобы маршруты знали кто пришёл
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Недействительный или истекший токен' });
  }
}

// RBAC-проверка роли: не пускаем ученика в ручки репетитора и наоборот (иначе 403 Forbidden)
export function requireRole(role: 'TUTOR' | 'STUDENT') {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Требуется авторизация' });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({ error: 'Недостаточно прав для этого действия' });
      return;
    }
    next();
  };
}
