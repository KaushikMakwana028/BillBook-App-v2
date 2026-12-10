import { storage } from './storage';

const PENDING_ORDER_KEY = 'billbook_pending_rzp_order_v1';
const MAX_PENDING_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

export async function savePendingOrder(order) {
  if (!order?.orderId) return;
  try {
    const payload = {
      orderId: String(order.orderId),
      checkoutUrl: String(order.checkoutUrl || ''),
      planId: order.planId ?? null,
      planName: String(order.planName || 'Subscription Plan'),
      amount: Number(order.amount || 0),
      userId: order.userId ?? null,
      createdAt: Number(order.createdAt || Date.now()),
    };
    await storage.setItem(PENDING_ORDER_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage failure
  }
}

export async function getPendingOrder(currentUserId = null) {
  try {
    const raw = await storage.getItem(PENDING_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.orderId) return null;

    if (
      currentUserId !== null &&
      currentUserId !== undefined &&
      parsed.userId !== null &&
      parsed.userId !== undefined &&
      String(parsed.userId) !== String(currentUserId)
    ) {
      return null;
    }

    if (parsed.createdAt && Date.now() - Number(parsed.createdAt) > MAX_PENDING_AGE_MS) {
      await clearPendingOrder();
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingOrder() {
  try {
    await storage.removeItem(PENDING_ORDER_KEY);
  } catch {
    // ignore storage failure
  }
}
