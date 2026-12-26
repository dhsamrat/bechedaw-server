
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

const isValidProductId = (productId: unknown): productId is string =>
  typeof productId === "string" && ObjectId.isValid(productId);

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseNumber = (value: unknown): number | undefined => {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

// Get approved and active products with search, filters, sorting and pagination

export const getProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const category =
      typeof req.query.category === "string" ? req.query.category.trim() : "";

    const condition =
      typeof req.query.condition === "string"
        ? req.query.condition.trim()
        : "";

    const location =
      typeof req.query.location === "string" ? req.query.location.trim() : "";

    const minPrice = parseNumber(req.query.minPrice);
    const maxPrice = parseNumber(req.query.maxPrice);

    // Reject invalid price inputs instead of silently ignoring them.
    for (const key of ["minPrice", "maxPrice"] as const) {
      const value = req.query[key];

      if (
        value !== undefined &&
        value !== "" &&
        (typeof value !== "string" ||
          parseNumber(value) === undefined)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${key}. Please enter a valid non-negative price.`,
        });
      }
    }

    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      return res.status(400).json({
        success: false,
        message: "Minimum price cannot be greater than maximum price.",
      });
    }

    const requestedPage = Math.max(
      1,
      Number.parseInt(String(req.query.page ?? "1"), 10) || 1,
    );

    const requestedLimit = Number.parseInt(
      String(req.query.limit ?? "12"),
      10,
    );

    const limit = Math.min(
      50,
      Math.max(1, Number.isFinite(requestedLimit) ? requestedLimit : 12),
    );

    const sort =
      typeof req.query.sort === "string" ? req.query.sort : "newest";

    const filter: Record<string, unknown> = {
      status: "approved",
      isActive: true,
    };

    if (search) {
      const searchRegex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { name: searchRegex },
        { description: searchRegex },
        { category: searchRegex },
      ];
    }

    if (category && category !== "All Categories") {
      filter.category = category;
    }

    if (condition && condition !== "All Conditions") {
      filter.condition = condition;
    }

    if (location) {
      filter.location = new RegExp(escapeRegex(location), "i");
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      const priceFilter: Record<string, number> = {};

      if (minPrice !== undefined) priceFilter.$gte = minPrice;
      if (maxPrice !== undefined) priceFilter.$lte = maxPrice;

      filter.price = priceFilter;
    }

    const collection = getDB().collection("products");

    const totalProducts = await collection.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalProducts / limit));
    const page = Math.min(requestedPage, totalPages);
    const skip = (page - 1) * limit;

    let products;

    if (sort === "popular") {
      // Popularity is calculated from real paid, non-cancelled orders.
      products = await collection
        .aggregate([
          { $match: filter },
          {
            $lookup: {
              from: "orders",
              let: { productId: { $toString: "$_id" } },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $eq: ["$productId", "$$productId"] },
                        { $eq: ["$paymentStatus", "paid"] },
                        {
                          $not: [
                            {
                              $in: [
                                "$status",
                                ["cancelled", "refunded"],
                              ],
                            },
                          ],
                        },
                      ],
                    },
                  },
                },
                {
                  $group: {
                    _id: null,
                    totalSold: { $sum: "$quantity" },
                  },
                },
              ],
              as: "salesData",
            },
          },
          {
            $addFields: {
              popularity: {
                $ifNull: [
                  { $arrayElemAt: ["$salesData.totalSold", 0] },
                  0,
                ],
              },
            },
          },
          { $sort: { popularity: -1, createdAt: -1, _id: -1 } },
          { $skip: skip },
          { $limit: limit },
          { $project: { salesData: 0 } },
        ])
        .toArray();
    } else {
      const sortField =
        sort === "price-asc" || sort === "price-desc"
          ? "price"
          : "createdAt";

      const sortDirection: 1 | -1 =
        sort === "price-asc" ? 1 : -1;

      products = await collection
        .find(filter)
        .sort({ [sortField]: sortDirection, _id: -1 })
        .skip(skip)
        .limit(limit)
        .toArray();
    }

    res.status(200).json({
      success: true,
      message: "Products retrieved successfully.",
      data: products,
      pagination: {
        currentPage: page,
        limit,
        totalProducts,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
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

    const validation = z
      .object({
        isActive: z.boolean(),
      })
      .safeParse(req.body);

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
