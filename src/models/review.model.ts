import type { ObjectId } from "mongodb";

export interface Review {
  _id?: ObjectId;
  orderId: string;
  productId: string;
  productName: string;
  productImage: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}