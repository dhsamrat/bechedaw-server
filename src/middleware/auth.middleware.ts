
import type { Request, Response, NextFunction } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { ObjectId } from "mongodb";
import { auth } from "../config/auth.js";
import { getDB } from "../config/db.js";

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "You must be logged in to access this resource.",
      });
    }

    const userId = String(session.user.id);
    const userCollection = getDB().collection("user");

const currentUser = ObjectId.isValid(userId)
  ? await userCollection.findOne({ _id: new ObjectId(userId) })
  : await userCollection.findOne({ _id: userId } as never);
    if (currentUser?.isBlocked === true) {
      return res.status(403).json({
        success: false,
        message: "Your account has been blocked. Please contact support.",
      });
    }

    res.locals.user = {
      ...session.user,
      ...(currentUser || {}),
      id: userId,
    };

    next();
  } catch (error) {
    next(error);
  }
};

export const requireBuyer = (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  const user = res.locals.user;

  if (!user || user.role !== "user") {
    return res.status(403).json({
      success: false,
      message: "Only buyers can access this resource.",
    });
  }

  next();
};

export const requireSeller = (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  const user = res.locals.user;

  if (!user || user.role !== "seller") {
    return res.status(403).json({
      success: false,
      message: "Only sellers can access this resource.",
    });
  }

  if (user.sellerStatus !== "approved") {
    return res.status(403).json({
      success: false,
      message: "Your seller account is not approved yet.",
    });
  }

  next();
};

export const requireAdmin = (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  const user = res.locals.user;

  if (!user || user.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Only administrators can access this resource.",
    });
  }

  next();
};
