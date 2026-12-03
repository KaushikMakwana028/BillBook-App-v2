import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Image,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from '../components/Header';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { PaginationBar } from '../components/PaginationBar';
import { useAuth } from '../context/AuthContext';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { partyService } from '../services/partyService';
import { salesService } from '../services/salesService';
import { resolveProductImageUrl } from '../utils/imageUrl';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { dispatchInvoiceWhatsApp } from '../utils/whatsappDispatch';
import { colors, fonts } from '../theme';

const PICKER_PAGE_SIZE = 15;

const money = (n) => {
    const [i, d] = Number(n || 0).toFixed(2).split('.');
    const last3 = i.slice(-3);
    const rest = i.slice(0, -3);
    const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
    return `Rs. ${grouped}.${d}`;
};

const getTodayLocalDate = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const SEED_CUSTOMERS = [
    { id: 'c1', name: 'Komal Darji', phone: '8160348894' },
    { id: 'c2', name: 'sahil maheriya', phone: '8128966157' },
    { id: 'c3', name: 'Meera Shah', phone: '9825012345' },
    { id: 'c4', name: 'Walk-in Customer', phone: '9000000000' },
];

const SEED_PRODUCTS = [
    { id: 'p1', name: 'shirt', barcode: '8901234500011', price: 1200, stock: 24, unit: 'pc' },
    { id: 'p2', name: 'Punching', barcode: '8901234500028', price: 600, stock: 999, unit: 'job' },
    { id: 'p3', name: 'Jeans', barcode: '8901234500035', price: 2400, stock: 12, unit: 'pc' },
    { id: 'p4', name: 'Kurta', barcode: '8901234500042', price: 900, stock: 4, unit: 'pc' },
    { id: 'p5', name: 'Saree', barcode: '8901234500059', price: 3200, stock: 8, unit: 'pc' },
];

const normalizeProduct = (p) => {
    const rawImg = p.image || p.product_image || p.image_url || p.photo || p.img;
    return {
        id: p.id,
        name: p.name || '',
        barcode: String(p.barcode || p.sku || (p.id ? `BB${String(p.id).padStart(6, '0')}` : '')).trim(),
        price: parseFloat(p.sale_price ?? p.price ?? 0) || 0,
        stock: parseInt(p.quantity ?? p.stock ?? 0, 10) || 0,
        unit: p.unit || 'pc',
        category: p.category_name || (typeof p.category === 'string' ? p.category : '') || 'Item',
        image: resolveProductImageUrl(rawImg),
    };
};

const normalizeCustomer = (c) => ({
    id: c.id,
    name: c.name || c.customer_name || 'Customer',
    phone: String(c.phone || c.mobile || '').replace(/\D/g, '').slice(-10),
    address: c.address || c.customer_address || '',
});

export default function CreateSaleScreen({ navigation, route }) {
    const preCustomer = route?.params?.customer ?? null;
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [customers, setCustomers] = useState(isGuest ? SEED_CUSTOMERS : []);
    const [customersTotal, setCustomersTotal] = useState(isGuest ? SEED_CUSTOMERS.length : 0);
    const [customersTotalPages, setCustomersTotalPages] = useState(1);
    const [customerPage, setCustomerPage] = useState(1);
    const [loadingCustomers, setLoadingCustomers] = useState(!isGuest);

    const [products, setProducts] = useState(isGuest ? SEED_PRODUCTS.map(normalizeProduct) : []);
    const [productsTotal, setProductsTotal] = useState(isGuest ? SEED_PRODUCTS.length : 0);
    const [productsTotalPages, setProductsTotalPages] = useState(1);
    const [productPage, setProductPage] = useState(1);
    const [categories, setCategories] = useState([]);
    const [pickerCategoryId, setPickerCategoryId] = useState('');
    const [loadingCatalog, setLoadingCatalog] = useState(!isGuest);

    const [customer, setCustomer] = useState(preCustomer ? normalizeCustomer(preCustomer) : null);
    const [phoneInput, setPhoneInput] = useState(
        preCustomer ? String(preCustomer.phone || preCustomer.mobile || '').replace(/\D/g, '').slice(-10) : ''
    );
    const [customerNameInput, setCustomerNameInput] = useState(
        preCustomer ? preCustomer.name || preCustomer.customer_name || '' : ''
    );
    const [customerAddressInput, setCustomerAddressInput] = useState(
        preCustomer ? preCustomer.address || '' : ''
    );
    const [lookupBusy, setLookupBusy] = useState(false);

    const [lines, setLines] = useState([]); // { product, qty }
    const [query, setQuery] = useState('');
    const debouncedQuery = useDebouncedValue(query, 300);
    const [quickCode, setQuickCode] = useState('');
    const [showCustomerPicker, setShowCustomerPicker] = useState(false);
    const [customerSearch, setCustomerSearch] = useState('');
    const debouncedCustomerSearch = useDebouncedValue(customerSearch, 300);
    const [showProductPicker, setShowProductPicker] = useState(false);
    const [discount, setDiscount] = useState('');
    const [notes, setNotes] = useState('');
    const paymentStatus = 'paid';
    const [busy, setBusy] = useState(false);

    const [scannerVisible, setScannerVisible] = useState(false);
    const [lookingUpBarcode, setLookingUpBarcode] = useState(false);
    const [lastScanStatus, setLastScanStatus] = useState(null);
    const [createdReceipt, setCreatedReceipt] = useState(null);
    const [fetchedToast, setFetchedToast] = useState(null);
    const [toastAnim] = useState(() => new Animated.Value(0));
    const toastTimerRef = useRef(null);

    const dismissToast = useCallback(() => {
        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
        }
        Animated.timing(toastAnim, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
        }).start(() => setFetchedToast(null));
    }, [toastAnim]);

    const showFetchedToast = useCallback(
        (prod) => {
            if (!prod) return;
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            setFetchedToast({ id: Date.now(), product: prod });
            toastAnim.setValue(0);
            Animated.spring(toastAnim, {
                toValue: 1,
                friction: 8,
                tension: 75,
                useNativeDriver: true,
            }).start();
            toastTimerRef.current = setTimeout(() => {
                dismissToast();
            }, 2800);
        },
        [dismissToast, toastAnim]
    );

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    // Load categories once for Product Picker category filter chips
    useEffect(() => {
        if (isGuest) return;
        let cancelled = false;
        categoryService
            .getCategories({ status: 'active' })
            .then((catRes) => {
                if (!cancelled && catRes?.status && catRes?.data) {
                    const catList = Array.isArray(catRes.data) ? catRes.data : catRes.data.categories || [];
                    setCategories(catList);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [isGuest]);

    // API-driven paginated + filtered + searched Product Picker
    useEffect(() => {
        if (isGuest) return;
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) setLoadingCatalog(true);
        });

        const params = {
            page: productPage,
            limit: PICKER_PAGE_SIZE,
            status_filter: 'active',
        };
        if (debouncedQuery.trim()) params.search = debouncedQuery.trim();
        if (pickerCategoryId) params.category_id = pickerCategoryId;

        productService
            .getProducts(params, { useCache: false })
            .then((prodRes) => {
                if (cancelled) return;
                if (prodRes?.status && prodRes?.data) {
                    const list = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data.products || [];
                    const normalized = list.map(normalizeProduct);
                    setProducts(normalized);
                    const total =
                        prodRes.data.total_rows !== undefined ? Number(prodRes.data.total_rows) : normalized.length;
                    const tPages =
                        prodRes.data.total_pages !== undefined
                            ? Number(prodRes.data.total_pages)
                            : Math.max(1, Math.ceil(total / PICKER_PAGE_SIZE));
                    setProductsTotal(total);
                    setProductsTotalPages(Math.max(1, tPages));
                } else {
                    setProducts([]);
                    setProductsTotal(0);
                    setProductsTotalPages(1);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoadingCatalog(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isGuest, productPage, debouncedQuery, pickerCategoryId]);

    // API-driven paginated + searched Customer Picker
    useEffect(() => {
        if (isGuest) return;
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) setLoadingCustomers(true);
        });

        const params = {
            page: customerPage,
            limit: PICKER_PAGE_SIZE,
            type: 'all',
        };
        if (debouncedCustomerSearch.trim()) params.search = debouncedCustomerSearch.trim();

        partyService
            .getParties(params, { useCache: false })
            .then((partyRes) => {
                if (cancelled) return;
                if (partyRes?.status && partyRes?.data) {
                    const list = Array.isArray(partyRes.data)
                        ? partyRes.data
                        : partyRes.data.parties || partyRes.data.customers || [];
                    const normalized = list.map(normalizeCustomer);
                    setCustomers(normalized);
                    const total =
                        partyRes.data.total_rows !== undefined ? Number(partyRes.data.total_rows) : normalized.length;
                    const tPages =
                        partyRes.data.total_pages !== undefined
                            ? Number(partyRes.data.total_pages)
                            : Math.max(1, Math.ceil(total / PICKER_PAGE_SIZE));
                    setCustomersTotal(total);
                    setCustomersTotalPages(Math.max(1, tPages));
                } else {
                    setCustomers([]);
                    setCustomersTotal(0);
                    setCustomersTotalPages(1);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoadingCustomers(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isGuest, customerPage, debouncedCustomerSearch]);

    const filteredGuestProducts = useMemo(() => {
        if (!isGuest) return products;
        const q = query.trim().toLowerCase();
        return products.filter((p) => {
            if (pickerCategoryId && String(p.categoryId) !== String(pickerCategoryId)) return false;
            if (!q) return true;
            return (
                p.name.toLowerCase().includes(q) ||
                p.barcode.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q)
            );
        });
    }, [products, isGuest, query, pickerCategoryId]);

    const pickerProductsTotal = isGuest ? filteredGuestProducts.length : productsTotal;
    const pickerProductsPages = isGuest
        ? Math.max(1, Math.ceil(filteredGuestProducts.length / PICKER_PAGE_SIZE))
        : productsTotalPages;
    const safeProductPage = Math.min(productPage, pickerProductsPages);
    const pickerProductRows = isGuest
        ? filteredGuestProducts.slice((safeProductPage - 1) * PICKER_PAGE_SIZE, safeProductPage * PICKER_PAGE_SIZE)
        : products;

    const filteredGuestCustomers = useMemo(() => {
        if (!isGuest) return customers;
        const q = customerSearch.trim().toLowerCase();
        if (!q) return customers;
        return customers.filter(
            (c) =>
                c.name.toLowerCase().includes(q) ||
                c.phone.includes(q)
        );
    }, [customers, isGuest, customerSearch]);

    const pickerCustomersTotal = isGuest ? filteredGuestCustomers.length : customersTotal;
    const pickerCustomersPages = isGuest
        ? Math.max(1, Math.ceil(filteredGuestCustomers.length / PICKER_PAGE_SIZE))
        : customersTotalPages;
    const safeCustomerPage = Math.min(customerPage, pickerCustomersPages);
    const pickerCustomerRows = isGuest
        ? filteredGuestCustomers.slice((safeCustomerPage - 1) * PICKER_PAGE_SIZE, safeCustomerPage * PICKER_PAGE_SIZE)
        : customers;

    const handlePhoneChange = async (val) => {
        const clean = val.replace(/\D/g, '').slice(0, 10);
        setPhoneInput(clean);
        if (customer && customer.phone !== clean) {
            setCustomer(null);
        }

        if (clean.length === 10 && !isGuest) {
            setLookupBusy(true);
            try {
                const res = await partyService.customerLookup(clean);
                if (res?.status && res?.data) {
                    const c = normalizeCustomer({ ...res.data, phone: clean });
                    setCustomer(c);
                    setCustomerNameInput(c.name);
                    setCustomerAddressInput(c.address);
                }
            } catch {
                // Keep manual typing if customer doesn't exist yet
            } finally {
                setLookupBusy(false);
            }
        }
    };

    const addProduct = useCallback((rawProd) => {
        const normalized = rawProd.unit !== undefined && rawProd.category !== undefined
            ? rawProd
            : normalizeProduct(rawProd);

        setProducts((prev) => {
            const exists = prev.some((p) => String(p.id) === String(normalized.id));
            if (exists) {
                return prev.map((p) => (String(p.id) === String(normalized.id) ? normalized : p));
            }
            return [normalized, ...prev];
        });

        setLines((prev) => {
            const idx = prev.findIndex((l) => String(l.product.id) === String(normalized.id));
            if (idx >= 0) {
                const next = [...prev];
                next[idx] = { product: normalized, qty: next[idx].qty + 1 };
                return next;
            }
            return [...prev, { product: normalized, qty: 1 }];
        });
    }, []);

    const handleBarcodeDetected = useCallback(
        async (rawCode, { keepScanning = false, fromScanner = true } = {}) => {
            const code = String(rawCode || '').trim();
            if (!code) return false;

            setLookingUpBarcode(true);
            setLastScanStatus(null);
            try {
                let found = null;
                if (isGuest) {
                    const q = code.toLowerCase();
                    found = products.find(
                        (p) => p.barcode.toLowerCase() === q || String(p.id).toLowerCase() === q
                    );
                } else {
                    found = await productService.findByBarcode(code, products);
                }

                if (found) {
                    const prod = normalizeProduct(found);
                    addProduct(prod);
                    showFetchedToast(prod);
                    setQuickCode('');
                    setLastScanStatus({
                        ok: true,
                        code,
                        message: `Fetched ${prod.name} (${money(prod.price)})`,
                    });
                    if (fromScanner && !keepScanning) {
                        setScannerVisible(false);
                    }
                    return true;
                }

                setLastScanStatus({
                    ok: false,
                    code,
                    message: `No product found for "${code}"`,
                });
                if (!fromScanner) {
                    Alert.alert('Not Found', `No product matches barcode "${code}".`);
                }
                return false;
            } catch (err) {
                setLastScanStatus({
                    ok: false,
                    code,
                    message: err?.message || 'Could not fetch product info.',
                });
                if (!fromScanner) {
                    Alert.alert('Lookup Error', err?.message || 'Could not fetch product.');
                }
                return false;
            } finally {
                setLookingUpBarcode(false);
            }
        },
        [addProduct, isGuest, products, showFetchedToast]
    );

    const changeQty = (id, delta) => {
        setLines((prev) =>
            prev
                .map((l) => (String(l.product.id) === String(id) ? { ...l, qty: Math.max(0, l.qty + delta) } : l))
                .filter((l) => l.qty > 0)
        );
    };

    const removeLine = (id) => setLines((prev) => prev.filter((l) => String(l.product.id) !== String(id)));

    const subtotal = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);
    const discountValue = Math.min(subtotal, Math.max(0, parseFloat(discount) || 0));
    const grand = Math.max(0, subtotal - discountValue);
    const itemCount = lines.reduce((sum, l) => sum + l.qty, 0);

    const saveSale = async () => {
        const custName = (customerNameInput || customer?.name || '').trim() || 'Walk-in Customer';
        const custPhone = (phoneInput || customer?.phone || '').trim();
        const custAddress = (customerAddressInput || customer?.address || '').trim();

        if (lines.length === 0) {
            return Alert.alert('No items', 'Scan a barcode or add at least one product.');
        }

        if (isGuest) {
            setCreatedReceipt({
                id: `INV-GUEST-${Date.now()}`,
                invoiceNumber: `INV-${String(Date.now()).slice(-4)}`,
                customerName: custName,
                customerPhone: custPhone,
                grandTotal: grand,
                itemCount,
                status: paymentStatus === 'pending' ? 'Pending' : 'Paid',
            });
            setLines([]);
            setDiscount('');
            return;
        }

        setBusy(true);
        try {
            // Distribute overall discount safely onto line items so server total matches grand
            let remainingDisc = discountValue;
            const saleItems = lines.map((l, idx) => {
                const lineSub = l.product.price * l.qty;
                let lineDisc = 0;
                if (remainingDisc > 0 && subtotal > 0) {
                    if (idx === lines.length - 1) {
                        lineDisc = Number(Math.min(lineSub, remainingDisc).toFixed(2));
                    } else {
                        lineDisc = Number(Math.min(lineSub, (lineSub / subtotal) * discountValue).toFixed(2));
                        remainingDisc = Math.max(0, remainingDisc - lineDisc);
                    }
                }
                const discPct = lineSub > 0 && lineDisc > 0 ? Number(((lineDisc / lineSub) * 100).toFixed(2)) : 0;
                return {
                    product_id: l.product.id,
                    quantity: l.qty,
                    price: l.product.price,
                    discount: lineDisc,
                    discount_percent: discPct,
                };
            });

            const payload = {
                customer_name: custName,
                customer_phone: custPhone,
                customer_address: custAddress,
                sale_date: getTodayLocalDate(),
                notes: notes.trim(),
                status: paymentStatus,
                discount_amount: discountValue,
                items: saleItems,
            };

            const res = await salesService.createSale(payload);
            if (res?.status && res?.data) {
                const createdSale = res.data.sale || res.data;
                setCreatedReceipt({
                    id: createdSale.id,
                    invoiceNumber: createdSale.invoice_number || createdSale.id,
                    customerName: custName,
                    customerPhone: custPhone,
                    grandTotal: grand,
                    itemCount,
                    status: paymentStatus === 'pending' ? 'Pending' : 'Paid',
                    rawSale: createdSale,
                });
                setLines([]);
                setDiscount('');
                setNotes('');
            } else {
                Alert.alert('Could Not Save', res?.message || 'Failed to create invoice.');
            }
        } catch (err) {
            Alert.alert('Error', err?.message || 'Network error while saving invoice.');
        } finally {
            setBusy(false);
        }
    };

    const openScanner = () => {
        Keyboard.dismiss();
        setLastScanStatus(null);
        setScannerVisible(true);
    };

    return (
        <View style={s.screen}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingBottom: 160 + insets.bottom }}
                >
                    <Header
                        title="New Sale"
                        subtitle="Scan barcode & fast POS"
                        bottomSpace={28}
                        onBack={() => navigation.goBack()}
                        actions={[{ icon: 'barcode-outline', onPress: openScanner }]}
                    />

                    <View style={s.body}>
                        {/* Barcode Scan Action Card */}
                        <View style={s.card}>
                            <View style={s.scanHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.sectionTitle}>Barcode Auto-Fill</Text>
                                    <Text style={s.scanSub}>Scan any product barcode to fetch price, stock & add to bill</Text>
                                </View>
                            </View>

                            <Pressable onPress={openScanner} style={{ marginTop: 10 }}>
                                {({ pressed }) => (
                                    <LinearGradient
                                        colors={colors.gradientNavy}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={[s.scanPrimaryBtn, pressed && { opacity: 0.92 }]}
                                    >
                                        <Ionicons name="scan-outline" size={20} color="#fff" />
                                        <Text style={s.scanPrimaryText}>Open Camera Barcode Scanner</Text>
                                    </LinearGradient>
                                )}
                            </Pressable>

                            <View style={s.quickCodeRow}>
                                <View style={[s.searchBox, { flex: 1, marginBottom: 0 }]}>
                                    <Ionicons name="barcode-outline" size={18} color={colors.muted} />
                                    <TextInput
                                        value={quickCode}
                                        onChangeText={setQuickCode}
                                        placeholder="Enter / scan barcode (e.g. BB000001)"
                                        placeholderTextColor={colors.muted}
                                        style={s.searchInput}
                                        onSubmitEditing={() => handleBarcodeDetected(quickCode, { fromScanner: false })}
                                        returnKeyType="search"
                                    />
                                </View>
                                <Pressable
                                    style={s.fetchBtn}
                                    disabled={lookingUpBarcode || !quickCode.trim()}
                                    onPress={() => handleBarcodeDetected(quickCode, { fromScanner: false })}
                                >
                                    {lookingUpBarcode ? (
                                        <ActivityIndicator size="small" color="#fff" />
                                    ) : (
                                        <Text style={s.fetchBtnText}>Fetch</Text>
                                    )}
                                </Pressable>
                            </View>

                            {lastScanStatus ? (
                                <View
                                    style={[
                                        s.scanResultBanner,
                                        { backgroundColor: lastScanStatus.ok ? '#E7F7EE' : '#FDECEC' },
                                    ]}
                                >
                                    <Ionicons
                                        name={lastScanStatus.ok ? 'checkmark-circle' : 'alert-circle'}
                                        size={16}
                                        color={lastScanStatus.ok ? colors.success : colors.danger}
                                    />
                                    <Text
                                        style={[
                                            s.scanResultText,
                                            { color: lastScanStatus.ok ? colors.success : colors.danger },
                                        ]}
                                    >
                                        {lastScanStatus.message}
                                    </Text>
                                </View>
                            ) : null}
                        </View>

                        {/* Customer Section */}
                        <View style={s.card}>
                            <View style={s.itemsHead}>
                                <Text style={[s.sectionTitle, { marginBottom: 0, flex: 1 }]}>Customer</Text>
                                <Pressable
                                    style={s.linkBtn}
                                    onPress={() => {
                                        setCustomerSearch('');
                                        setCustomerPage(1);
                                        setShowCustomerPicker(true);
                                    }}
                                >
                                    <Text style={s.linkText}>Pick Customer</Text>
                                </Pressable>
                            </View>

                            <View style={s.custInputRow}>
                                <Text style={s.ccCode}>+91</Text>
                                <TextInput
                                    value={phoneInput}
                                    onChangeText={handlePhoneChange}
                                    placeholder="Customer mobile (auto-lookup)"
                                    placeholderTextColor={colors.muted}
                                    keyboardType="phone-pad"
                                    maxLength={10}
                                    style={s.custInput}
                                />
                                {lookupBusy ? <ActivityIndicator size="small" color={colors.orange} /> : null}
                            </View>

                            <TextInput
                                value={customerNameInput}
                                onChangeText={setCustomerNameInput}
                                placeholder="Customer name (or Walk-in Customer)"
                                placeholderTextColor={colors.muted}
                                style={[s.custPlainInput, { marginTop: 8 }]}
                            />
                        </View>

                        {/* Select Product Dropdown Card */}
                        <View style={s.card}>
                            <Text style={s.sectionTitle}>Select Product</Text>
                            <Pressable
                                style={s.dropdownBtn}
                                onPress={() => {
                                    Keyboard.dismiss();
                                    setQuery('');
                                    setPickerCategoryId('');
                                    setProductPage(1);
                                    setShowProductPicker(true);
                                }}
                            >
                                <View style={s.dropdownIcon}>
                                    <Ionicons name="cube-outline" size={18} color={colors.blue} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.dropdownTitle}>Tap to select product from catalog</Text>
                                    <Text style={s.dropdownSub}>
                                        {loadingCatalog && pickerProductsTotal === 0
                                            ? 'Loading catalog...'
                                            : `${pickerProductsTotal} products available`}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-down" size={18} color={colors.navy} />
                            </Pressable>
                        </View>

                        {/* Cart + Payment + Discount Section */}
                        <View style={s.card}>
                            <View style={s.itemsHead}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                                    <Ionicons name="cart-outline" size={18} color={colors.navy} />
                                    <Text style={[s.sectionTitle, { marginBottom: 0 }]}>Bill Items</Text>
                                </View>
                                <Text style={s.countPill}>{itemCount} {itemCount === 1 ? 'item' : 'items'}</Text>
                            </View>

                            {lines.length === 0 ? (
                                <View style={s.emptyCart}>
                                    <Ionicons name="cart-outline" size={32} color={colors.slate} />
                                    <Text style={s.emptyCartText}>Scan a barcode or pick items below</Text>
                                </View>
                            ) : (
                                <View style={{ marginTop: 10, gap: 10 }}>
                                    {lines.map((l) => (
                                        <View key={String(l.product.id)} style={s.lineBox}>
                                            <View style={s.lineTopRow}>
                                                {l.product.image ? (
                                                    <Image source={{ uri: l.product.image }} style={s.cartThumb} />
                                                ) : (
                                                    <View style={s.cartThumbPlaceholder}>
                                                        <Ionicons name="cube-outline" size={20} color={colors.blue} />
                                                    </View>
                                                )}
                                                <View style={{ flex: 1 }}>
                                                    <Text style={s.lineName} numberOfLines={2}>{l.product.name}</Text>
                                                    <Text style={s.lineSub}>
                                                        {money(l.product.price)} / {l.product.unit}
                                                    </Text>
                                                </View>
                                                <Pressable style={s.lineTrashBtn} hitSlop={8} onPress={() => removeLine(l.product.id)}>
                                                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                                                </Pressable>
                                            </View>

                                            <View style={s.lineBottomRow}>
                                                <View style={s.stockPill}>
                                                    <Text style={s.stockPillText}>Stock: {l.product.stock} {l.product.unit}</Text>
                                                </View>

                                                <View style={s.qtyBox}>
                                                    <Pressable style={s.qtyBtn} onPress={() => changeQty(l.product.id, -1)} hitSlop={6}>
                                                        <Ionicons name="remove" size={16} color={colors.navy} />
                                                    </Pressable>
                                                    <Text style={s.qtyText}>{l.qty}</Text>
                                                    <Pressable style={s.qtyBtn} onPress={() => changeQty(l.product.id, 1)} hitSlop={6}>
                                                        <Ionicons name="add" size={16} color={colors.navy} />
                                                    </Pressable>
                                                </View>

                                                <Text style={s.lineAmount}>{money(l.product.price * l.qty)}</Text>
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            )}

                            {/* Discount, Note & Summary inside Cart */}
                            <View style={s.cartDivider} />

                            <View style={s.inlineDiscountRow}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Ionicons name="pricetag-outline" size={16} color={colors.orangeDark} />
                                    <Text style={s.inlineLabel}>Discount (Rs.)</Text>
                                </View>
                                <TextInput
                                    value={discount}
                                    onChangeText={(t) => setDiscount(t.replace(/[^\d.]/g, ''))}
                                    placeholder="0.00"
                                    keyboardType="decimal-pad"
                                    placeholderTextColor={colors.muted}
                                    style={s.discountInput}
                                />
                            </View>

                            <View style={[s.searchBox, { marginTop: 10, marginBottom: 10 }]}>
                                <Ionicons name="document-text-outline" size={17} color={colors.muted} />
                                <TextInput
                                    value={notes}
                                    onChangeText={setNotes}
                                    placeholder="Invoice note (optional)"
                                    placeholderTextColor={colors.muted}
                                    style={s.searchInput}
                                />
                            </View>

                            <View style={s.cartSummaryBox}>
                                <View style={s.cartSumRow}>
                                    <Text style={s.cartSumLabel}>Subtotal</Text>
                                    <Text style={s.cartSumVal}>{money(subtotal)}</Text>
                                </View>
                                {discountValue > 0 ? (
                                    <View style={s.cartSumRow}>
                                        <Text style={[s.cartSumLabel, { color: colors.danger }]}>Discount</Text>
                                        <Text style={[s.cartSumVal, { color: colors.danger }]}>- {money(discountValue)}</Text>
                                    </View>
                                ) : null}
                                <View style={[s.cartSumRow, s.cartSumTotalRow]}>
                                    <Text style={s.cartGrandLabel}>Grand Total</Text>
                                    <Text style={s.cartGrandVal}>{money(grand)}</Text>
                                </View>
                            </View>
                        </View>
                    </View>
                </ScrollView>

                {/* Bottom Summary Bar */}
                <View style={[s.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                    <View style={{ flex: 1 }}>
                        <Text style={s.sumLabel}>
                            {discountValue > 0 ? `Saved ${money(discountValue)}` : `Subtotal ${money(subtotal)}`}
                        </Text>
                        <Text style={s.sumGrand}>{money(grand)}</Text>
                    </View>
                    <Pressable onPress={saveSale} disabled={busy} style={{ flex: 1.15 }}>
                        {({ pressed }) => (
                            <LinearGradient
                                colors={colors.gradientOrange}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[s.saveBtn, (pressed || busy) && { opacity: 0.9 }]}
                            >
                                {busy ? (
                                    <ActivityIndicator color="#fff" size="small" />
                                ) : (
                                    <>
                                        <Ionicons name="checkmark-circle" size={18} color="#fff" />
                                        <Text style={s.saveText}>Create Invoice</Text>
                                    </>
                                )}
                            </LinearGradient>
                        )}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>

            {/* Floating Product Fetched Toast */}
            {fetchedToast ? (
                <Animated.View
                    pointerEvents="box-none"
                    style={[
                        s.toastWrap,
                        {
                            top: Math.max(insets.top, 10) + 8,
                            opacity: toastAnim,
                            transform: [
                                {
                                    translateY: toastAnim.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [-24, 0],
                                    }),
                                },
                                {
                                    scale: toastAnim.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [0.95, 1],
                                    }),
                                },
                            ],
                        },
                    ]}
                >
                    <Pressable style={s.toastCard} onPress={dismissToast}>
                        {fetchedToast.product?.image ? (
                            <Image source={{ uri: fetchedToast.product.image }} style={s.toastThumb} />
                        ) : (
                            <View style={s.toastIconBox}>
                                <Ionicons name="checkmark-circle" size={22} color="#4ADE80" />
                            </View>
                        )}
                        <View style={{ flex: 1 }}>
                            <View style={s.toastEyebrowRow}>
                                <View style={s.toastDot} />
                                <Text style={s.toastEyebrow}>PRODUCT FETCHED</Text>
                            </View>
                            <Text style={s.toastTitle} numberOfLines={1}>
                                {fetchedToast.product?.name}
                            </Text>
                            <Text style={s.toastSub} numberOfLines={1}>
                                Added to bill · Stock {fetchedToast.product?.stock} {fetchedToast.product?.unit}
                            </Text>
                        </View>
                        <View style={s.toastPricePill}>
                            <Text style={s.toastPriceText}>{money(fetchedToast.product?.price)}</Text>
                        </View>
                    </Pressable>
                </Animated.View>
            ) : null}

            {/* Live Camera Barcode Scanner Modal */}
            <BarcodeScannerModal
                visible={scannerVisible}
                onClose={() => setScannerVisible(false)}
                onBarcodeDetected={(code, opts) => handleBarcodeDetected(code, { ...opts, fromScanner: true })}
                lookingUp={lookingUpBarcode}
                lastScanStatus={lastScanStatus}
            />

            {/* Customer Picker Modal (clean overlay above bottomBar & keyboard) */}
            <Modal
                visible={showCustomerPicker}
                transparent
                animationType="slide"
                onRequestClose={() => setShowCustomerPicker(false)}
            >
                <Pressable style={s.modalBackdrop} onPress={() => setShowCustomerPicker(false)}>
                    <Pressable style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 18) }]} onPress={() => {}}>
                        <View style={s.sheetHead}>
                            <Text style={s.sheetTitle}>Pick a customer</Text>
                            <Pressable hitSlop={10} onPress={() => setShowCustomerPicker(false)}>
                                <Ionicons name="close" size={22} color={colors.navy} />
                            </Pressable>
                        </View>
                        <View style={s.searchBox}>
                            <Ionicons name="search-outline" size={16} color={colors.muted} />
                            <TextInput
                                value={customerSearch}
                                onChangeText={(t) => {
                                    setCustomerSearch(t);
                                    setCustomerPage(1);
                                }}
                                placeholder="Search name, phone, email..."
                                placeholderTextColor={colors.muted}
                                style={s.searchInput}
                            />
                            {customerSearch ? (
                                <Pressable
                                    hitSlop={8}
                                    onPress={() => {
                                        setCustomerSearch('');
                                        setCustomerPage(1);
                                    }}
                                >
                                    <Ionicons name="close-circle" size={17} color={colors.muted} />
                                </Pressable>
                            ) : null}
                        </View>
                        <ScrollView style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                            {loadingCustomers ? (
                                <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                                    <ActivityIndicator size="small" color={colors.orange} />
                                </View>
                            ) : pickerCustomerRows.length === 0 ? (
                                <View style={s.emptyCart}>
                                    <Text style={s.emptyCartText}>No matching customers</Text>
                                </View>
                            ) : (
                                pickerCustomerRows.map((c) => (
                                    <Pressable
                                        key={String(c.id)}
                                        style={s.sheetRow}
                                        onPress={() => {
                                            setCustomer(c);
                                            setPhoneInput(c.phone);
                                            setCustomerNameInput(c.name);
                                            setCustomerAddressInput(c.address || '');
                                            setShowCustomerPicker(false);
                                        }}
                                    >
                                        <View style={s.avatar}>
                                            <Text style={s.avatarText}>{c.name.slice(0, 1).toUpperCase()}</Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={s.custName}>{c.name}</Text>
                                            <Text style={s.custPhone}>{c.phone || '—'}</Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                                    </Pressable>
                                ))
                            )}
                        </ScrollView>
                        <PaginationBar
                            compact
                            page={safeCustomerPage}
                            totalPages={pickerCustomersPages}
                            totalRows={pickerCustomersTotal}
                            pageSize={PICKER_PAGE_SIZE}
                            currentCount={pickerCustomerRows.length}
                            onPageChange={setCustomerPage}
                            loading={loadingCustomers}
                        />
                    </Pressable>
                </Pressable>
            </Modal>

            {/* Product Dropdown Picker Modal with API Search, Category Filter & Pagination */}
            <Modal
                visible={showProductPicker}
                transparent
                animationType="slide"
                onRequestClose={() => setShowProductPicker(false)}
            >
                <Pressable style={s.modalBackdrop} onPress={() => setShowProductPicker(false)}>
                    <Pressable style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 18) }]} onPress={() => {}}>
                        <View style={s.sheetHead}>
                            <Text style={s.sheetTitle}>Select Product</Text>
                            <Pressable hitSlop={10} onPress={() => setShowProductPicker(false)}>
                                <Ionicons name="close" size={22} color={colors.navy} />
                            </Pressable>
                        </View>
                        <View style={s.searchBox}>
                            <Ionicons name="search-outline" size={16} color={colors.muted} />
                            <TextInput
                                value={query}
                                onChangeText={(t) => {
                                    setQuery(t);
                                    setProductPage(1);
                                }}
                                placeholder="Search product name, barcode, category..."
                                placeholderTextColor={colors.muted}
                                style={s.searchInput}
                                autoFocus={false}
                            />
                            {query ? (
                                <Pressable
                                    hitSlop={8}
                                    onPress={() => {
                                        setQuery('');
                                        setProductPage(1);
                                    }}
                                >
                                    <Ionicons name="close-circle" size={17} color={colors.muted} />
                                </Pressable>
                            ) : null}
                        </View>
                        {categories.length > 0 ? (
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={s.pickerCatRow}
                            >
                                <Pressable
                                    onPress={() => {
                                        setPickerCategoryId('');
                                        setProductPage(1);
                                    }}
                                    style={[s.pickerCatChip, !pickerCategoryId && s.pickerCatChipActive]}
                                >
                                    <Text style={[s.pickerCatText, !pickerCategoryId && s.pickerCatTextActive]}>
                                        All
                                    </Text>
                                </Pressable>
                                {categories.map((cat) => {
                                    const active = String(pickerCategoryId) === String(cat.id);
                                    return (
                                        <Pressable
                                            key={String(cat.id)}
                                            onPress={() => {
                                                setPickerCategoryId(active ? '' : String(cat.id));
                                                setProductPage(1);
                                            }}
                                            style={[s.pickerCatChip, active && s.pickerCatChipActive]}
                                        >
                                            <Text style={[s.pickerCatText, active && s.pickerCatTextActive]}>
                                                {cat.name}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </ScrollView>
                        ) : null}
                        <ScrollView style={{ maxHeight: 320 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                            {loadingCatalog ? (
                                <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                                    <ActivityIndicator size="small" color={colors.orange} />
                                </View>
                            ) : pickerProductRows.length === 0 ? (
                                <View style={s.emptyCart}>
                                    <Ionicons name="cube-outline" size={28} color={colors.slate} />
                                    <Text style={s.emptyCartText}>No matching products</Text>
                                </View>
                            ) : (
                                pickerProductRows.map((p) => (
                                    <Pressable
                                        key={String(p.id)}
                                        style={s.productRow}
                                        onPress={() => {
                                            addProduct(p);
                                            showFetchedToast(p);
                                            setShowProductPicker(false);
                                        }}
                                    >
                                        {p.image ? (
                                            <Image source={{ uri: p.image }} style={s.itemThumb} />
                                        ) : (
                                            <View style={s.itemIcon}>
                                                <Ionicons name="cube-outline" size={18} color={colors.blue} />
                                            </View>
                                        )}
                                        <View style={{ flex: 1 }}>
                                            <Text style={s.productName} numberOfLines={1}>{p.name}</Text>
                                            <Text style={s.productPrice}>
                                                {money(p.price)} · Stock: {p.stock} {p.unit}
                                            </Text>
                                        </View>
                                        <View style={s.addBtn}>
                                            <Ionicons name="add" size={18} color="#fff" />
                                        </View>
                                    </Pressable>
                                ))
                            )}
                        </ScrollView>
                        <PaginationBar
                            compact
                            page={safeProductPage}
                            totalPages={pickerProductsPages}
                            totalRows={pickerProductsTotal}
                            pageSize={PICKER_PAGE_SIZE}
                            currentCount={pickerProductRows.length}
                            onPageChange={setProductPage}
                            loading={loadingCatalog}
                        />
                    </Pressable>
                </Pressable>
            </Modal>

            {/* Created Invoice Quick Actions Modal */}
            <Modal visible={Boolean(createdReceipt)} transparent animationType="fade" onRequestClose={() => setCreatedReceipt(null)}>
                <View style={s.receiptOverlay}>
                    <View style={s.receiptCard}>
                        <View style={s.receiptBadge}>
                            <Ionicons name="checkmark-circle" size={38} color={colors.success} />
                        </View>
                        <Text style={s.receiptTitle}>Invoice Created!</Text>
                        <Text style={s.receiptSub}>
                            #{createdReceipt?.invoiceNumber} · {createdReceipt?.customerName}
                        </Text>
                        <Text style={s.receiptTotal}>{money(createdReceipt?.grandTotal)}</Text>

                        {createdReceipt?.customerPhone ? (
                            <Pressable
                                style={s.receiptWaBtn}
                                onPress={() =>
                                    dispatchInvoiceWhatsApp({
                                        saleId: createdReceipt.id,
                                        invoiceNo: createdReceipt.invoiceNumber,
                                        customerName: createdReceipt.customerName,
                                        customerPhone: createdReceipt.customerPhone,
                                        amountText: money(createdReceipt.grandTotal),
                                        isGuest,
                                    })
                                }
                            >
                                <Ionicons name="logo-whatsapp" size={18} color="#fff" />
                                <Text style={s.receiptWaText}>Send on WhatsApp</Text>
                            </Pressable>
                        ) : null}

                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, width: '100%' }}>
                            <Pressable
                                style={s.receiptSecondaryBtn}
                                onPress={() => {
                                    const r = createdReceipt;
                                    setCreatedReceipt(null);
                                    if (r?.rawSale) {
                                        navigation.replace('InvoiceDetail', {
                                            invoice: {
                                                id: r.id,
                                                no: r.invoiceNumber,
                                                date: getTodayLocalDate(),
                                                customer: r.customerName,
                                                phone: r.customerPhone,
                                                status: r.status,
                                                amount: r.grandTotal,
                                                items: [],
                                            },
                                        });
                                    } else {
                                        navigation.goBack();
                                    }
                                }}
                            >
                                <Text style={s.receiptSecondaryText}>View Invoice</Text>
                            </Pressable>
                            <Pressable
                                style={[s.receiptSecondaryBtn, { backgroundColor: colors.orange }]}
                                onPress={() => setCreatedReceipt(null)}
                            >
                                <Text style={[s.receiptSecondaryText, { color: '#fff' }]}>New Sale</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const shadow = {
    shadowColor: colors.navy,
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
};

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -28 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: 12, ...shadow },
    sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginBottom: 8 },
    scanHeaderRow: { flexDirection: 'row', alignItems: 'center' },
    scanSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: -4 },
    scanPrimaryBtn: { height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    scanPrimaryText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#fff' },
    quickCodeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
    fetchBtn: { height: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
    fetchBtnText: { fontFamily: fonts.bold, fontSize: 13.5, color: '#fff' },
    scanResultBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, marginTop: 10 },
    scanResultText: { fontFamily: fonts.bold, fontSize: 12.5, flex: 1 },

    custInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3F5F9', borderRadius: 14, paddingHorizontal: 12, height: 44, marginTop: 8 },
    ccCode: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    custInput: { flex: 1, fontFamily: fonts.semibold, fontSize: 13.5, color: colors.navy, paddingVertical: 0 },
    custPlainInput: { height: 44, borderRadius: 14, backgroundColor: '#F3F5F9', paddingHorizontal: 12, fontFamily: fonts.semibold, fontSize: 13.5, color: colors.navy },

    avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8EEF7', alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontFamily: fonts.bold, fontSize: 15, color: colors.blue },
    custName: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    custPhone: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    linkBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#EEF3FA' },
    linkText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.blue },

    dropdownBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F3F5F9', borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 11 },
    dropdownIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#E8EEF7', alignItems: 'center', justifyContent: 'center' },
    dropdownTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    dropdownSub: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 1 },

    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3F5F9', borderRadius: 14, paddingHorizontal: 12, height: 44, marginBottom: 8 },
    searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text, paddingVertical: 0 },
    pickerCatRow: { gap: 8, paddingBottom: 10 },
    pickerCatChip: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F8FAFC' },
    pickerCatChipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
    pickerCatText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.navy },
    pickerCatTextActive: { color: '#fff' },

    productRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    itemThumb: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEF3FA' },
    itemIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    productName: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    productPrice: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    addBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },

    itemsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
    countPill: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.blue, backgroundColor: '#E8EEF7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
    emptyCart: { alignItems: 'center', paddingVertical: 18 },
    emptyCartText: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginTop: 6 },

    lineBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 15,
        borderWidth: 1,
        borderColor: '#E5EAF2',
        padding: 12,
    },
    lineTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    cartThumb: { width: 46, height: 46, borderRadius: 12, backgroundColor: '#EEF3FA' },
    cartThumbPlaceholder: { width: 46, height: 46, borderRadius: 12, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    lineName: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy, lineHeight: 19 },
    lineSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    lineTrashBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center' },
    lineBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E9EEF5', gap: 8 },
    stockPill: { backgroundColor: '#E8EEF7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    stockPillText: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.blue },
    lineAmount: { fontFamily: fonts.extrabold, fontSize: 15, color: colors.navy, flex: 1, textAlign: 'right' },

    qtyBox: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: '#fff', overflow: 'hidden' },
    qtyBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3F5F9' },
    qtyText: { width: 30, textAlign: 'center', fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },

    cartDivider: { height: 1, backgroundColor: '#EEF1F6', marginVertical: 14 },
    inlinePayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    inlineLabel: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    statusChips: { flexDirection: 'row', gap: 8 },
    statusChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
    statusChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    statusChipText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.navy },

    inlineDiscountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    discountInput: { width: 126, height: 42, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', paddingHorizontal: 12, textAlign: 'right', fontFamily: fonts.bold, fontSize: 14.5, color: colors.navy },

    cartSummaryBox: { backgroundColor: '#F3F6FB', borderRadius: 14, padding: 12, gap: 6 },
    cartSumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cartSumLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.slate },
    cartSumVal: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    cartSumTotalRow: { marginTop: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#DCE3EE' },
    cartGrandLabel: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.navy },
    cartGrandVal: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.success },

    bottomBar: {
        position: 'absolute', left: 0, right: 0, bottom: 0,
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingHorizontal: 16, paddingTop: 12,
        backgroundColor: 'rgba(255,255,255,0.98)',
        borderTopWidth: 1, borderTopColor: '#EEF1F6',
    },
    sumLabel: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted },
    sumGrand: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.navy },
    saveBtn: { height: 50, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    saveText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },

    modalBackdrop: { flex: 1, backgroundColor: 'rgba(11,46,89,0.4)', justifyContent: 'flex-end' },
    sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, maxHeight: '78%' },
    sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
    sheetTitle: { fontFamily: fonts.bold, fontSize: 16.5, color: colors.navy },
    sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EEF1F6' },

    receiptOverlay: { flex: 1, backgroundColor: 'rgba(11,46,89,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    receiptCard: { width: '100%', backgroundColor: '#fff', borderRadius: 24, padding: 22, alignItems: 'center', ...shadow },
    receiptBadge: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#E7F7EE', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
    receiptTitle: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.navy },
    receiptSub: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.muted, marginTop: 4 },
    receiptTotal: { fontFamily: fonts.extrabold, fontSize: 24, color: colors.navy, marginTop: 8, marginBottom: 16 },
    receiptWaBtn: { width: '100%', height: 48, borderRadius: 14, backgroundColor: '#16A34A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    receiptWaText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#fff' },
    receiptSecondaryBtn: { flex: 1, height: 46, borderRadius: 14, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    receiptSecondaryText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },

    toastWrap: {
        position: 'absolute',
        left: 14,
        right: 14,
        zIndex: 900,
        elevation: 20,
    },
    toastCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: colors.navy,
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: '#22C55E',
        padding: 12,
        shadowColor: '#000',
        shadowOpacity: 0.22,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 10,
    },
    toastThumb: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#134A85',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
    },
    toastIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(34, 197, 94, 0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    toastEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    toastDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#4ADE80' },
    toastEyebrow: { fontFamily: fonts.bold, fontSize: 10, color: '#4ADE80', letterSpacing: 0.6 },
    toastTitle: { fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF', marginTop: 1 },
    toastSub: { fontFamily: fonts.medium, fontSize: 11.5, color: '#CBD5E1', marginTop: 1 },
    toastPricePill: {
        backgroundColor: colors.orange,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
    },
    toastPriceText: { fontFamily: fonts.extrabold, fontSize: 12.5, color: '#FFFFFF' },
});
