
import type { Request, Response, NextFunction } from "express";
import { getDB } from "../config/db.js";
import { ObjectId } from "mongodb";

const db = () => getDB();
const idOf = (value: unknown): string | null =>
  typeof value === "string" && ObjectId.isValid(value) ? value : null;

const sendError = (res: Response, status: number, message: string) =>
  res.status(status).json({ success: false, message });

const pageParams = (req: Request) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  return { page, limit, skip: (page - 1) * limit };
};

// Dashboard statistics
export const getAdminStats = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const users = db().collection("user");
    const products = db().collection("products");
    const orders = db().collection("orders");
    const payments = db().collection("payments");

    const [
      totalUsers, totalSellers, totalBuyers, totalProducts,
      pendingProducts, approvedProducts, pendingSellers,
      totalOrders, paidOrders, blockedUsers, revenueResult,
    ] = await Promise.all([
      users.countDocuments(),
      users.countDocuments({ role: "seller" }),
      users.countDocuments({ role: "user" }),
      products.countDocuments(),
      products.countDocuments({ status: "pending" }),
      products.countDocuments({ status: "approved" }),
      users.countDocuments({ role: "seller", sellerStatus: "pending" }),
      orders.countDocuments(),
      orders.countDocuments({ paymentStatus: "paid" }),
      users.countDocuments({ isBlocked: true }),
      payments.aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]).toArray(),
    ]);

    res.json({
      success: true,
      data: {
        totalUsers, totalSellers, totalBuyers, totalProducts,
        pendingProducts, approvedProducts, pendingSellers,
        totalOrders, paidOrders, blockedUsers,
        totalRevenue: revenueResult[0]?.total ?? 0,
      },
    });
  } catch (error) { next(error); }
};

// Users
export const getAdminUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "");
    const blocked = String(req.query.blocked || "");

    const filter: Record<string, unknown> = {};
    if (["user", "seller", "admin"].includes(role)) filter.role = role;
    if (blocked === "true") filter.isBlocked = true;
    if (blocked === "false") filter.isBlocked = { $ne: true };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const collection = db().collection("user");
    const [data, total] = await Promise.all([
      collection.find(filter).project({
        name: 1, email: 1, role: 1, sellerStatus: 1,
        isBlocked: 1, createdAt: 1,
      }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);

    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const updateUserRole = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = idOf(req.params.userId);
    const role = req.body.role;
    if (!userId) return sendError(res, 400, "Invalid user ID.");
    if (!["user", "seller", "admin"].includes(role)) return sendError(res, 400, "Invalid role.");
    if (String(res.locals.user.id) === userId) return sendError(res, 400, "You cannot change your own role.");

    const collection = db().collection("user");
    const target = await collection.findOne({ _id: new ObjectId(userId) });
    if (!target) return sendError(res, 404, "User not found.");

    if (target.role === "admin" && role !== "admin") {
      const adminCount = await collection.countDocuments({ role: "admin" });
      if (adminCount <= 1) return sendError(res, 400, "The last administrator cannot be demoted.");
    }

    await collection.updateOne(
      { _id: new ObjectId(userId) },
      { $set: {
        role,
        ...(role === "seller" && !target.sellerStatus ? { sellerStatus: "approved" } : {}),
        updatedAt: new Date(),
      } },
    );
    res.json({ success: true, message: "User role updated successfully." });
  } catch (error) { next(error); }
};

export const updateUserBlockStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = idOf(req.params.userId);
    const isBlocked = req.body.isBlocked;
    if (!userId) return sendError(res, 400, "Invalid user ID.");
    if (typeof isBlocked !== "boolean") return sendError(res, 400, "isBlocked must be true or false.");
    if (String(res.locals.user.id) === userId) return sendError(res, 400, "You cannot block your own account.");

    const collection = db().collection("user");
    const target = await collection.findOne({ _id: new ObjectId(userId) });
    if (!target) return sendError(res, 404, "User not found.");

    if (target.role === "admin" && isBlocked) {
      const adminCount = await collection.countDocuments({ role: "admin", isBlocked: { $ne: true } });
      if (adminCount <= 1) return sendError(res, 400, "The last active administrator cannot be blocked.");
    }

    await collection.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { isBlocked, updatedAt: new Date() } },
    );
    res.json({ success: true, message: isBlocked ? "User blocked." : "User unblocked." });
  } catch (error) { next(error); }
};

// Sellers
export const getPendingSellers = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const sellers = await db().collection("user").find({
      role: "seller", sellerStatus: "pending",
    }).project({ name: 1, email: 1, sellerStatus: 1, createdAt: 1 })
      .sort({ createdAt: -1 }).toArray();
    res.json({ success: true, data: sellers });
  } catch (error) { next(error); }
};

export const getAdminSellers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const status = String(req.query.status || "");
    const filter: Record<string, unknown> = { role: "seller" };
    if (["pending", "approved", "rejected", "suspended"].includes(status)) filter.sellerStatus = status;
    const collection = db().collection("user");
    const [data, total] = await Promise.all([
      collection.find(filter).project({ name: 1, email: 1, sellerStatus: 1, isBlocked: 1, createdAt: 1 })
        .sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const updateSellerStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sellerId = idOf(req.params.sellerId);
    const status = req.body.status;
    if (!sellerId) return sendError(res, 400, "Invalid seller ID.");
    if (!["approved", "rejected", "suspended"].includes(status)) {
      return sendError(res, 400, "Invalid seller status.");
    }
    const result = await db().collection("user").updateOne(
      { _id: new ObjectId(sellerId), role: "seller" },
      { $set: { sellerStatus: status, updatedAt: new Date() } },
    );
    if (!result.matchedCount) return sendError(res, 404, "Seller not found.");
    res.json({ success: true, message: `Seller ${status} successfully.` });
  } catch (error) { next(error); }
};

// Products
export const getPendingProducts = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const products = await db().collection("products").find({
      status: "pending", isActive: false,
    }).sort({ createdAt: -1 }).toArray();
    res.json({ success: true, data: products });
  } catch (error) { next(error); }
};

export const getAdminProducts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const status = String(req.query.status || "");
    const search = String(req.query.search || "").trim();
    const filter: Record<string, unknown> = {};
    if (["pending", "approved", "rejected"].includes(status)) filter.status = status;
    if (search) filter.name = { $regex: search, $options: "i" };
    const collection = db().collection("products");
    const [data, total] = await Promise.all([
      collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const updateProductStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const productId = idOf(req.params.productId);
    const status = req.body.status;
    if (!productId) return sendError(res, 400, "Invalid product ID.");
    if (!["approved", "rejected"].includes(status)) return sendError(res, 400, "Status must be approved or rejected.");

    const result = await db().collection("products").updateOne(
      { _id: new ObjectId(productId), status: "pending" },
      { $set: { status, isActive: status === "approved" ? false : false, updatedAt: new Date() } },
    );
    if (!result.matchedCount) return sendError(res, 404, "Pending product not found.");
    res.json({ success: true, message: `Product ${status} successfully. Seller must activate an approved listing.` });
  } catch (error) { next(error); }
};

// Orders
export const getAdminOrders = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const status = String(req.query.status || "");
    const filter: Record<string, unknown> = {};
    if (["pending", "confirmed", "shipped", "delivered", "cancelled", "refunded"].includes(status)) filter.status = status;
    const collection = db().collection("orders");
    const [data, total] = await Promise.all([
      collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const updateAdminOrderStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orderId = idOf(req.params.orderId);
    const status = req.body.status;
    if (!orderId) return sendError(res, 400, "Invalid order ID.");
    if (!["confirmed", "shipped", "delivered", "cancelled", "refunded"].includes(status)) {
      return sendError(res, 400, "Invalid order status.");
    }
    const collection = db().collection("orders");
    const order = await collection.findOne({ _id: new ObjectId(orderId) });
    if (!order) return sendError(res, 404, "Order not found.");
    if (["cancelled", "refunded"].includes(status) && order.paymentStatus === "paid" && status === "cancelled") {
      return sendError(res, 400, "Paid orders must follow the refund workflow.");
    }
    await collection.updateOne(
      { _id: new ObjectId(orderId) },
      { $set: { status, updatedAt: new Date() } },
    );
    res.json({ success: true, message: "Order status updated." });
  } catch (error) { next(error); }
};

// Payments / transactions
export const getAdminTransactions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const status = String(req.query.status || "");
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    const collection = db().collection("payments");
    const [data, total] = await Promise.all([
      collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(filter),
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

// Categories (existing product.category remains a string for compatibility)
export const getAdminCategories = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const collection = db().collection("categories");
    const stored = await collection.find({}).sort({ name: 1 }).toArray();
    const existing = new Set(stored.map((item) => String(item.name).toLowerCase()));
    const productCategories = await db().collection("products").distinct("category");
    const legacy = productCategories
      .filter((name) => typeof name === "string" && !existing.has(name.toLowerCase()))
      .map((name) => ({ _id: `legacy-${name}`, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), isActive: true, legacy: true }));
    res.json({ success: true, data: [...stored, ...legacy] });
  } catch (error) { next(error); }
};

export const createAdminCategory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
    if (name.length < 2 || name.length > 60) return sendError(res, 400, "Category name must be 2–60 characters.");
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const collection = db().collection("categories");
    if (await collection.findOne({ name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } })) {
      return sendError(res, 409, "Category already exists.");
    }
    const result = await collection.insertOne({ name, slug, description, isActive: true, createdAt: new Date(), updatedAt: new Date() });
    res.status(201).json({ success: true, message: "Category created.", data: { _id: result.insertedId, name, slug, description, isActive: true } });
  } catch (error) { next(error); }
};

export const updateAdminCategory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const categoryId = idOf(req.params.categoryId);
    if (!categoryId) return sendError(res, 400, "Invalid category ID.");
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof req.body.name === "string") {
      const name = req.body.name.trim();
      if (name.length < 2 || name.length > 60) return sendError(res, 400, "Invalid category name.");
      updates.name = name;
      updates.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }
    if (typeof req.body.description === "string") updates.description = req.body.description.trim();
    if (typeof req.body.isActive === "boolean") updates.isActive = req.body.isActive;
    const result = await db().collection("categories").updateOne(
      { _id: new ObjectId(categoryId) }, { $set: updates },
    );
    if (!result.matchedCount) return sendError(res, 404, "Category not found.");
    res.json({ success: true, message: "Category updated." });
  } catch (error) { next(error); }
};

export const deleteAdminCategory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const categoryId = idOf(req.params.categoryId);
    if (!categoryId) return sendError(res, 400, "Invalid category ID.");
    const category = await db().collection("categories").findOne({ _id: new ObjectId(categoryId) });
    if (!category) return sendError(res, 404, "Category not found.");
    const inUse = await db().collection("products").countDocuments({ category: category.name });
    if (inUse > 0) return sendError(res, 409, "This category is used by existing products. Deactivate it instead.");
    await db().collection("categories").deleteOne({ _id: new ObjectId(categoryId) });
    res.json({ success: true, message: "Category deleted." });
  } catch (error) { next(error); }
};
