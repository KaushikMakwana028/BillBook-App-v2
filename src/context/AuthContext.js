import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiClient, TOKEN_STORAGE_KEY } from '../services/apiClient';
import { authService } from '../services/authService';
import { clearPendingOrder } from '../utils/pendingPayment';
import { storage } from '../utils/storage';

const AuthContext = createContext(null);
const USER_KEY = 'billbook_user';
const GUEST_KEY = 'billbook24_user';

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;

        (async () => {
            try {
                const storedToken = await storage.getItem(TOKEN_STORAGE_KEY);
                const storedUser = await storage.getItem(USER_KEY);

                if (storedToken) {
                    if (!mounted) return;
                    setToken(storedToken);
                    apiClient.setToken(storedToken);

                    if (storedUser) {
                        try {
                            const parsed = typeof storedUser === 'string' ? JSON.parse(storedUser) : storedUser;
                            setUser(parsed);
                        } catch {
                            setUser({});
                        }
                    } else {
                        setUser({});
                    }

                    authService
                        .getMyProfile()
                        .then((res) => {
                            if (res?.status && res?.data && mounted) {
                                setUser(res.data);
                                storage.setItem(USER_KEY, JSON.stringify(res.data)).catch(() => {});
                            }
                        })
                        .catch(() => {});
                } else {
                    const guestRaw = await storage.getItem(GUEST_KEY);
                    if (guestRaw) {
                        try {
                            const guestParsed = JSON.parse(guestRaw);
                            if (guestParsed?.isGuest && mounted) {
                                setUser(guestParsed);
                                return;
                            }
                        } catch {
                            // ignore corrupt guest storage
                        }
                    }

                    // Fallback: check if an active cookie session exists on the server
                    try {
                        const profileRes = await authService.getMyProfile();
                        if (profileRes?.status && profileRes?.data && mounted) {
                            const freshUser = profileRes.data;
                            const recoveredToken = freshUser.token || profileRes.token || null;
                            if (recoveredToken) {
                                setToken(recoveredToken);
                                apiClient.setToken(recoveredToken);
                                await storage.setItem(TOKEN_STORAGE_KEY, recoveredToken);
                            }
                            setUser(freshUser);
                            await storage.setItem(USER_KEY, JSON.stringify(freshUser));
                        }
                    } catch {
                        // Not authenticated
                    }
                }
            } catch {
                // ignore storage errors
            } finally {
                if (mounted) setLoading(false);
            }
        })();

        return () => {
            mounted = false;
        };
    }, []);

    const saveSession = useCallback(async (newToken, newUser) => {
        await storage.removeItem(GUEST_KEY);
        setToken(newToken || null);
        apiClient.setToken(newToken || null);

        const safeUser = newUser || {};
        setUser(safeUser);

        if (newToken) {
            await storage.setItem(TOKEN_STORAGE_KEY, String(newToken));
        }
        await storage.setItem(USER_KEY, JSON.stringify(safeUser));
    }, []);

    const sendOtp = useCallback(async (mobile) => {
        return await authService.sendLoginOtp(mobile);
    }, []);

    const resendOtp = useCallback(async (mobile) => {
        return await authService.resendLoginOtp(mobile);
    }, []);

    const registerInitiate = useCallback(async (email, mobile) => {
        return await authService.registerUser(email, mobile);
    }, []);

    const verifyOtp = useCallback(
        async ({ mobile, otp, mode, email, full_name, business_name }) => {
            const cleanMobile = String(mobile || '').trim();
            const cleanOtp = String(otp || '').trim();
            let res;

            if (mode === 'signup' || mode === 'register') {
                const emailPrefix = email ? String(email).split('@')[0] : 'User';
                res = await authService.verifyRegisterOtp({
                    mobile: cleanMobile,
                    otp: cleanOtp,
                    full_name: (full_name || emailPrefix || 'User').trim(),
                    business_name: (business_name || `${emailPrefix || 'My'} Business`).trim(),
                    email: String(email || '').trim(),
                });
            } else {
                res = await authService.verifyLoginOtp(cleanMobile, cleanOtp);
            }

            const resolvedToken = res?.data?.token || res?.token;
            if (res?.status && resolvedToken) {
                const userData = res?.data?.user || res?.data || {};
                await saveSession(resolvedToken, userData);
                return res;
            }

            throw new Error(res?.message || 'Invalid or expired OTP.');
        },
        [saveSession]
    );

    const updateUser = useCallback(async (updatedUser) => {
        setUser((prev) => {
            const merged = { ...(prev || {}), ...(updatedUser || {}) };
            storage.setItem(USER_KEY, JSON.stringify(merged)).catch(() => {});
            return merged;
        });
    }, []);

    const refreshProfile = useCallback(async () => {
        const res = await authService.getMyProfile();
        if (res?.status && res?.data) {
            await updateUser(res.data);
            return res.data;
        }
        return null;
    }, [updateUser]);

    useEffect(() => {
        apiClient.setPlanExpiredHandler((expiredSub) => {
            setUser((prev) => {
                if (!prev || prev.isGuest) return prev;
                const nextSub = expiredSub || {
                    ...(prev.subscription || {}),
                    has_active_plan: false,
                    status: 'expired',
                    is_expired: true,
                    is_trial: false,
                    is_paid: false,
                };
                const merged = { ...prev, subscription: nextSub };
                storage.setItem(USER_KEY, JSON.stringify(merged)).catch(() => {});
                return merged;
            });
        });
        return () => apiClient.setPlanExpiredHandler(null);
    }, []);

    const subscription = user && !user.isGuest ? user.subscription || null : null;
    const isPlanExpired = Boolean(
        user && !user.isGuest && subscription && subscription.has_active_plan === false
    );

    const guestLogin = useCallback(async () => {
        apiClient.clearToken();
        setToken(null);
        const guest = { name: 'Guest', isGuest: true };
        await storage.setItem(GUEST_KEY, JSON.stringify(guest));
        setUser(guest);
    }, []);

    const signOut = useCallback(async () => {
        try {
            if (token) {
                await authService.logout();
            }
        } catch {
            // ignore logout network failure
        } finally {
            apiClient.clearToken();
            setToken(null);
            setUser(null);
            await storage.removeItem(TOKEN_STORAGE_KEY);
            await storage.removeItem(USER_KEY);
            await storage.removeItem(GUEST_KEY);
            await clearPendingOrder();
        }
    }, [token]);

    const value = useMemo(
        () => ({
            user,
            token,
            loading,
            subscription,
            isPlanExpired,
            sendOtp,
            resendOtp,
            registerInitiate,
            verifyOtp,
            updateUser,
            refreshProfile,
            guestLogin,
            signOut,
        }),
        [
            user,
            token,
            loading,
            subscription,
            isPlanExpired,
            sendOtp,
            resendOtp,
            registerInitiate,
            verifyOtp,
            updateUser,
            refreshProfile,
            guestLogin,
            signOut,
        ]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
