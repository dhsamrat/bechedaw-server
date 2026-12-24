
import type { Request, Response, NextFunction } from "express";
import { getDB } from "../config/db.js";

export const getMyOrders = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    const orders = await getDB()
      .collection("orders")
      .find({ buyerId: user.id })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Orders retrieved successfully.",
      data: orders,
    });
  } catch (error) {
    next(error);
  }
};
