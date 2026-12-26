
import type { Request, Response, NextFunction } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { getDB } from "../config/db.js";
import type { Review } from "../models/review.model.js";

const getReviews = () => getDB().collection<Review>("reviews");
const getOrders = () => getDB().collection("orders");

// Express 5 route params can be string | string[].
const getRouteParam = (
  value: string | string[] | undefined,
): string | undefined => {
  return Array.isArray(value) ? value[0] : value;
};

const reviewSchema = z.object({
  orderId: z.string().refine(ObjectId.isValid, "Invalid order ID."),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
});

const isBuyerCapable = (role: unknown) =>
  role === "user" || role === "seller";

// Submit a review for a delivered order
export const createReview = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    if (!isBuyerCapable(user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only buyers can submit reviews.",
      });
    }

    const validation = reviewSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid review information.",
        errors: validation.error.flatten(),
      });
    }

    const { orderId, rating, comment } = validation.data;
    const buyerId = String(user.id);

    const order = await getOrders().findOne({
      _id: new ObjectId(orderId),
      buyerId,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    if (order.status !== "delivered" || order.paymentStatus !== "paid") {
      return res.status(400).json({
        success: false,
        message: "You can review only paid and delivered orders.",
      });
    }

    // Prevent duplicate reviews for the same order.
    await getReviews().createIndex(
      { orderId: 1 },
      { unique: true },
    );

    const now = new Date();

    const review: Review = {
      orderId,
      productId: String(order.productId),
      productName: String(order.productName),
      productImage: String(order.productImage || ""),
      buyerId,
      buyerName: String(user.name || user.email || "Buyer"),
      sellerId: String(order.sellerId),
      rating,
      comment,
      createdAt: now,
      updatedAt: now,
    };

    const result = await getReviews().insertOne(review);

    return res.status(201).json({
      success: true,
      message: "Your review has been submitted successfully.",
      data: {
        ...review,
        _id: result.insertedId,
      },
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this order.",
      });
    }

    next(error);
  }
};

// Get reviews submitted by the logged-in buyer
export const getMyReviews = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    if (!isBuyerCapable(user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only buyers can access their reviews.",
      });
    }

    const reviews = await getReviews()
      .find({ buyerId: String(user.id) })
      .sort({ createdAt: -1 })
      .toArray();

    return res.status(200).json({
      success: true,
      data: reviews,
    });
  } catch (error) {
    next(error);
  }
};

// Check whether the logged-in buyer has reviewed an order
export const getOrderReview = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;
    const orderId = getRouteParam(req.params.orderId);

    if (!isBuyerCapable(user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only buyers can access order reviews.",
      });
    }

    if (!orderId || !ObjectId.isValid(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const order = await getOrders().findOne({
      _id: new ObjectId(orderId),
      buyerId: String(user.id),
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    const review = await getReviews().findOne({
      orderId,
      buyerId: String(user.id),
    });

    return res.status(200).json({
      success: true,
      data: review,
    });
  } catch (error) {
    next(error);
  }
};

// Admin: Get all reviews
export const getAllReviews = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reviews = await getReviews()
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return res.status(200).json({
      success: true,
      data: reviews,
    });
  } catch (error) {
    next(error);
  }
};

// Admin: Delete an abusive or fraudulent review
export const deleteReview = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reviewId = getRouteParam(req.params.reviewId);

    if (!reviewId || !ObjectId.isValid(reviewId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid review ID.",
      });
    }

    const result = await getReviews().deleteOne({
      _id: new ObjectId(reviewId),
    });

    if (!result.deletedCount) {
      return res.status(404).json({
        success: false,
        message: "Review not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Review deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};



// Public: Get product reviews and seller rating
export const getProductReviews = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const productId = getRouteParam(req.params.productId);

    if (!productId || !ObjectId.isValid(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const reviews = await getReviews()
      .find({ productId })
      .sort({ createdAt: -1 })
      .toArray();

    const totalReviews = reviews.length;

    const averageRating =
      totalReviews > 0
        ? Number(
            (
              reviews.reduce((sum, review) => sum + review.rating, 0) /
              totalReviews
            ).toFixed(1),
          )
        : 0;

    let sellerRating = {
      averageRating: 0,
      totalReviews: 0,
    };

    // Calculate the seller's overall rating using all their reviews.
    const sellerId = reviews[0]?.sellerId;

    if (sellerId) {
      const sellerStats = await getReviews()
        .aggregate([
          { $match: { sellerId } },
          {
            $group: {
              _id: "$sellerId",
              averageRating: { $avg: "$rating" },
              totalReviews: { $sum: 1 },
            },
          },
        ])
        .toArray();

      if (sellerStats.length > 0) {
        sellerRating = {
          averageRating: Number(
            sellerStats[0].averageRating.toFixed(1),
          ),
          totalReviews: sellerStats[0].totalReviews,
        };
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        reviews,
        summary: {
          averageRating,
          totalReviews,
        },
        sellerRating,
      },
    });
  } catch (error) {
    next(error);
  }
};