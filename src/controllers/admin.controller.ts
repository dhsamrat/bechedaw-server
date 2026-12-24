
import type { Request, Response, NextFunction } from "express";
import { getDB } from "../config/db.js";
import { ObjectId } from "mongodb";

export const getPendingSellers = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const sellers = await getDB()
      .collection("user")
      .find({
        role: "seller",
        sellerStatus: "pending",
      })
      .project({
        name: 1,
        email: 1,
        sellerStatus: 1,
        createdAt: 1,
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Pending sellers retrieved successfully.",
      data: sellers,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSellerStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const sellerId = req.params.sellerId;
const { status } = req.body;

if (typeof sellerId !== "string" || !ObjectId.isValid(sellerId)) {
  return res.status(400).json({
    success: false,
    message: "Invalid seller ID.",
  });
}
    if (!ObjectId.isValid(sellerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid seller ID.",
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected.",
      });
    }

    const result = await getDB()
      .collection("user")
      .updateOne(
        {
          _id: new ObjectId(sellerId),
          role: "seller",
          sellerStatus: "pending",
        },
        {
          $set: {
            sellerStatus: status,
            updatedAt: new Date(),
          },
        },
      );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Pending seller not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: `Seller ${status} successfully.`,
    });
  } catch (error) {
    next(error);
  }
};


export const getPendingProducts = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const products = await getDB()
      .collection("products")
      .find({
        status: "pending",
        isActive: false,
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Pending products retrieved successfully.",
      data: products,
    });
  } catch (error) {
    next(error);
  }
};

export const updateProductStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const productId = req.params.productId;
    const { status } = req.body;

    if (
      typeof productId !== "string" ||
      !ObjectId.isValid(productId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected.",
      });
    }

    const result = await getDB()
      .collection("products")
      .updateOne(
        {
          _id: new ObjectId(productId),
          status: "pending",
        },
        {
          $set: {
            status,
            isActive: status === "approved",
            updatedAt: new Date(),
          },
        },
      );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Pending product not found.",
      });
    }

    res.status(200).json({
      success: true,
      message: `Product ${status} successfully.`,
    });
  } catch (error) {
    next(error);
  }
};