
import type { ObjectId } from "mongodb";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled";

export interface Order {
  _id?: ObjectId;

  buyerId: string;

  productId: number;
  productName: string;
  productImage: string;

  quantity: number;
  unitPrice: number;
  totalPrice: number;

  status: OrderStatus;

  createdAt: Date;
  updatedAt: Date;
}
