import type { Request, Response, NextFunction } from "express";
import { getDB } from "../config/db.js";
import { ObjectId } from "mongodb";
import { z } from "zod";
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

// Get logged-in buyer's orders
export const getMyOrders = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    const orders = await getDB()
      .collection<Order>("orders")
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

// Create a new order from an approved and active product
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
        message: "Product is unavailable or not approved.",
      });
    }

    if (product.sellerId === user.id) {
      return res.status(400).json({
        success: false,
        message: "You cannot purchase your own product.",
      });
    }

    const now = new Date();
    const unitPrice = Number(product.price);

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product price.",
      });
    }

    const order: Order = {
      buyerId: user.id,
      sellerId: product.sellerId,
      productId,
      productName: product.name,
      productImage: product.image,
      quantity,
      unitPrice,
      totalPrice: unitPrice * quantity,
      status: "pending",
      paymentStatus: "unpaid",
      shippingAddress,
      createdAt: now,
      updatedAt: now,
    };

    const result = await getDB()
      .collection<Order>("orders")
      .insertOne(order);

    res.status(201).json({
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

// Get a single order owned by the logged-in buyer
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

    const order = await getDB()
      .collection<Order>("orders")
      .findOne({
        _id: new ObjectId(orderId),
        buyerId: user.id,
      });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    res.status(200).json({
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

    const result = await getDB().collection<Order>("orders").updateOne(
      {
        _id: new ObjectId(orderId),
        buyerId: user.id,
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

    if (result.matchedCount === 0) {
      return res.status(400).json({
        success: false,
        message: "This order cannot be cancelled.",
      });
    }

    res.status(200).json({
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

    const result = await getDB().collection<Order>("orders").updateOne(
      {
        _id: new ObjectId(orderId),
        buyerId: user.id,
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

    if (result.matchedCount === 0) {
      return res.status(400).json({
        success: false,
        message: "Only paid and shipped orders can be marked as delivered.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Order marked as delivered successfully.",
    });
  } catch (error) {
    next(error);
  }
};