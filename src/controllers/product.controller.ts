
import type { Request, Response, NextFunction } from "express";
import { getDB } from "../config/db.js";
import { z } from "zod";
import { ObjectId } from "mongodb";

const productSchema = z.object({
  name: z.string().min(3).max(150),
  price: z.number().positive(),
  oldPrice: z.number().nonnegative(),
  category: z.string().min(2),
  condition: z.string().min(2),
  location: z.string().min(2),
  image: z.string().url(),
  description: z.string().min(10).max(2000),
});

// Get all approved and active products
export const getProducts = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const products = await getDB()
      .collection("products")
      .find({
        status: "approved",
        isActive: true,
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Products retrieved successfully.",
      data: products,
    });
  } catch (error) {
    next(error);
  }
};

// Get all products submitted by the logged-in seller
export const getMyProducts = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = res.locals.user;

    if (user.role !== "seller") {
      return res.status(403).json({
        success: false,
        message: "Only sellers can view their products.",
      });
    }

    const products = await getDB()
      .collection("products")
      .find({
        sellerId: user.id,
      })
      .sort({ createdAt: -1 })
      .toArray();

    res.status(200).json({
      success: true,
      message: "Your products retrieved successfully.",
      data: products,
    });
  } catch (error) {
    next(error);
  }
};

// Get a single product by ID
export const getProductById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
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

    res.status(200).json({
      success: true,
      message: "Product retrieved successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Create a new product
export const createProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const validation = productSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid product information.",
        errors: validation.error.flatten(),
      });
    }

    const user = res.locals.user;
    const now = new Date();

    const product = {
      ...validation.data,
      sellerId: user.id,
      status: "pending" as const,
      isActive: false,
      createdAt: now,
      updatedAt: now,
    };

    const result = await getDB()
      .collection("products")
      .insertOne(product);

    res.status(201).json({
      success: true,
      message: "Product submitted for admin approval.",
      data: {
        ...product,
        _id: result.insertedId,
      },
    });
  } catch (error) {
    next(error);
  }
};
