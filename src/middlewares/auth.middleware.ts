import type { NextFunction, Request, Response } from "express";
import { findUserById } from "../services/auth.service.ts";
import type { AuthenticatedRequest } from "../types/auth.ts";
import { decodeToken, extractToken } from "../utils/auth.ts";

export async function verifyToken(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({
      message: "Token tidak ditemukan",
    });
  }

  const payload = decodeToken(token);

  if (!payload) {
    return res.status(401).json({
      message: "Token tidak valid atau kadaluarsa",
    });
  }

  try {
    const user = await findUserById(payload.id);

    if (!user) {
      return res.status(401).json({
        message: "Sesi tidak valid, silakan login kembali",
      });
    }

    (req as AuthenticatedRequest).user = user;
    next();
  } catch (error) {
    next(error);
  }
}
