import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from './AuthContext';
import { useAppAlert } from './AlertContext';
import { apiClient } from '../services/apiClient';
import { subscriptionService } from '../services/subscriptionService';
import { RazorpayCheckoutModal } from '../components/RazorpayCheckoutModal';
import { PaymentResultModal } from '../components/PaymentResultModal';
import { clearPendingOrder, getPendingOrder, savePendingOrder } from '../utils/pendingPayment';

const PaymentContext = createContext(null);

export function PaymentProvider({ children }) {
  const { user, loading: authLoading, updateUser, refreshProfile } = useAuth();
  const { showAlert } = useAppAlert();
  const userId = user?.id ?? null;
  const isGuest = Boolean(user?.isGuest);

  const [creatingOrderPlanId, setCreatingOrderPlanId] = useState(null);
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [paymentVersion, setPaymentVersion] = useState(0);
  const [resultState, setResultState] = useState({
    visible: false,
    mode: 'success',
    subscription: null,
    order: null,
    message: '',
    recoveredFromBackground: false,
  });

  const recoveredCheckUserRef = useRef(null);

  const applyActivatedSubscription = useCallback(
    async (subscription, order, recoveredFromBackground = false) => {
      await clearPendingOrder();
      apiClient.clearCache();
      setCheckoutVisible(false);
      setCheckoutOrder(null);

      if (subscription) {
        await updateUser({ subscription });
      }
      refreshProfile().catch(() => {});
      setPaymentVersion((v) => v + 1);

      setResultState({
        visible: true,
        mode: 'success',
        subscription,
        order,
        message: recoveredFromBackground
          ? `Your ${subscription?.plan_name || order?.planName || 'plan'} was verified and activated after your app restarted.`
          : `Your ${subscription?.plan_name || order?.planName || 'plan'} is now active. All features are unlocked!`,
        recoveredFromBackground,
      });
    },
    [refreshProfile, updateUser]
  );

  const verifyOrder = useCallback(
    async ({
      orderId,
      paymentId = '',
      signature = '',
      orderObj = null,
      silent = false,
      recoveredFromBackground = false,
    }) => {
      if (!orderId || isGuest) return false;
      setVerifying(true);
      try {
        const payload = { order_id: orderId };
        if (paymentId) payload.razorpay_payment_id = paymentId;
        if (signature) payload.razorpay_signature = signature;

        const res = await subscriptionService.verifySubscriptionPayment(payload);
        if (res?.status && res?.data?.verified) {
          await applyActivatedSubscription(
            res.data.subscription || null,
            orderObj || checkoutOrder,
            recoveredFromBackground
          );
          return true;
        }

        if (!silent) {
          showAlert({
            type: 'warning',
            icon: 'time-outline',
            title: 'Payment Pending',
            message: res?.message || 'Payment has not been completed yet. Complete payment in checkout or try again.',
          });
        }
        return false;
      } catch (err) {
        if (!silent) {
          showAlert({
            type: 'danger',
            title: 'Verification Error',
            message: err?.response?.data?.message || err?.message || 'Could not verify payment right now.',
          });
        }
        return false;
      } finally {
        setVerifying(false);
      }
    },
    [applyActivatedSubscription, checkoutOrder, isGuest, showAlert]
  );

  // Low-RAM / background kill recovery on app cold start
  useEffect(() => {
    if (authLoading || !userId || isGuest) return;
    if (recoveredCheckUserRef.current === userId) return;
    recoveredCheckUserRef.current = userId;

    let cancelled = false;
    (async () => {
      const pending = await getPendingOrder(userId);
      if (!pending || cancelled) return;

      try {
        const res = await subscriptionService.verifySubscriptionPayment({
          order_id: pending.orderId,
        });
        if (cancelled) return;

        if (res?.status && res?.data?.verified) {
          await applyActivatedSubscription(res.data.subscription || null, pending, true);
        } else {
          setCheckoutOrder(pending);
          setResultState({
            visible: true,
            mode: 'recovered_pending',
            subscription: null,
            order: pending,
            message: '',
            recoveredFromBackground: true,
          });
        }
      } catch {
        if (cancelled) return;
        setCheckoutOrder(pending);
        setResultState({
          visible: true,
          mode: 'recovered_pending',
          subscription: null,
          order: pending,
          message: '',
          recoveredFromBackground: true,
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, userId, isGuest, applyActivatedSubscription]);

  const startPlanCheckout = useCallback(
    async (plan) => {
      if (!plan) return;
      if (plan.is_free || Number(plan.price) <= 0) {
        showAlert({
          type: 'info',
          icon: 'gift-outline',
          title: 'Free 30-Day Trial',
          message: 'Your 30-day Free Trial is automatically counted from your account creation date.',
        });
        return;
      }
      if (isGuest || !userId) {
        showAlert({
          type: 'warning',
          icon: 'person-circle-outline',
          title: 'Sign In Required',
          message: 'Please sign in to subscribe to a paid plan.',
        });
        return;
      }

      setCreatingOrderPlanId(plan.id);
      try {
        const res = await subscriptionService.createSubscriptionOrder(plan.id);
        if (!res?.status || !res?.data?.checkout_url || !res?.data?.order_id) {
          showAlert({
            type: 'danger',
            title: 'Checkout Error',
            message: res?.message || 'Could not start Razorpay checkout.',
          });
          return;
        }

        const orderInfo = {
          orderId: res.data.order_id,
          checkoutUrl: res.data.checkout_url,
          planId: plan.id,
          planName: plan.name,
          amount: res.data.amount ?? plan.price,
          userId,
          createdAt: Date.now(),
        };

        await savePendingOrder(orderInfo);
        setCheckoutOrder(orderInfo);
        setCheckoutVisible(true);
      } catch (err) {
        showAlert({
          type: 'danger',
          title: 'Payment Error',
          message: err?.response?.data?.message || err?.message || 'Unable to initiate Razorpay payment.',
        });
      } finally {
        setCreatingOrderPlanId(null);
      }
    },
    [isGuest, showAlert, userId]
  );

  const handleCloseCheckout = useCallback(async (explicitCancel) => {
    setCheckoutVisible(false);
    if (explicitCancel) {
      await clearPendingOrder();
      setCheckoutOrder(null);
    }
  }, []);

  const handlePaymentFailed = useCallback(
    (description) => {
      setCheckoutVisible(false);
      setResultState({
        visible: true,
        mode: 'failed',
        subscription: null,
        order: checkoutOrder,
        message: description || 'Payment failed. Please try again.',
        recoveredFromBackground: false,
      });
    },
    [checkoutOrder]
  );

  const handleCloseResult = useCallback(async () => {
    const prevMode = resultState.mode;
    setResultState((prev) => ({ ...prev, visible: false }));
    if (prevMode === 'recovered_pending' || prevMode === 'failed') {
      await clearPendingOrder();
      setCheckoutOrder(null);
    }
  }, [resultState.mode]);

  const handleResumeCheckout = useCallback(() => {
    const targetOrder = resultState.order || checkoutOrder;
    setResultState((prev) => ({ ...prev, visible: false }));
    if (targetOrder?.checkoutUrl) {
      setCheckoutOrder(targetOrder);
      setCheckoutVisible(true);
    }
  }, [checkoutOrder, resultState.order]);

  const handleCheckPendingStatus = useCallback(async () => {
    const targetOrder = resultState.order || checkoutOrder;
    if (!targetOrder?.orderId) return;
    await verifyOrder({
      orderId: targetOrder.orderId,
      orderObj: targetOrder,
      silent: false,
      recoveredFromBackground: Boolean(resultState.recoveredFromBackground),
    });
  }, [checkoutOrder, resultState.order, resultState.recoveredFromBackground, verifyOrder]);

  const value = useMemo(
    () => ({
      creatingOrderPlanId,
      verifying,
      paymentVersion,
      startPlanCheckout,
      verifyOrder,
    }),
    [creatingOrderPlanId, verifying, paymentVersion, startPlanCheckout, verifyOrder]
  );

  return (
    <PaymentContext.Provider value={value}>
      {children}

      <RazorpayCheckoutModal
        visible={checkoutVisible}
        order={checkoutOrder}
        verifying={verifying}
        onClose={handleCloseCheckout}
        onPaymentSuccess={({ orderId, paymentId, signature }) =>
          verifyOrder({
            orderId,
            paymentId,
            signature,
            orderObj: checkoutOrder,
            silent: false,
            recoveredFromBackground: false,
          })
        }
        onPaymentFailed={handlePaymentFailed}
        onManualVerify={(silent) =>
          verifyOrder({
            orderId: checkoutOrder?.orderId,
            orderObj: checkoutOrder,
            silent: Boolean(silent),
            recoveredFromBackground: false,
          })
        }
      />

      <PaymentResultModal
        state={resultState}
        busy={verifying}
        onClose={handleCloseResult}
        onCheckStatus={handleCheckPendingStatus}
        onResumeCheckout={handleResumeCheckout}
      />
    </PaymentContext.Provider>
  );
}

export const usePayment = () => useContext(PaymentContext);
