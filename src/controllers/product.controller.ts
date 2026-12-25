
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

// Validate product ID
const isValidProductId = (productId: unknown): productId is string =>
  typeof productId === "string" && ObjectId.isValid(productId);

// Get all approved and active products
export const getProducts = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const products = await getDB()
      .collection("products")
      .find({ status: "approved", isActive: true })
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

    const products = await getDB()
      .collection("products")
      .find({ sellerId: user.id })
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

// Get a single approved product by ID
export const getProductById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const productId = req.params.productId;

    if (!isValidProductId(productId)) {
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
      data: { ...product, _id: result.insertedId },
    });
  } catch (error) {
    next(error);
  }
};

// Update seller's own product
export const updateProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const productId = req.params.productId;

    if (!isValidProductId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const validation = productSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid product information.",
        errors: validation.error.flatten(),
      });
    }

    const user = res.locals.user;

    const result = await getDB().collection("products").updateOne(
      {
        _id: new ObjectId(productId),
        sellerId: user.id,
      },
      {
        $set: {
          ...validation.data,
          status: "pending",
          isActive: false,
          updatedAt: new Date(),
        },
      },
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Product not found or you do not own this product.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Product updated and submitted for admin approval.",
    });
  } catch (error) {
    next(error);
  }
};

// Delete seller's own product
export const deleteProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const productId = req.params.productId;

    if (!isValidProductId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const user = res.locals.user;

    const result = await getDB().collection("products").deleteOne({
      _id: new ObjectId(productId),
      sellerId: user.id,
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Product not found or you do not own this product.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Product deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// Activate or deactivate an approved product
export const toggleProductAvailability = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const productId = req.params.productId;

    if (!isValidProductId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const validation = z.object({
      isActive: z.boolean(),
    }).safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false.",
      });
    }

    const user = res.locals.user;

    const result = await getDB().collection("products").updateOne(
      {
        _id: new ObjectId(productId),
        sellerId: user.id,
        status: "approved",
      },
      {
        $set: {
          isActive: validation.data.isActive,
          updatedAt: new Date(),
        },
      },
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Approved product not found or you do not own this product.",
      });
    }

    res.status(200).json({
      success: true,
      message: validation.data.isActive
        ? "Product activated successfully."
        : "Product deactivated successfully.",
    });
  } catch (error) {
    next(error);
  }
};
