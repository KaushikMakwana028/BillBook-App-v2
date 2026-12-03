import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from '../components/Header';
import { BarcodeView } from '../components/BarcodeView';
import { PaginationBar } from '../components/PaginationBar';
import { useAuth } from '../context/AuthContext';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { resolveProductImageUrl } from '../utils/imageUrl';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { colors, fonts } from '../theme';

const PAGE_SIZE = 10;

const money = (n) => {
    const [i, d] = Number(n || 0).toFixed(2).split('.');
    const last3 = i.slice(-3);
    const rest = i.slice(0, -3);
    const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
    return `Rs. ${grouped}.${d}`;
};

const SEED = [
    { id: 101, name: 'shirt', sku: 'SKU-001', barcode: '8901234500011', category: 'Apparel', categoryId: 'cat1', price: 1200, purchasePrice: 800, stock: 24, unit: 'pc', description: '' },
    { id: 102, name: 'Punching', sku: 'SKU-002', barcode: '8901234500028', category: 'Services', categoryId: 'cat3', price: 600, purchasePrice: 300, stock: 999, unit: 'job', description: '' },
    { id: 103, name: 'Jeans', sku: 'SKU-003', barcode: '8901234500035', category: 'Apparel', categoryId: 'cat1', price: 2400, purchasePrice: 1650, stock: 12, unit: 'pc', description: '' },
    { id: 104, name: 'Kurta', sku: 'SKU-004', barcode: '8901234500042', category: 'Apparel', categoryId: 'cat1', price: 900, purchasePrice: 550, stock: 4, unit: 'pc', description: '' },
    { id: 105, name: 'Saree', sku: 'SKU-005', barcode: '8901234500059', category: 'Apparel', categoryId: 'cat1', price: 3200, purchasePrice: 2200, stock: 0, unit: 'pc', description: '' },
    { id: 106, name: 'Gift Wrap', sku: 'SKU-006', barcode: '8901234500066', category: 'Packaging', categoryId: 'cat2', price: 50, purchasePrice: 20, stock: 180, unit: 'pc', description: '' },
];

const LOW_STOCK = 5;

const getEffectiveBarcode = (p) =>
    String(p?.barcode || p?.sku || (p?.id ? `BB${String(p.id).padStart(6, '0')}` : '')).trim();

const normalizeProduct = (p) => {
    const rawImg = p.image || p.product_image || p.image_url || p.photo || p.img;
    const barcodeVal = String(p.barcode || p.sku || '').trim();
    const productOwnActive =
        p.isActive !== undefined
            ? Number(p.isActive) === 1
            : String(p.product_status || p.status || 'active').toLowerCase() !== 'inactive';
    const categoryActive =
        p.category_is_active !== undefined ? Number(p.category_is_active) === 1 : true;
    const effectiveStatus =
        p.status === 'inactive' || !productOwnActive || !categoryActive ? 'inactive' : 'active';
    return {
        id: p.id,
        name: p.name || '',
        sku: String(p.sku || barcodeVal || `BB${String(p.id || 0).padStart(4, '0')}`),
        barcode: barcodeVal,
        categoryId: p.category_id ?? p.categoryId ?? p.category?.id ?? '',
        category: p.category_name || (typeof p.category === 'string' ? p.category : p.category?.name) || 'General',
        price: parseFloat(p.sale_price ?? p.price ?? 0) || 0,
        purchasePrice: parseFloat(p.purchase_price ?? p.costPrice ?? 0) || 0,
        stock: parseInt(p.quantity ?? p.stock ?? 0, 10) || 0,
        unit: p.unit || 'pc',
        description: p.description || '',
        image: resolveProductImageUrl(rawImg),
        productStatus: productOwnActive ? 'active' : 'inactive',
        categoryIsActive: categoryActive,
        status: effectiveStatus,
    };
};

export default function ProductsScreen({ navigation, route }) {
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [items, setItems] = useState(isGuest ? SEED : []);
    const [categories, setCategories] = useState([]);
    const [totalCount, setTotalCount] = useState(isGuest ? SEED.length : 0);
    const [totalPagesApi, setTotalPagesApi] = useState(1);
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(!isGuest);
    const [refreshing, setRefreshing] = useState(false);
    const [query, setQuery] = useState('');
    const debouncedQuery = useDebouncedValue(query, 300);
    const [selectedCatId, setSelectedCatId] = useState('');

    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [barcodeItem, setBarcodeItem] = useState(null);

    const scrollRef = useRef(null);
    const bodyY = useRef(0);
    const listY = useRef(0);
    const itemsRef = useRef(items);

    useEffect(() => {
        itemsRef.current = items;
    }, [items]);

    const loadCategories = useCallback(async () => {
        if (isGuest) {
            setCategories([
                { id: 'cat1', name: 'Apparel' },
                { id: 'cat2', name: 'Packaging' },
                { id: 'cat3', name: 'Services' },
            ]);
            return;
        }
        try {
            const catRes = await categoryService.getCategories({ status: 'all' }, { useCache: false });
            if (catRes?.status && catRes?.data) {
                const catList = Array.isArray(catRes.data) ? catRes.data : catRes.data.categories || [];
                setCategories(catList);
            }
        } catch {
            // ignore category fetch failure
        }
    }, [isGuest]);

    const loadCatalog = useCallback(
        async (targetPage = page, isRefresh = false) => {
            if (isGuest) {
                await loadCategories();
                setLoading(false);
                setRefreshing(false);
                return;
            }
            if (isRefresh) {
                setRefreshing(true);
                loadCategories();
            } else {
                setLoading(true);
            }

            try {
                const params = {
                    page: targetPage,
                    limit: PAGE_SIZE,
                };
                if (debouncedQuery.trim()) params.search = debouncedQuery.trim();
                if (selectedCatId) params.category_id = selectedCatId;

                const prodRes = await productService.getProducts(params, { useCache: false });

                if (prodRes?.status && prodRes?.data) {
                    const list = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data.products || [];
                    const normalized = list.map(normalizeProduct);
                    setItems(normalized);
                    const total =
                        prodRes.data.total_rows !== undefined
                            ? Number(prodRes.data.total_rows)
                            : normalized.length;
                    const tPages =
                        prodRes.data.total_pages !== undefined
                            ? Number(prodRes.data.total_pages)
                            : Math.max(1, Math.ceil(total / PAGE_SIZE));
                    setTotalCount(total);
                    setTotalPagesApi(Math.max(1, tPages));
                } else {
                    setItems([]);
                    setTotalCount(0);
                    setTotalPagesApi(1);
                }
            } catch (err) {
                Alert.alert('Products', err?.message || 'Failed to load catalog.');
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [isGuest, page, debouncedQuery, selectedCatId, loadCategories]
    );

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadCategories();
        });
        return () => {
            cancelled = true;
        };
    }, [loadCategories]);

    useEffect(() => {
        if (isGuest) {
            Promise.resolve().then(() => setLoading(false));
            return;
        }
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) setLoading(true);
        });
        const params = {
            page,
            limit: PAGE_SIZE,
        };
        if (debouncedQuery.trim()) params.search = debouncedQuery.trim();
        if (selectedCatId) params.category_id = selectedCatId;

        productService
            .getProducts(params, { useCache: false })
            .then((prodRes) => {
                if (cancelled) return;
                if (prodRes?.status && prodRes?.data) {
                    const list = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data.products || [];
                    const normalized = list.map(normalizeProduct);
                    setItems(normalized);
                    const total =
                        prodRes.data.total_rows !== undefined
                            ? Number(prodRes.data.total_rows)
                            : normalized.length;
                    const tPages =
                        prodRes.data.total_pages !== undefined
                            ? Number(prodRes.data.total_pages)
                            : Math.max(1, Math.ceil(total / PAGE_SIZE));
                    setTotalCount(total);
                    setTotalPagesApi(Math.max(1, tPages));
                } else {
                    setItems([]);
                    setTotalCount(0);
                    setTotalPagesApi(1);
                }
            })
            .catch((err) => {
                if (!cancelled) Alert.alert('Products', err?.message || 'Failed to load catalog.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isGuest, page, debouncedQuery, selectedCatId]);

    const editProductId = route?.params?.editProductId;
    const initialProductParam = route?.params?.initialProduct;
    useEffect(() => {
        if (!editProductId && !initialProductParam) return;
        let cancelled = false;
        navigation?.setParams?.({ editProductId: undefined, initialProduct: undefined });
        if (isGuest) {
            Promise.resolve().then(() => {
                if (cancelled) return;
                const found = itemsRef.current.find((p) => String(p.id) === String(editProductId));
                if (found) setEditing(found);
                else if (initialProductParam) setEditing(normalizeProduct(initialProductParam));
            });
            return () => {
                cancelled = true;
            };
        }
        productService
            .getProductDetail(editProductId || initialProductParam?.id)
            .then((res) => {
                if (cancelled) return;
                const detail = res?.data?.product || res?.data || null;
                if (res?.status && detail && detail.id) {
                    setEditing(normalizeProduct(detail));
                } else if (initialProductParam) {
                    setEditing(normalizeProduct(initialProductParam));
                }
            })
            .catch(() => {
                if (!cancelled && initialProductParam) {
                    setEditing(normalizeProduct(initialProductParam));
                }
            });
        return () => {
            cancelled = true;
        };
    }, [editProductId, initialProductParam, isGuest, navigation]);

    const filteredGuest = useMemo(() => {
        if (!isGuest) return items;
        const q = query.trim().toLowerCase();
        return items.filter((p) => {
            if (selectedCatId && String(p.categoryId) !== String(selectedCatId)) return false;
            if (!q) return true;
            return (
                p.name.toLowerCase().includes(q) ||
                p.sku.toLowerCase().includes(q) ||
                p.barcode.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q)
            );
        });
    }, [items, isGuest, query, selectedCatId]);

    const effectiveTotal = isGuest ? filteredGuest.length : totalCount;
    const totalPages = isGuest ? Math.max(1, Math.ceil(filteredGuest.length / PAGE_SIZE)) : totalPagesApi;
    const safePage = Math.min(page, totalPages);
    const pageRows = isGuest
        ? filteredGuest.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
        : items;

    const goPage = (nextPage) => {
        if (nextPage < 1 || nextPage > totalPages || nextPage === safePage) return;
        setPage(nextPage);
        scrollRef.current?.scrollTo({
            y: Math.max(0, bodyY.current + listY.current - 12),
            animated: true,
        });
    };

    const resetFilters = () => {
        setQuery('');
        setSelectedCatId('');
        setPage(1);
    };

    const save = async (draft) => {
        if (isGuest) {
            const catName =
                categories.find((c) => String(c.id) === String(draft.categoryId))?.name ||
                draft.category ||
                'General';
            const nextImage = draft.imageRemoved
                ? ''
                : draft.pickedImage?.uri || draft.image || '';
            const nextItem = {
                ...draft,
                image: nextImage,
                category: catName,
                productStatus: draft.status || 'active',
                status: draft.status || 'active',
                sku: draft.barcode || draft.sku || `BB${String(Date.now()).slice(-6)}`,
            };
            delete nextItem.pickedImage;
            delete nextItem.imageRemoved;
            setItems((prev) => {
                if (draft.id) return prev.map((p) => (p.id === draft.id ? nextItem : p));
                return [{ ...nextItem, id: Date.now() }, ...prev];
            });
            setEditing(null);
            return;
        }

        setSaving(true);
        try {
            const catId = draft.categoryId || categories[0]?.id || '';
            const baseFields = {
                name: draft.name.trim(),
                category: catId,
                category_id: catId,
                price: String(draft.price),
                sale_price: String(draft.price),
                costPrice: String(draft.purchasePrice || 0),
                purchase_price: String(draft.purchasePrice || 0),
                stock: String(draft.stock),
                quantity: String(draft.stock),
                barcode: (draft.barcode || '').trim(),
                unit: (draft.unit || 'pc').trim(),
                description: (draft.description || '').trim(),
                status: draft.status || 'active',
            };

            // ------------------------------------------------------------------
            // Build the multipart payload safely for every platform.
            // ------------------------------------------------------------------
            let payload;

            if (draft.pickedImage?.uri) {
                const asset = draft.pickedImage;

                // 1. Normalise URI: keep Android content:// query params intact,
                //    while stripping URL hash/query from file:// URIs if present.
                const rawUri = String(asset.uri || '');
                const cleanUri = rawUri.startsWith('content://')
                    ? rawUri
                    : rawUri.split('#')[0].split('?')[0];

                if (!cleanUri) {
                    Alert.alert('Invalid image', 'Could not read the selected image. Please pick another.');
                    setSaving(false);
                    return;
                }

                // 2. Derive extension + mime type with guaranteed string fallbacks.
                const extMatch = cleanUri.match(/\.([a-zA-Z0-9]+)$/);
                const ext = (extMatch?.[1] || 'jpg').toLowerCase();
                const mimeFromExt =
                    ext === 'png' ? 'image/png'
                        : ext === 'webp' ? 'image/webp'
                            : ext === 'heic' || ext === 'heif' ? 'image/heic'
                                : 'image/jpeg';
                const mimeType = asset.mimeType || mimeFromExt;
                const fileName = asset.fileName || `product_${Date.now()}.${ext}`;

                // 3. Web target: RN's FormData part protocol doesn't work.
                //    If ImagePicker supplied a real File/Blob, use it.
                if (Platform.OS === 'web') {
                    const file = asset.file; // expo-image-picker supplies this on web
                    const formData = new FormData();
                    Object.entries(baseFields).forEach(([k, v]) => formData.append(k, String(v ?? '')));
                    if (draft.id) formData.append('id', String(draft.id));
                    if (file) {
                        formData.append('product_image', file, fileName);
                    }
                    payload = formData;
                } else {
                    // 4. Native: pass { uri, name, type } — all three must be strings.
                    const formData = new FormData();
                    Object.entries(baseFields).forEach(([k, v]) => formData.append(k, String(v ?? '')));
                    if (draft.id) formData.append('id', String(draft.id));

                    formData.append('product_image', {
                        uri: cleanUri,
                        name: fileName,
                        type: mimeType,
                    });

                    payload = formData;
                }
            } else {
                payload = {
                    ...baseFields,
                    ...(draft.id ? { id: draft.id } : {}),
                    ...(draft.id && draft.imageRemoved
                        ? { remove_image: 1, product_image: '', image: '' }
                        : {}),
                };
            }

            let res;
            if (draft.id) {
                res = await productService.updateProduct(payload);
            } else {
                res = await productService.addProduct(payload);
            }

            if (res?.status) {
                setEditing(null);
                setPage(1);
                await loadCatalog(1, true);
            } else {
                Alert.alert('Save failed', res?.message || 'Could not save product.');
            }
        } catch (err) {
            Alert.alert('Error', err?.message || 'Network error while saving product.');
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = (p) =>
        Alert.alert('Delete product?', `${p.name} will be removed.`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    if (isGuest) {
                        setItems((prev) => prev.filter((x) => x.id !== p.id));
                        return;
                    }
                    try {
                        const res = await productService.deleteProduct(p.id);
                        if (res?.status) {
                            await loadCatalog(page, true);
                        } else {
                            Alert.alert('Delete failed', res?.message || 'Could not delete product.');
                        }
                    } catch (err) {
                        Alert.alert('Error', err?.message || 'Network error deleting product.');
                    }
                },
            },
        ]);

    return (
        <View style={s.screen}>
            <ScrollView
                ref={scrollRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 140 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadCatalog(page, true)}
                        tintColor={colors.orange}
                    />
                }
            >
                <Header
                    title="Products"
                    subtitle={`${effectiveTotal} items`}
                    bottomSpace={28}
                    onBack={() => navigation.goBack()}
                    actions={[
                        {
                            icon: 'add',
                            onPress: () =>
                                setEditing({
                                    name: '',
                                    sku: '',
                                    barcode: '',
                                    categoryId: categories[0]?.id || '',
                                    category: categories[0]?.name || '',
                                    price: '',
                                    purchasePrice: '',
                                    stock: '',
                                    unit: 'pc',
                                    description: '',
                                    image: '',
                                }),
                        },
                    ]}
                />

                <View
                    style={s.body}
                    onLayout={(e) => {
                        bodyY.current = e.nativeEvent.layout.y;
                    }}
                >
                    <View style={s.card}>
                        <View style={s.searchBox}>
                            <Ionicons name="search-outline" size={18} color={colors.muted} />
                            <TextInput
                                value={query}
                                onChangeText={(t) => {
                                    setQuery(t);
                                    setPage(1);
                                }}
                                placeholder="Search product, barcode, category..."
                                placeholderTextColor={colors.muted}
                                style={s.searchInput}
                                returnKeyType="search"
                            />
                            {query ? (
                                <Pressable
                                    hitSlop={10}
                                    onPress={() => {
                                        setQuery('');
                                        setPage(1);
                                    }}
                                >
                                    <Ionicons name="close-circle" size={18} color={colors.muted} />
                                </Pressable>
                            ) : null}
                        </View>

                        {categories.length > 0 ? (
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={s.catFilterRow}
                            >
                                <Pressable
                                    onPress={() => {
                                        setSelectedCatId('');
                                        setPage(1);
                                    }}
                                    style={[s.catChip, !selectedCatId && s.catChipActive]}
                                >
                                    <Text style={[s.catChipText, !selectedCatId && s.catChipTextActive]}>All Categories</Text>
                                </Pressable>
                                {categories.map((c) => {
                                    const active = String(selectedCatId) === String(c.id);
                                    const catInactive = String(c.status || '').toLowerCase() === 'inactive' || Number(c.isActive) === 0;
                                    return (
                                        <Pressable
                                            key={String(c.id)}
                                            onPress={() => {
                                                setSelectedCatId(active ? '' : String(c.id));
                                                setPage(1);
                                            }}
                                            style={[s.catChip, active && s.catChipActive]}
                                        >
                                            <Text style={[s.catChipText, active && s.catChipTextActive]}>
                                                {c.name}{catInactive ? ' (Inactive)' : ''}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </ScrollView>
                        ) : null}
                    </View>

                    <View
                        onLayout={(e) => {
                            listY.current = e.nativeEvent.layout.y;
                        }}
                    >
                        {loading ? (
                            <View style={[s.card, s.empty]}>
                                <ActivityIndicator color={colors.orange} size="small" />
                                <Text style={s.pSku}>Loading products...</Text>
                            </View>
                        ) : pageRows.length === 0 ? (
                            <View style={[s.card, s.empty]}>
                                <Ionicons name="cube-outline" size={30} color={colors.slate} />
                                <Text style={s.emptyTitle}>No products</Text>
                                {(query || selectedCatId) ? (
                                    <Pressable onPress={resetFilters} style={s.resetFilterBtn}>
                                        <Text style={s.resetFilterText}>Clear filters</Text>
                                    </Pressable>
                                ) : null}
                            </View>
                        ) : (
                            pageRows.map((p) => {
                                const outOfStock = p.stock <= 0;
                                const low = !outOfStock && p.stock <= LOW_STOCK;
                                const isInactive = p.status === 'inactive';
                                const code = getEffectiveBarcode(p);
                                return (
                                    <Pressable
                                        key={String(p.id)}
                                        onPress={() => setEditing(p)}
                                        style={({ pressed }) => [
                                            s.card,
                                            s.row,
                                            isInactive && { opacity: 0.78 },
                                            pressed && { transform: [{ scale: 0.99 }] },
                                        ]}
                                    >
                                        <View style={s.rowTop}>
                                            {p.image ? (
                                                <Image source={{ uri: p.image }} style={s.thumb} />
                                            ) : (
                                                <View style={s.thumbPlaceholder}>
                                                    <Ionicons name="cube-outline" size={20} color={colors.blue} />
                                                </View>
                                            )}
                                            <View style={{ flex: 1 }}>
                                                <Text style={s.pName} numberOfLines={1}>{p.name}</Text>
                                                <Text style={s.pSku}>{p.category}</Text>
                                            </View>
                                            <View style={{ alignItems: 'flex-end', gap: 4 }}>
                                                {isInactive ? (
                                                    <View style={[s.badge, { backgroundColor: '#F1F5F9' }]}>
                                                        <Text style={[s.badgeText, { color: colors.slate }]}>Inactive</Text>
                                                    </View>
                                                ) : null}
                                                {outOfStock ? (
                                                    <View style={[s.badge, { backgroundColor: '#FDECEC' }]}>
                                                        <Text style={[s.badgeText, { color: colors.danger }]}>Out of stock</Text>
                                                    </View>
                                                ) : low ? (
                                                    <View style={[s.badge, { backgroundColor: '#FFF4E5' }]}>
                                                        <Text style={[s.badgeText, { color: colors.orangeDark }]}>Low stock</Text>
                                                    </View>
                                                ) : (
                                                    <View style={[s.badge, { backgroundColor: '#E7F7EE' }]}>
                                                        <Text style={[s.badgeText, { color: colors.success }]}>In stock</Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>

                                        {/* Live Code-128B Barcode Strip (matches BillBook) */}
                                        {code ? (
                                            <Pressable
                                                onPress={() => setBarcodeItem(p)}
                                                style={s.barcodeStrip}
                                            >
                                                <BarcodeView
                                                    value={code}
                                                    height={30}
                                                    barWidth={1.25}
                                                    showText={false}
                                                    barColor={colors.navy}
                                                    backgroundColor="#F8FAFC"
                                                    style={{ paddingVertical: 4, paddingHorizontal: 8 }}
                                                />
                                                <View style={s.barcodeBadge}>
                                                    <Ionicons name="barcode-outline" size={14} color={colors.orangeDark} />
                                                    <Text style={s.barcodeBadgeText}>Print</Text>
                                                </View>
                                            </Pressable>
                                        ) : null}

                                        <View style={s.rowBottom}>
                                            <View>
                                                <Text style={s.metaLabel}>Price</Text>
                                                <Text style={s.price}>{money(p.price)}</Text>
                                            </View>
                                            <View>
                                                <Text style={s.metaLabel}>Stock</Text>
                                                <Text style={[s.stock, (outOfStock || low) && { color: colors.danger }]}>
                                                    {p.stock} {p.unit}
                                                </Text>
                                            </View>
                                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                                <Pressable
                                                    style={[s.actBtn, { backgroundColor: '#EEF3FA' }]}
                                                    onPress={() => setBarcodeItem(p)}
                                                    hitSlop={6}
                                                >
                                                    <Ionicons name="barcode-outline" size={17} color={colors.navy} />
                                                </Pressable>
                                                <Pressable style={s.actBtn} onPress={() => confirmDelete(p)} hitSlop={6}>
                                                    <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                                </Pressable>
                                            </View>
                                        </View>
                                    </Pressable>
                                );
                            })
                        )}
                    </View>

                    <PaginationBar
                        page={safePage}
                        totalPages={totalPages}
                        totalRows={effectiveTotal}
                        pageSize={PAGE_SIZE}
                        currentCount={pageRows.length}
                        onPageChange={goPage}
                        loading={loading}
                    />
                </View>
            </ScrollView>

            {editing ? (
                <ProductEditor
                    draft={editing}
                    categories={categories}
                    saving={saving}
                    isGuest={isGuest}
                    onClose={() => setEditing(null)}
                    onSave={save}
                />
            ) : null}

            {barcodeItem ? (
                <BarcodeSheetModal
                    product={barcodeItem}
                    isGuest={isGuest}
                    onClose={() => setBarcodeItem(null)}
                />
            ) : null}
        </View>
    );
}

function ProductEditor({ draft, categories, saving, isGuest, onClose, onSave }) {
    const insets = useSafeAreaInsets();
    const [form, setForm] = useState({
        id: draft.id,
        name: draft.name || '',
        barcode: draft.barcode || draft.sku || '',
        categoryId: draft.categoryId || categories[0]?.id || '',
        category: draft.category || '',
        price: String(draft.price ?? ''),
        purchasePrice: String(draft.purchasePrice ?? ''),
        stock: String(draft.stock ?? ''),
        unit: draft.unit || 'pc',
        description: draft.description || '',
        status: draft.productStatus || draft.status || 'active',
    });
    const [image, setImage] = useState(draft.image || '');
    const [pickedImage, setPickedImage] = useState(null);
    const [imageRemoved, setImageRemoved] = useState(false);
    const [imgError, setImgError] = useState(false);
    const [generatingBarcode, setGeneratingBarcode] = useState(false);

    const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
    const previewUri = imageRemoved ? '' : pickedImage?.uri || image;

    const pickProductImage = async (source) => {
        try {
            const isCamera = source === 'camera';
            const perm = isCamera
                ? await ImagePicker.requestCameraPermissionsAsync()
                : await ImagePicker.requestMediaLibraryPermissionsAsync();

            if (!perm?.granted) {
                Alert.alert(
                    isCamera ? 'Camera Permission Required' : 'Photos Permission Required',
                    `Please allow ${isCamera ? 'camera' : 'photo library'} access in Settings to select a product image.`,
                    [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Open Settings', onPress: () => Linking.openSettings() },
                    ]
                );
                return;
            }

            const options = {
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.8,
            };

            const result = isCamera
                ? await ImagePicker.launchCameraAsync(options)
                : await ImagePicker.launchImageLibraryAsync(options);

            if (!result.canceled && result.assets?.[0]?.uri) {
                setPickedImage(result.assets[0]);
                setImageRemoved(false);
                setImgError(false);
            }
        } catch (err) {
            Alert.alert('Image Picker Error', err?.message || 'Could not select image.');
        }
    };

    const removeProductImage = () => {
        setPickedImage(null);
        setImage('');
        setImageRemoved(true);
        setImgError(false);
    };

    const generateCode = async () => {
        if (isGuest) {
            set('barcode', String(Math.floor(1000000000 + Math.random() * 9000000000)));
            return;
        }
        setGeneratingBarcode(true);
        try {
            const res = await productService.generateBarcode();
            if (res?.status && res?.data?.barcode) {
                set('barcode', String(res.data.barcode));
            } else {
                set('barcode', String(Math.floor(1000000000 + Math.random() * 9000000000)));
            }
        } catch {
            set('barcode', String(Math.floor(1000000000 + Math.random() * 9000000000)));
        } finally {
            setGeneratingBarcode(false);
        }
    };

    const commit = () => {
        if (!form.name.trim()) return Alert.alert('Name required', 'Please enter a product name.');
        onSave({
            ...form,
            image,
            pickedImage,
            imageRemoved,
            price: Math.max(0, parseFloat(form.price) || 0),
            purchasePrice: Math.max(0, parseFloat(form.purchasePrice) || 0),
            stock: Math.max(0, parseInt(form.stock, 10) || 0),
        });
    };

    return (
        <Modal visible transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={s.backdrop}
            >
                <Pressable style={s.backdropDismiss} onPress={onClose} />
                <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
                    <View style={s.sheetHead}>
                        <Text style={s.sheetTitle}>{draft.id ? 'Edit product' : 'New product'}</Text>
                        <Pressable hitSlop={10} onPress={onClose}>
                            <Ionicons name="close" size={22} color={colors.navy} />
                        </Pressable>
                    </View>

                    <ScrollView style={s.sheetScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                        <View style={s.imgEditorCard}>
                            <Pressable
                                onPress={() => pickProductImage('gallery')}
                                style={s.imgPreviewWrap}
                            >
                                {previewUri && !imgError ? (
                                    <Image
                                        source={{ uri: previewUri }}
                                        style={s.imgPreview}
                                        onError={() => setImgError(true)}
                                    />
                                ) : (
                                    <View style={s.imgPlaceholder}>
                                        <Ionicons name="image-outline" size={26} color={colors.blue} />
                                        <Text style={s.imgPlaceholderText}>Photo</Text>
                                    </View>
                                )}
                            </Pressable>

                            <View style={s.imgControlsCol}>
                                <Text style={s.imgEditorTitle}>Product Image</Text>
                                <Text style={s.imgEditorSub}>
                                    {previewUri ? 'Tap Gallery or Camera to replace' : 'Add photo from gallery or camera'}
                                </Text>
                                <View style={s.imgBtnRow}>
                                    <Pressable
                                        onPress={() => pickProductImage('gallery')}
                                        style={s.imgActionBtn}
                                    >
                                        <Ionicons name="images-outline" size={14} color={colors.navy} />
                                        <Text style={s.imgActionText}>Gallery</Text>
                                    </Pressable>
                                    <Pressable
                                        onPress={() => pickProductImage('camera')}
                                        style={s.imgActionBtn}
                                    >
                                        <Ionicons name="camera-outline" size={14} color={colors.navy} />
                                        <Text style={s.imgActionText}>Camera</Text>
                                    </Pressable>
                                    {previewUri ? (
                                        <Pressable
                                            onPress={removeProductImage}
                                            style={s.imgRemoveBtn}
                                        >
                                            <Ionicons name="trash-outline" size={14} color={colors.danger} />
                                        </Pressable>
                                    ) : null}
                                </View>
                            </View>
                        </View>

                        <Field label="Name" value={form.name} onChangeText={(t) => set('name', t)} placeholder="e.g. Cotton Shirt" />

                        <View style={{ marginTop: 10 }}>
                            <Text style={s.fieldLabel}>Barcode / SKU</Text>
                            <View style={s.barcodeFieldRow}>
                                <TextInput
                                    value={form.barcode}
                                    onChangeText={(t) => set('barcode', t)}
                                    placeholder="Scan or enter barcode"
                                    placeholderTextColor={colors.muted}
                                    style={[s.fieldInput, { flex: 1 }]}
                                />
                                <Pressable onPress={generateCode} disabled={generatingBarcode} style={s.autoBtn}>
                                    {generatingBarcode ? (
                                        <ActivityIndicator color={colors.orangeDark} size="small" />
                                    ) : (
                                        <>
                                            <Ionicons name="sparkles-outline" size={14} color={colors.orangeDark} />
                                            <Text style={s.autoBtnText}>Auto</Text>
                                        </>
                                    )}
                                </Pressable>
                            </View>
                            {form.barcode.trim() ? (
                                <View style={s.editorBarcodePreview}>
                                    <BarcodeView
                                        value={form.barcode.trim()}
                                        height={36}
                                        barWidth={1.3}
                                        showText={false}
                                        barColor={colors.navy}
                                        backgroundColor="#FFFFFF"
                                    />
                                </View>
                            ) : null}
                        </View>

                        <View style={{ marginTop: 10 }}>
                            <Text style={s.fieldLabel}>Category</Text>
                            {categories.length > 0 ? (
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
                                    {categories.map((c) => {
                                        const active = String(form.categoryId) === String(c.id);
                                        const catInactive = String(c.status || '').toLowerCase() === 'inactive' || Number(c.isActive) === 0;
                                        return (
                                            <Pressable
                                                key={String(c.id)}
                                                onPress={() => setForm((f) => ({ ...f, categoryId: c.id, category: c.name }))}
                                                style={[s.catChip, active && s.catChipActive]}
                                            >
                                                <Text style={[s.catChipText, active && s.catChipTextActive]}>
                                                    {c.name}{catInactive ? ' (Inactive)' : ''}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            ) : (
                                <TextInput
                                    value={form.category}
                                    onChangeText={(t) => set('category', t)}
                                    placeholder="Apparel"
                                    placeholderTextColor={colors.muted}
                                    style={s.fieldInput}
                                />
                            )}
                        </View>

                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <View style={{ flex: 1 }}>
                                <Field label="Sale Price (Rs.)" value={form.price} onChangeText={(t) => set('price', t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Field label="Purchase Price (Rs.)" value={form.purchasePrice} onChangeText={(t) => set('purchasePrice', t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" />
                            </View>
                        </View>

                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <View style={{ flex: 1 }}>
                                <Field label="Stock" value={form.stock} onChangeText={(t) => set('stock', t.replace(/\D/g, ''))} keyboardType="number-pad" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Field label="Unit" value={form.unit} onChangeText={(t) => set('unit', t)} placeholder="pc / kg / job" />
                            </View>
                        </View>

                        <View style={{ marginTop: 10 }}>
                            <Text style={s.fieldLabel}>Status</Text>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                {['active', 'inactive'].map((st) => {
                                    const active = (form.status || 'active') === st;
                                    return (
                                        <Pressable
                                            key={st}
                                            onPress={() => set('status', st)}
                                            style={[s.chip, active && s.chipActive]}
                                        >
                                            <Text style={[s.chipText, active && s.chipTextActive]}>
                                                {st === 'active' ? 'Active' : 'Inactive'}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                            {(() => {
                                const selCat = categories.find((c) => String(c.id) === String(form.categoryId));
                                const selCatInactive = selCat
                                    ? (String(selCat.status || '').toLowerCase() === 'inactive' || Number(selCat.isActive) === 0)
                                    : draft.categoryIsActive === false;
                                return selCatInactive ? (
                                    <Text style={{ fontFamily: fonts.medium, fontSize: 11.5, color: colors.orangeDark, marginTop: 6 }}>
                                        Selected category is inactive — product shows as Inactive in the catalog.
                                    </Text>
                                ) : null;
                            })()}
                        </View>

                        <Field label="Description (optional)" value={form.description} onChangeText={(t) => set('description', t)} placeholder="Notes or specification" />
                    </ScrollView>

                    <Pressable onPress={commit} disabled={saving} style={{ marginTop: 14 }}>
                        {({ pressed }) => (
                            <LinearGradient
                                colors={colors.gradientOrange}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[s.primaryBtn, (pressed || saving) && { opacity: 0.9 }]}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#fff" size="small" />
                                ) : (
                                    <Text style={s.primaryText}>Save</Text>
                                )}
                            </LinearGradient>
                        )}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

function BarcodeSheetModal({ product, isGuest, onClose }) {
    const insets = useSafeAreaInsets();
    const [copies, setCopies] = useState(4);
    const [showName, setShowName] = useState(true);
    const [showPrice, setShowPrice] = useState(true);
    const [compact, setCompact] = useState(false);
    const [printing, setPrinting] = useState(false);

    const code = getEffectiveBarcode(product);
    const stickers = Array.from({ length: copies });

    const handleGenerateSheet = async () => {
        if (isGuest || !product?.id) {
            Alert.alert('Label Sheet Ready', `${copies} barcode labels for "${product.name}" are ready below.`);
            return;
        }
        setPrinting(true);
        try {
            const res = await productService.getBarcodeSheet(`${product.id}:${copies}`);
            const sheetUrl =
                res?.data?.url ||
                res?.data?.pdf_url ||
                res?.data?.print_url ||
                res?.url ||
                res?.print_url;
            if (sheetUrl && typeof sheetUrl === 'string') {
                await Linking.openURL(sheetUrl);
            } else {
                Alert.alert('Sheet Ready', `${copies} label${copies === 1 ? '' : 's'} prepared for ${product.name}. Use Share to print or export.`);
            }
        } catch {
            Alert.alert('Label Sheet Ready', `${copies} barcode labels for ${product.name} are rendered below.`);
        } finally {
            setPrinting(false);
        }
    };

    const handleShare = async () => {
        try {
            await Share.share({
                title: `${product.name} Barcode`,
                message: `Product: ${product.name}\nPrice: ${money(product.price)}\nBarcode: ${code}\nCopies: ${copies}`,
            });
        } catch {
            // cancelled
        }
    };

    return (
        <Modal visible animationType="slide" onRequestClose={onClose}>
            <View style={s.screen}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
                >
                    <Header
                        title="Print Barcode"
                        subtitle={product.name || 'Label Preview'}
                        bottomSpace={28}
                        onBack={onClose}
                        actions={[{ icon: 'share-social-outline', onPress: handleShare }]}
                    />

                    <View style={s.body}>
                        {/* Print Options Card */}
                        <View style={s.card}>
                            <Text style={s.modalCardTitle}>Label Print Options</Text>

                            <View style={s.stepperRow}>
                                <View>
                                    <Text style={s.optTitle}>Number of Copies</Text>
                                    <Text style={s.optSub}>Sticker labels in print sheet</Text>
                                </View>
                                <View style={s.stepper}>
                                    <Pressable style={s.stepBtn} onPress={() => setCopies((c) => Math.max(1, c - 1))}>
                                        <Ionicons name="remove" size={16} color={colors.navy} />
                                    </Pressable>
                                    <Text style={s.stepVal}>{copies}</Text>
                                    <Pressable style={s.stepBtn} onPress={() => setCopies((c) => Math.min(24, c + 1))}>
                                        <Ionicons name="add" size={16} color={colors.navy} />
                                    </Pressable>
                                </View>
                            </View>

                            <View style={s.presetCopiesRow}>
                                {[1, 2, 4, 6, 8, 12].map((qty) => {
                                    const active = copies === qty;
                                    return (
                                        <Pressable
                                            key={qty}
                                            onPress={() => setCopies(qty)}
                                            style={[s.presetChip, active && s.presetChipActive]}
                                        >
                                            <Text style={[s.presetChipText, active && { color: '#fff' }]}>{qty}x</Text>
                                        </Pressable>
                                    );
                                })}
                            </View>

                            <View style={s.optionDivider} />

                            <View style={s.toggleRow}>
                                <Text style={s.optTitle}>Show Product Name</Text>
                                <Switch
                                    value={showName}
                                    onValueChange={setShowName}
                                    trackColor={{ false: '#D5DBE5', true: '#FBD2A5' }}
                                    thumbColor={showName ? colors.orange : '#fff'}
                                />
                            </View>

                            <View style={s.toggleRow}>
                                <Text style={s.optTitle}>Show Selling Price</Text>
                                <Switch
                                    value={showPrice}
                                    onValueChange={setShowPrice}
                                    trackColor={{ false: '#D5DBE5', true: '#FBD2A5' }}
                                    thumbColor={showPrice ? colors.orange : '#fff'}
                                />
                            </View>

                            <View style={s.toggleRow}>
                                <Text style={s.optTitle}>Compact Thermal Label</Text>
                                <Switch
                                    value={compact}
                                    onValueChange={setCompact}
                                    trackColor={{ false: '#D5DBE5', true: '#FBD2A5' }}
                                    thumbColor={compact ? colors.orange : '#fff'}
                                />
                            </View>
                        </View>

                        {/* Printable Sheet Preview Card */}
                        <View style={s.card}>
                            <View style={s.sheetPreviewHead}>
                                <Text style={[s.modalCardTitle, { marginBottom: 0 }]}>
                                    Printable Sheet ({copies} {copies === 1 ? 'Label' : 'Labels'})
                                </Text>
                                <View style={s.readyPill}>
                                    <Text style={s.readyPillText}>Code 128</Text>
                                </View>
                            </View>

                            <View style={s.paperSheet}>
                                <View style={s.stickerGrid}>
                                    {stickers.map((_, idx) => (
                                        <View
                                            key={idx}
                                            style={[s.stickerCard, compact && s.stickerCardCompact]}
                                        >
                                            {showName ? (
                                                <Text style={s.stickerName} numberOfLines={1}>
                                                    {product.name}
                                                </Text>
                                            ) : null}

                                            <BarcodeView
                                                value={code}
                                                height={compact ? 32 : 44}
                                                barWidth={compact ? 1.15 : 1.35}
                                                showText={false}
                                                barColor="#0F172A"
                                                backgroundColor="#FFFFFF"
                                                style={{ paddingVertical: 4, paddingHorizontal: 4 }}
                                            />

                                            {showPrice ? (
                                                <View style={s.stickerFooterRow}>
                                                    <Text style={s.stickerPriceLabel}>PRICE</Text>
                                                    <Text style={s.stickerPriceVal}>{money(product.price)}</Text>
                                                </View>
                                            ) : null}
                                        </View>
                                    ))}
                                </View>
                            </View>
                        </View>
                    </View>
                </ScrollView>

                <View style={[s.modalBottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                    <Pressable style={s.shareSheetBtn} onPress={handleShare}>
                        <Ionicons name="share-social-outline" size={18} color={colors.navy} />
                        <Text style={s.shareSheetText}>Share</Text>
                    </Pressable>
                    <Pressable style={{ flex: 1 }} onPress={handleGenerateSheet} disabled={printing}>
                        {({ pressed }) => (
                            <LinearGradient
                                colors={colors.gradientOrange}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[s.primaryBtn, (pressed || printing) && { opacity: 0.9 }]}
                            >
                                {printing ? (
                                    <ActivityIndicator color="#fff" size="small" />
                                ) : (
                                    <Text style={s.primaryText}>Print Barcode Sheet</Text>
                                )}
                            </LinearGradient>
                        )}
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

function Field({ label, ...props }) {
    return (
        <View style={{ marginTop: 10 }}>
            <Text style={s.fieldLabel}>{label}</Text>
            <TextInput {...props} placeholderTextColor={colors.muted} style={s.fieldInput} />
        </View>
    );
}

const shadow = { shadowColor: colors.navy, shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 };

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -28 },
    card: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: 12, ...shadow },

    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3F5F9', borderRadius: 14, paddingHorizontal: 12, height: 44 },
    searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text, paddingVertical: 0 },

    chips: { flexDirection: 'row', gap: 8, marginTop: 10 },
    chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
    chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    chipText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.navy },
    chipTextActive: { color: '#fff' },

    catFilterRow: { gap: 8, marginTop: 10 },
    catChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F8FAFC' },
    catChipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
    catChipText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.navy },
    catChipTextActive: { color: '#fff' },

    row: { padding: 14 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    thumb: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#EEF3FA' },
    thumbPlaceholder: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    pName: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.navy },
    pSku: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeText: { fontFamily: fonts.bold, fontSize: 11 },

    barcodeStrip: {
        marginTop: 10,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E5EAF2',
        paddingVertical: 6,
        paddingHorizontal: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    barcodeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFF3E4',
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 999,
    },
    barcodeBadgeText: { fontFamily: fonts.bold, fontSize: 11, color: colors.orangeDark },

    rowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    metaLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted },
    price: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.navy, marginTop: 2 },
    stock: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy, marginTop: 2 },
    actBtn: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center' },

    empty: { alignItems: 'center', paddingVertical: 32 },
    emptyTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginTop: 10 },
    resetFilterBtn: { marginTop: 12, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
    resetFilterText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.navy },

    backdrop: { flex: 1, backgroundColor: 'rgba(11,46,89,0.42)', justifyContent: 'flex-end' },
    backdropDismiss: { flex: 1 },
    sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: '88%' },
    sheetScroll: { flexShrink: 1 },
    sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    sheetTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy },
    fieldLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.slate, marginBottom: 6 },
    fieldInput: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', paddingHorizontal: 12, fontFamily: fonts.semibold, fontSize: 14, color: colors.navy },

    imgEditorCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, marginBottom: 4, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F8FAFC' },
    imgPreviewWrap: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    imgPreview: { width: '100%', height: '100%', resizeMode: 'cover' },
    imgPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 2 },
    imgPlaceholderText: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.blue },
    imgControlsCol: { flex: 1 },
    imgEditorTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.navy },
    imgEditorSub: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 2 },
    imgBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
    imgActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
    imgActionText: { fontFamily: fonts.bold, fontSize: 12, color: colors.navy },
    imgRemoveBtn: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#FDECEC', alignItems: 'center', justifyContent: 'center' },

    barcodeFieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    autoBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#FFF3E4', borderWidth: 1, borderColor: '#FBD2A5' },
    autoBtnText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.orangeDark },
    editorBarcodePreview: { marginTop: 8, padding: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center' },

    modalCardTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginBottom: 8 },
    optTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.navy },
    optSub: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 1 },
    stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F3F5F9', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 },
    stepBtn: { width: 30, height: 30, borderRadius: 9, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    stepVal: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, minWidth: 24, textAlign: 'center' },
    presetCopiesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    presetChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F8FAFC' },
    presetChipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
    presetChipText: { fontFamily: fonts.bold, fontSize: 12, color: colors.navy },
    optionDivider: { height: 1, backgroundColor: '#EEF1F6', marginVertical: 12 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },

    sheetPreviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
    readyPill: { backgroundColor: '#ECFDF5', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    readyPillText: { fontFamily: fonts.bold, fontSize: 11, color: '#059669' },
    paperSheet: { backgroundColor: '#F8FAFC', borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CBD5E1', padding: 12 },
    stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
    stickerCard: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: '#94A3B8', paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', minWidth: 148, width: '100%' },
    stickerCardCompact: { width: '47%', minWidth: 126, paddingVertical: 8, paddingHorizontal: 8 },
    stickerName: { fontFamily: fonts.bold, fontSize: 12, color: colors.navy, marginBottom: 4, textAlign: 'center' },
    stickerFooterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E2E8F0', width: '100%' },
    stickerPriceLabel: { fontFamily: fonts.bold, fontSize: 9.5, color: colors.muted, letterSpacing: 0.4 },
    stickerPriceVal: { fontFamily: fonts.extrabold, fontSize: 12.5, color: colors.navy },

    modalBottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: 'rgba(255,255,255,0.98)', borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    shareSheetBtn: { height: 50, paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#EEF3FA', flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
    shareSheetText: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    primaryBtn: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },
});
