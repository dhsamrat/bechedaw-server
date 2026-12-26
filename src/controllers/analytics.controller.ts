
import type { Request, Response, NextFunction } from "express";
import { getDB } from "../config/db.js";

const getLastSixMonths = () => {
  const months: { key: string; label: string }[] = [];
  const now = new Date();

  for (let i = 5; i >= 0; i--) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1),
    );

    months.push({
      key: date.toISOString().slice(0, 7),
      label: date.toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      }),
    });
  }

  return months;
};

export const getAdminAnalytics = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const db = getDB();
    const months = getLastSixMonths();
    const firstMonth = new Date(`${months[0].key}-01T00:00:00.000Z`);

    const [
      monthlyRevenueRaw,
      monthlyOrdersRaw,
      productStatusesRaw,
      popularCategories,
      sellerApplicationsRaw,
      sellerRevenue,
    ] = await Promise.all([
      // Revenue is stored in BDT in orders.totalPrice.
      // Only paid orders with a verified paidAt timestamp are included.
      db.collection("orders").aggregate([
        {
          $match: {
            paymentStatus: "paid",
            status: { $nin: ["cancelled", "refunded"] },
            paidAt: { $gte: firstMonth },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$paidAt",
                timezone: "UTC",
              },
            },
            revenue: { $sum: "$totalPrice" },
            paidOrders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        {
          $project: {
            _id: 0,
            month: "$_id",
            revenue: 1,
            paidOrders: 1,
          },
        },
      ]).toArray(),

      // Orders created per month.
      db.collection("orders").aggregate([
        {
          $match: {
            createdAt: { $gte: firstMonth },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        {
          $project: {
            _id: 0,
            month: "$_id",
            orders: 1,
          },
        },
      ]).toArray(),

      // Listing status distribution.
      db.collection("products").aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        {
          $project: {
            _id: 0,
            status: "$_id",
            count: 1,
          },
        },
      ]).toArray(),

      // Popular categories by listing count.
      db.collection("products").aggregate([
        {
          $match: {
            status: "approved",
            isActive: true,
          },
        },
        {
          $group: {
            _id: "$category",
            listings: { $sum: 1 },
          },
        },
        { $sort: { listings: -1 } },
        { $limit: 8 },
        {
          $project: {
            _id: 0,
            category: "$_id",
            listings: 1,
          },
        },
      ]).toArray(),

      // Seller application statuses and monthly application trend.
      db.collection("user").aggregate([
        {
          $match: {
            role: "seller",
          },
        },
        {
          $facet: {
            statuses: [
              {
                $group: {
                  _id: {
                    $ifNull: ["$sellerStatus", "pending"],
                  },
                  count: { $sum: 1 },
                },
              },
              {
                $project: {
                  _id: 0,
                  status: "$_id",
                  count: 1,
                },
              },
            ],
            monthly: [
              {
                $match: {
                  createdAt: { $gte: firstMonth },
                },
              },
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: "%Y-%m",
                      date: "$createdAt",
                      timezone: "UTC",
                    },
                  },
                  applications: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
              {
                $project: {
                  _id: 0,
                  month: "$_id",
                  applications: 1,
                },
              },
            ],
          },
        },
      ]).toArray(),

      // Seller revenue from paid, non-cancelled, non-refunded orders.
      db.collection("orders").aggregate([
        {
          $match: {
            paymentStatus: "paid",
            status: { $nin: ["cancelled", "refunded"] },
            sellerStatus: { $ne: "rejected" },
          },
        },
        {
          $group: {
            _id: "$sellerId",
            revenue: { $sum: "$totalPrice" },
            totalOrders: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: "user",
            let: { sellerId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: [{ $toString: "$_id" }, "$$sellerId"],
                  },
                },
              },
              {
                $project: {
                  name: 1,
                  email: 1,
                },
              },
            ],
            as: "seller",
          },
        },
        {
          $unwind: {
            path: "$seller",
            preserveNullAndEmptyArrays: true,
          },
        },
        {
          $project: {
            _id: 0,
            sellerId: "$_id",
            sellerName: {
              $ifNull: ["$seller.name", "Unknown Seller"],
            },
            revenue: 1,
            totalOrders: 1,
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 10 },
      ]).toArray(),
    ]);

    const mapByMonth = <T extends { month: string }>(
      rows: T[],
      field: keyof T,
    ) => {
      const lookup = new Map(rows.map((row) => [row.month, row]));

      return months.map((month) => ({
        month: month.label,
        value: Number(lookup.get(month.key)?.[field] ?? 0),
      }));
    };

    const revenueRows = monthlyRevenueRaw as {
      month: string;
      revenue: number;
      paidOrders: number;
    }[];

    const orderRows = monthlyOrdersRaw as {
      month: string;
      orders: number;
    }[];

    const sellerApplicationData =
      (sellerApplicationsRaw[0] as {
        statuses?: { status: string; count: number }[];
        monthly?: { month: string; applications: number }[];
      }) || {};

    const applicationRows = sellerApplicationData.monthly || [];

    const applicationStatus = sellerApplicationData.statuses || [];

    return res.status(200).json({
      success: true,
      data: {
        monthlyRevenue: mapByMonth(revenueRows, "revenue"),
        monthlyPaidOrders: mapByMonth(revenueRows, "paidOrders"),
        monthlyOrders: mapByMonth(orderRows, "orders"),
        productStatuses: productStatusesRaw,
        popularCategories,
        sellerApplications: {
          statuses: applicationStatus,
          monthly: mapByMonth(applicationRows, "applications"),
        },
        sellerRevenue,
      },
    });
  } catch (error) {
    next(error);
  }
};
