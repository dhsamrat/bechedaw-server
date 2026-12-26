import type { Request, Response } from "express";
import Stripe from "stripe";
import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "");

const currency = (process.env.STRIPE_CURRENCY || "bdt").toLowerCase();

export const createCheckoutSession = async (req: Request, res: Response) => {
  try {
    if (!process.env.STRIPE_SECRET_KEY) {
      return res.status(500).json({
        success: false,
        message: "Stripe is not configured on the server.",
      });
    }

    const user = res.locals.user;
    const { orderId } = req.body;

    if (!orderId || !ObjectId.isValid(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Valid order ID is required.",
      });
    }

    const db = getDB();

    const order = await db.collection("orders").findOne({
      _id: new ObjectId(orderId),
      buyerId: String(user.id),
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    if (order.status === "cancelled" || order.status === "refunded") {
      return res.status(400).json({
        success: false,
        message: "This order cannot be paid.",
      });
    }

    if (order.paymentStatus === "paid") {
      return res.status(409).json({
        success: false,
        message: "This order has already been paid.",
      });
    }

    // Reuse an existing open Checkout Session to prevent duplicate sessions.
    if (order.stripeCheckoutSessionId) {
      const existingSession = await stripe.checkout.sessions.retrieve(
        order.stripeCheckoutSessionId,
      );

      if (existingSession.status === "open" && existingSession.url) {
        return res.status(200).json({
          success: true,
          data: { url: existingSession.url },
        });
      }

      if (existingSession.payment_status === "paid") {
        return res.status(409).json({
          success: false,
          message: "Payment is being verified. Please refresh your order.",
        });
      }
    }

    const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
line_items: [
        {
          price_data: {
            currency,
            product_data: {
              name: `${order.productName} (Quantity: ${order.quantity})`,
            },
            unit_amount: Math.round(Number(order.totalPrice) * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        orderId: String(order._id),
        buyerId: String(user.id),
      },
      payment_intent_data: {
        metadata: {
          orderId: String(order._id),
          buyerId: String(user.id),
        },
      },
      success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&order_id=${order._id}`,
      cancel_url: `${clientUrl}/payment/cancel?order_id=${order._id}`,
    });

    await db.collection("orders").updateOne(
      { _id: order._id, buyerId: String(user.id) },
      {
        $set: {
          paymentStatus: "pending",
          stripeCheckoutSessionId: session.id,
          updatedAt: new Date(),
        },
      },
    );

    await db.collection("payments").updateOne(
      { stripeSessionId: session.id },
      {
        $set: {
          orderId: String(order._id),
          buyerId: String(user.id),
          stripeSessionId: session.id,
          amount: Number(order.totalPrice),
          currency,
          status: "pending",
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    );

    return res.status(200).json({
      success: true,
      data: { url: session.url },
    });
  } catch (error) {
    console.error("Create checkout session error:", error);

    return res.status(500).json({
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Unable to start payment.",
    });
  }
};

export const handleStripeWebhook = async (req: Request, res: Response) => {
 const signatureHeader = req.headers["stripe-signature"];
const signature = Array.isArray(signatureHeader)
  ? signatureHeader[0]
  : signatureHeader;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret || !signature || !Buffer.isBuffer(req.body)) {
    return res.status(400).send("Webhook configuration or signature missing.");
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      webhookSecret,
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    return res.status(400).send("Invalid webhook signature.");
  }

  try {
    const db = getDB();

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.payment_status !== "paid") {
        return res.status(200).json({ received: true });
      }

      const orderId = session.metadata?.orderId;
      const buyerId = session.metadata?.buyerId;

      if (!orderId || !ObjectId.isValid(orderId) || !buyerId) {
        return res.status(400).send("Invalid order metadata.");
      }

      const order = await db.collection("orders").findOne({
        _id: new ObjectId(orderId),
        buyerId,
        stripeCheckoutSessionId: session.id,
      });

      if (!order) {
        console.error("Webhook order/session mismatch:", session.id);
        return res.status(200).json({ received: true });
      }

      // Verify amount and currency against the server-side order.
      const expectedAmount = Math.round(Number(order.totalPrice) * 100);

      if (
        session.amount_total !== expectedAmount ||
        session.currency?.toLowerCase() !== currency
      ) {
        console.error("Stripe amount/currency mismatch:", session.id);
        return res.status(400).send("Payment amount verification failed.");
      }

      await db.collection("orders").updateOne(
        {
          _id: order._id,
          stripeCheckoutSessionId: session.id,
          paymentStatus: { $ne: "paid" },
        },
        {
          $set: {
            paymentStatus: "paid",
            status: "confirmed",
            stripePaymentIntentId:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id,
            paidAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );

      await db.collection("payments").updateOne(
        { stripeSessionId: session.id },
        {
          $set: {
            status: "paid",
            paymentIntentId:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id,
            updatedAt: new Date(),
          },
          $setOnInsert: {
            orderId,
            buyerId,
            stripeSessionId: session.id,
            amount: Number(order.totalPrice),
            currency,
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );
    }

    if (
      event.type === "checkout.session.async_payment_failed" ||
      event.type === "checkout.session.expired"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      await db.collection("orders").updateOne(
        {
          stripeCheckoutSessionId: session.id,
          paymentStatus: { $ne: "paid" },
        },
        {
          $set: {
            paymentStatus: "failed",
            updatedAt: new Date(),
          },
        },
      );

      await db.collection("payments").updateOne(
        { stripeSessionId: session.id },
        {
          $set: {
            status: "failed",
            updatedAt: new Date(),
          },
        },
      );
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing error:", error);
    return res.status(500).send("Webhook processing failed.");
  }
};