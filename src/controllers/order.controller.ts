
import type { Request, Response, NextFunction } from "express";
import Stripe from "stripe";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { getDB } from "../config/db.js";
import type { Order } from "../models/order.model.js";

const orderSchema = z.object({
  productId: z.string().refine((value) => ObjectId.isValid(value), {
    message: "Invalid product ID.",
  }),
  quantity: z.number().int().min(1).max(10).default(1),
  shippingAddress: z.object({
    fullName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(8).max(20),
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(100),
  }),
});

const isValidId = (id: unknown): id is string =>
  typeof id === "string" && ObjectId.isValid(id);

const getOrders = () => getDB().collection<Order>("orders");

// Get logged-in buyer's orders
export const getMyOrders = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    const orders = await getOrders()
      .find({ buyerId: String(user.id) })
      .sort({ createdAt: -1 })
      .toArray();

    return res.status(200).json({
      success: true,
      message: "Orders retrieved successfully.",
      data: orders,
    });
  } catch (error) {
    next(error);
  }
};

// Create a new order
export const createOrder = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    if (!user || !["user", "seller"].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only buyers and approved sellers can place orders.",
      });
    }

    const validation = orderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order information.",
        errors: validation.error.flatten(),
      });
    }

    const { productId, quantity, shippingAddress } = validation.data;

    const product = await getDB().collection("products").findOne({
      _id: new ObjectId(productId),
      status: "approved",
      isActive: true,
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product is unavailable or not approved.",
      });
    }

    if (String(product.sellerId) === String(user.id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot purchase your own product.",
      });
    }

    const unitPrice = Number(product.price);

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product price.",
      });
    }

    const now = new Date();

    const order: Order = {
      buyerId: String(user.id),
      sellerId: String(product.sellerId),
      productId,
      productName: String(product.name),
      productImage: String(product.image || ""),
      quantity,
      unitPrice,
      totalPrice: unitPrice * quantity,
      status: "pending",
      paymentStatus: "unpaid",
      sellerStatus: "pending",
      shippingAddress,
      createdAt: now,
      updatedAt: now,
    };

    const result = await getOrders().insertOne(order);

    return res.status(201).json({
      success: true,
      message: "Order created successfully. Proceed to payment.",
      data: {
        ...order,
        _id: result.insertedId,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get a single order owned by the buyer
export const getMyOrderById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const orderId = req.params.orderId;

    if (!isValidId(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const user = res.locals.user;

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

    return res.status(200).json({
      success: true,
      message: "Order retrieved successfully.",
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

// Cancel an unpaid pending order
export const cancelOrder = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const orderId = req.params.orderId;

    if (!isValidId(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const user = res.locals.user;

    const result = await getOrders().updateOne(
      {
        _id: new ObjectId(orderId),
        buyerId: String(user.id),
        status: "pending",
        paymentStatus: { $in: ["unpaid", "failed"] },
      },
      {
        $set: {
          status: "cancelled",
          updatedAt: new Date(),
        },
      },
    );

    if (!result.modifiedCount) {
      return res.status(400).json({
        success: false,
        message: "This order cannot be cancelled.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// Buyer confirms delivery after seller ships the product
export const markOrderDelivered = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const orderId = req.params.orderId;

    if (!isValidId(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const user = res.locals.user;

    const result = await getOrders().updateOne(
      {
        _id: new ObjectId(orderId),
        buyerId: String(user.id),
        status: "shipped",
        paymentStatus: "paid",
      },
      {
        $set: {
          status: "delivered",
          updatedAt: new Date(),
        },
      },
    );

    if (!result.modifiedCount) {
      return res.status(400).json({
        success: false,
        message: "Only paid and shipped orders can be marked as delivered.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Order marked as delivered successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// Get seller's incoming orders
export const getSellerOrders = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    const orders = await getOrders()
      .find({ sellerId: String(user.id) })
      .sort({ createdAt: -1 })
      .toArray();

    return res.status(200).json({
      success: true,
      message: "Seller orders retrieved successfully.",
      data: orders,
    });
  } catch (error) {
    next(error);
  }
};

// Get seller dashboard statistics
export const getSellerStats = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    const result = await getOrders()
      .aggregate([
        {
          $match: {
            sellerId: String(user.id),
          },
        },
        {
          $group: {
            _id: null,

            totalOrders: {
              $sum: 1,
            },

            pendingOrders: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      { $ifNull: ["$sellerStatus", "pending"] },
                      ["pending"],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            acceptedOrders: {
              $sum: {
                $cond: [{ $eq: ["$sellerStatus", "accepted"] }, 1, 0],
              },
            },

            shippedOrders: {
              $sum: {
                $cond: [{ $eq: ["$status", "shipped"] }, 1, 0],
              },
            },

            deliveredOrders: {
              $sum: {
                $cond: [{ $eq: ["$status", "delivered"] }, 1, 0],
              },
            },

            totalEarnings: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$paymentStatus", "paid"] },
                      { $not: [{ $in: ["$status", ["cancelled", "refunded"]] }] },
                      { $ne: ["$sellerStatus", "rejected"] },
                    ],
                  },
                  "$totalPrice",
                  0,
                ],
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            totalOrders: 1,
            pendingOrders: 1,
            acceptedOrders: 1,
            shippedOrders: 1,
            deliveredOrders: 1,
            totalEarnings: 1,
          },
        },
      ])
      .toArray();

    const stats = result[0] || {
      totalOrders: 0,
      pendingOrders: 0,
      acceptedOrders: 0,
      shippedOrders: 0,
      deliveredOrders: 0,
      totalEarnings: 0,
    };

    return res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

// Accept, reject or ship a seller order
export const updateSellerOrderStatus = async (
  req: Request,
  res: Response,
) => {
  try {
    const user = res.locals.user;
    const orderId = req.params.orderId;
    const { action } = req.body as {
      action?: "accept" | "reject" | "ship";
    };

    if (!isValidId(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    if (!["accept", "reject", "ship"].includes(String(action))) {
      return res.status(400).json({
        success: false,
        message: "Action must be accept, reject or ship.",
      });
    }

    const orders = getOrders();
    const sellerId = String(user.id);
    const objectId = new ObjectId(orderId);

    const order = await orders.findOne({
      _id: objectId,
      sellerId,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    const sellerStatus = order.sellerStatus || "pending";

    if (order.paymentStatus !== "paid") {
      return res.status(400).json({
        success: false,
        message: "Only paid orders can be processed.",
      });
    }

    // ACCEPT
    if (action === "accept") {
      if (sellerStatus !== "pending" || order.status !== "confirmed") {
        return res.status(400).json({
          success: false,
          message: "This order cannot be accepted.",
        });
      }

      const result = await orders.updateOne(
        {
          _id: objectId,
          sellerId,
          paymentStatus: "paid",
          status: "confirmed",
          $or: [
            { sellerStatus: "pending" },
            { sellerStatus: { $exists: false } },
          ],
        },
        {
          $set: {
            sellerStatus: "accepted",
            updatedAt: new Date(),
          },
        },
      );

      if (!result.modifiedCount) {
        return res.status(409).json({
          success: false,
          message: "Order status has already changed.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Order accepted successfully.",
      });
    }

    // SHIP
    if (action === "ship") {
      if (sellerStatus !== "accepted" || order.status !== "confirmed") {
        return res.status(400).json({
          success: false,
          message: "Accept the order before shipping it.",
        });
      }

      const result = await orders.updateOne(
        {
          _id: objectId,
          sellerId,
          paymentStatus: "paid",
          sellerStatus: "accepted",
          status: "confirmed",
        },
        {
          $set: {
            status: "shipped",
            updatedAt: new Date(),
          },
        },
      );

      if (!result.modifiedCount) {
        return res.status(409).json({
          success: false,
          message: "Order status has already changed.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Order marked as shipped.",
      });
    }

    // REJECT AND REFUND
    if (sellerStatus !== "pending" || order.status !== "confirmed") {
      return res.status(400).json({
        success: false,
        message: "Only pending orders can be rejected.",
      });
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return res.status(500).json({
        success: false,
        message: "Stripe is not configured.",
      });
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

    let paymentIntentId = order.stripePaymentIntentId;

    if (!paymentIntentId && order.stripeCheckoutSessionId) {
      const session = await stripe.checkout.sessions.retrieve(
        order.stripeCheckoutSessionId,
      );

      if (session.payment_status !== "paid") {
        return res.status(400).json({
          success: false,
          message: "Stripe payment has not been verified.",
        });
      }

      paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id;
    }

    if (!paymentIntentId) {
      return res.status(409).json({
        success: false,
        message: "Payment reference is missing. Contact administrator.",
      });
    }

    const refund = await stripe.refunds.create(
      {
        payment_intent: paymentIntentId,
        reason: "requested_by_customer",
      },
      {
        idempotencyKey: `seller-reject-${orderId}`,
      },
    );

    const refundSucceeded = refund.status === "succeeded";
    const now = new Date();

    const updateResult = await orders.updateOne(
      {
        _id: objectId,
        sellerId,
        paymentStatus: "paid",
        status: "confirmed",
        $or: [
          { sellerStatus: "pending" },
          { sellerStatus: { $exists: false } },
        ],
      },
      {
        $set: {
          sellerStatus: "rejected",
          status: "cancelled",
          paymentStatus: refundSucceeded ? "refunded" : "paid",
          stripePaymentIntentId: paymentIntentId,
          stripeRefundId: refund.id,
          refundStatus: refund.status || "pending",
          ...(refundSucceeded ? { refundedAt: now } : {}),
          updatedAt: now,
        },
      },
    );

    if (!updateResult.modifiedCount) {
      return res.status(409).json({
        success: false,
        message:
          "Refund was requested but the order could not be updated. Contact administrator.",
      });
    }

    const paymentFilter = order.stripeCheckoutSessionId
      ? {
          $or: [
            { stripeSessionId: order.stripeCheckoutSessionId },
            { paymentIntentId },
          ],
        }
      : { paymentIntentId };

    await getDB().collection("payments").updateOne(
      paymentFilter,
      {
        $set: {
          status: refundSucceeded ? "refunded" : "refund_pending",
          refundId: refund.id,
          updatedAt: now,
        },
      },
    );

    return res.status(refundSucceeded ? 200 : 202).json({
      success: true,
      message: refundSucceeded
        ? "Order rejected and refund completed."
        : "Order rejected. Stripe refund is still processing.",
      data: {
        refundId: refund.id,
        refundStatus: refund.status,
      },
    });
  } catch (error) {
    console.error("Update seller order status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update seller order status.",
    });
  }
};
