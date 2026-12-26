
import type { Request, Response, NextFunction } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";

interface WishlistUser {
  _id: ObjectId;
  wishlist?: string[];
}

// Get logged-in user's wishlist
export const getMyWishlist = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    const userData = await getDB()
      .collection<WishlistUser>("user")
      .findOne({ _id: new ObjectId(user.id) });

    const wishlistIds = userData?.wishlist || [];

    const products = await getDB()
      .collection("products")
      .find({
        _id: {
          $in: wishlistIds
            .filter((id) => ObjectId.isValid(id))
            .map((id) => new ObjectId(id)),
        },
        status: "approved",
        isActive: true,
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Wishlist retrieved successfully.",
      data: products,
      count: wishlistIds.length,
    });
  } catch (error) {
    next(error);
  }
};

// Add product to wishlist
export const addToWishlist = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;
    const productId = req.params.productId;

    if (
      typeof productId !== "string" ||
      !ObjectId.isValid(productId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await getDB()
      .collection("products")
      .findOne({
        _id: new ObjectId(productId),
        status: "approved",
        isActive: true,
      });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    await getDB()
      .collection<WishlistUser>("user")
      .updateOne(
        { _id: new ObjectId(user.id) },
        {
          $addToSet: {
            wishlist: productId,
          },
        },
      );

    res.status(200).json({
      success: true,
      message: "Product added to wishlist.",
    });
  } catch (error) {
    next(error);
  }
};

// Remove product from wishlist
export const removeFromWishlist = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;
    const productId = req.params.productId;

    if (
      typeof productId !== "string" ||
      !ObjectId.isValid(productId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    await getDB()
      .collection<WishlistUser>("user")
      .updateOne(
        { _id: new ObjectId(user.id) },
        {
          $pull: {
            wishlist: productId,
          },
        },
      );

    res.status(200).json({
      success: true,
      message: "Product removed from wishlist.",
    });
  } catch (error) {
    next(error);
  }
};
