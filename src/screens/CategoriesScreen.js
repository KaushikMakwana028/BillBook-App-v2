import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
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
import { useAuth } from '../context/AuthContext';
import { categoryService } from '../services/categoryService';
import { colors, fonts } from '../theme';

const SEED = [
    { id: 'cat1', name: 'Apparel', status: 'active', productCount: 12 },
    { id: 'cat2', name: 'Packaging', status: 'active', productCount: 3 },
    { id: 'cat3', name: 'Services', status: 'active', productCount: 1 },
];

const normalizeCategory = (c) => ({
    id: c.id,
    name: c.name || '',
    status: c.status === 'inactive' ? 'inactive' : 'active',
    productCount: Number(c.product_count ?? c.productCount ?? c.products_count ?? 0) || 0,
});

export default function CategoriesScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [items, setItems] = useState(isGuest ? SEED : []);
    const [loading, setLoading] = useState(!isGuest);
    const [refreshing, setRefreshing] = useState(false);
    const [search, setSearch] = useState('');
    const [name, setName] = useState('');
    const [adding, setAdding] = useState(false);

    const [editing, setEditing] = useState(null);
    const [editName, setEditName] = useState('');
    const [editStatus, setEditStatus] = useState('active');
    const [savingEdit, setSavingEdit] = useState(false);

    const loadCategories = useCallback(
        async (isRefresh = false) => {
            if (isGuest) {
                setLoading(false);
                setRefreshing(false);
                return;
            }
            if (isRefresh) setRefreshing(true);
            else setLoading(true);

            try {
                const res = await categoryService.getCategories(
                    search.trim() ? { search: search.trim() } : {}
                );
                if (res?.status && res?.data) {
                    const list = Array.isArray(res.data) ? res.data : res.data.categories || [];
                    setItems(list.map(normalizeCategory));
                } else {
                    setItems([]);
                }
            } catch (err) {
                Alert.alert('Categories', err?.message || 'Failed to load categories.');
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [isGuest, search]
    );

    useEffect(() => {
        if (isGuest) return;
        let cancelled = false;
        categoryService
            .getCategories(search.trim() ? { search: search.trim() } : {})
            .then((res) => {
                if (cancelled) return;
                if (res?.status && res?.data) {
                    const list = Array.isArray(res.data) ? res.data : res.data.categories || [];
                    setItems(list.map(normalizeCategory));
                } else {
                    setItems([]);
                }
            })
            .catch((err) => {
                if (!cancelled) Alert.alert('Categories', err?.message || 'Failed to load categories.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isGuest, search]);

    const add = async () => {
        const trimmed = name.trim();
        if (!trimmed) return Alert.alert('Name required', 'Please enter a category name.');
        if (items.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
            return Alert.alert('Duplicate', 'That category already exists.');
        }

        if (isGuest) {
            setItems((prev) => [{ id: `cat${Date.now()}`, name: trimmed, status: 'active', productCount: 0 }, ...prev]);
            setName('');
            return;
        }

        setAdding(true);
        try {
            const res = await categoryService.addCategory({ name: trimmed, status: 'active' });
            if (res?.status) {
                setName('');
                await loadCategories(true);
            } else {
                Alert.alert('Failed', res?.message || 'Could not add category.');
            }
        } catch (err) {
            Alert.alert('Error', err?.message || 'Network error adding category.');
        } finally {
            setAdding(false);
        }
    };

    const openEdit = (cat) => {
        setEditing(cat);
        setEditName(cat.name);
        setEditStatus(cat.status === 'inactive' ? 'inactive' : 'active');
    };

    const saveEdit = async () => {
        const trimmed = editName.trim();
        if (!trimmed) return Alert.alert('Name required', 'Please enter a category name.');

        if (isGuest) {
            setItems((prev) =>
                prev.map((c) => (c.id === editing.id ? { ...c, name: trimmed, status: editStatus } : c))
            );
            setEditing(null);
            return;
        }

        setSavingEdit(true);
        try {
            const res = await categoryService.updateCategory({
                id: editing.id,
                name: trimmed,
                status: editStatus,
            });
            if (res?.status) {
                setEditing(null);
                await loadCategories(true);
            } else {
                Alert.alert('Update failed', res?.message || 'Could not update category.');
            }
        } catch (err) {
            Alert.alert('Error', err?.message || 'Network error updating category.');
        } finally {
            setSavingEdit(false);
        }
    };

    const remove = (c) =>
        Alert.alert('Delete category?', `${c.name} will be removed.`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    if (isGuest) {
                        setItems((prev) => prev.filter((x) => x.id !== c.id));
                        return;
                    }
                    try {
                        const res = await categoryService.deleteCategory(c.id);
                        if (res?.status) {
                            setItems((prev) => prev.filter((x) => x.id !== c.id));
                        } else {
                            Alert.alert('Delete failed', res?.message || 'Could not delete category.');
                        }
                    } catch (err) {
                        Alert.alert('Error', err?.message || 'Network error deleting category.');
                    }
                },
            },
        ]);

    const visibleItems = isGuest && search.trim()
        ? items.filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()))
        : items;

    return (
        <View style={s.screen}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 140 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadCategories(true)}
                        tintColor={colors.orange}
                    />
                }
            >
                <Header title="Categories" subtitle={`${visibleItems.length} groups`} bottomSpace={28} onBack={() => navigation.goBack()} />

                <View style={s.body}>
                    <View style={s.card}>
                        <Text style={s.sectionTitle}>Add category</Text>
                        <View style={s.addRow}>
                            <TextInput
                                value={name}
                                onChangeText={setName}
                                placeholder="e.g. Footwear"
                                placeholderTextColor={colors.muted}
                                style={s.input}
                                onSubmitEditing={add}
                                returnKeyType="done"
                            />
                            <Pressable onPress={add} disabled={adding}>
                                {({ pressed }) => (
                                    <LinearGradient
                                        colors={colors.gradientOrange}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={[s.addBtn, (pressed || adding) && { opacity: 0.9 }]}
                                    >
                                        {adding ? (
                                            <ActivityIndicator color="#fff" size="small" />
                                        ) : (
                                            <Ionicons name="add" size={20} color="#fff" />
                                        )}
                                    </LinearGradient>
                                )}
                            </Pressable>
                        </View>

                        <View style={s.searchBox}>
                            <Ionicons name="search-outline" size={16} color={colors.muted} />
                            <TextInput
                                value={search}
                                onChangeText={setSearch}
                                placeholder="Search categories..."
                                placeholderTextColor={colors.muted}
                                style={s.searchInput}
                            />
                            {search ? (
                                <Pressable hitSlop={8} onPress={() => setSearch('')}>
                                    <Ionicons name="close-circle" size={16} color={colors.muted} />
                                </Pressable>
                            ) : null}
                        </View>
                    </View>

                    <View style={s.card}>
                        {loading ? (
                            <View style={s.empty}>
                                <ActivityIndicator color={colors.orange} size="small" />
                                <Text style={s.sub}>Loading categories...</Text>
                            </View>
                        ) : visibleItems.length === 0 ? (
                            <View style={s.empty}>
                                <Ionicons name="pricetags-outline" size={30} color={colors.slate} />
                                <Text style={s.emptyTitle}>No categories yet</Text>
                            </View>
                        ) : (
                            visibleItems.map((c, idx) => (
                                <View key={String(c.id)} style={[s.row, idx > 0 && s.rowBorder]}>
                                    <View style={s.iconBox}>
                                        <Ionicons name="pricetag-outline" size={18} color={colors.blue} />
                                    </View>
                                    <Pressable style={{ flex: 1 }} onPress={() => openEdit(c)}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                            <Text style={s.name}>{c.name}</Text>
                                            {c.status === 'inactive' ? (
                                                <View style={s.inactivePill}>
                                                    <Text style={s.inactivePillText}>Inactive</Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <Text style={s.sub}>
                                            {c.productCount} product{c.productCount === 1 ? '' : 's'}
                                        </Text>
                                    </Pressable>
                                    <Pressable hitSlop={8} onPress={() => openEdit(c)} style={{ marginRight: 10 }}>
                                        <Ionicons name="create-outline" size={18} color={colors.blue} />
                                    </Pressable>
                                    <Pressable hitSlop={8} onPress={() => remove(c)}>
                                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                                    </Pressable>
                                </View>
                            ))
                        )}
                    </View>
                </View>
            </ScrollView>

            <Modal visible={Boolean(editing)} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={s.backdrop}
                >
                    <Pressable style={s.backdropDismiss} onPress={() => setEditing(null)} />
                    <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 22) }]}>
                        <View style={s.sheetHead}>
                            <Text style={s.sheetTitle}>Edit Category</Text>
                            <Pressable hitSlop={10} onPress={() => setEditing(null)}>
                                <Ionicons name="close" size={22} color={colors.navy} />
                            </Pressable>
                        </View>

                        <Text style={s.fieldLabel}>Category Name</Text>
                        <TextInput
                            value={editName}
                            onChangeText={setEditName}
                            placeholder="Category name"
                            placeholderTextColor={colors.muted}
                            style={s.modalInput}
                        />

                        <Text style={[s.fieldLabel, { marginTop: 14 }]}>Status</Text>
                        <View style={s.statusRow}>
                            {['active', 'inactive'].map((st) => {
                                const selected = editStatus === st;
                                return (
                                    <Pressable
                                        key={st}
                                        onPress={() => setEditStatus(st)}
                                        style={[s.statusChip, selected && s.statusChipActive]}
                                    >
                                        <Text style={[s.statusText, selected && { color: '#fff' }]}>
                                            {st === 'active' ? 'Active' : 'Inactive'}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Pressable onPress={saveEdit} disabled={savingEdit} style={{ marginTop: 18 }}>
                            {({ pressed }) => (
                                <LinearGradient
                                    colors={colors.gradientOrange}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={[s.saveBtn, (pressed || savingEdit) && { opacity: 0.9 }]}
                                >
                                    {savingEdit ? (
                                        <ActivityIndicator color="#fff" size="small" />
                                    ) : (
                                        <Text style={s.saveText}>Update Category</Text>
                                    )}
                                </LinearGradient>
                            )}
                        </Pressable>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const shadow = { shadowColor: colors.navy, shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 };

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -28 },
    card: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: 12, ...shadow },
    sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginBottom: 8 },

    addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    input: { flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', paddingHorizontal: 12, fontFamily: fonts.semibold, fontSize: 14, color: colors.navy },
    addBtn: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3F5F9', borderRadius: 12, paddingHorizontal: 12, height: 40, marginTop: 10 },
    searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, color: colors.text, paddingVertical: 0 },

    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    rowBorder: { borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    iconBox: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEF3FA', alignItems: 'center', justifyContent: 'center' },
    name: { fontFamily: fonts.bold, fontSize: 14, color: colors.navy },
    sub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 2 },
    inactivePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: '#FDECEC' },
    inactivePillText: { fontFamily: fonts.bold, fontSize: 10, color: colors.danger },

    empty: { alignItems: 'center', paddingVertical: 24 },
    emptyTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginTop: 10 },

    backdrop: { flex: 1, backgroundColor: 'rgba(11,46,89,0.42)', justifyContent: 'flex-end' },
    backdropDismiss: { flex: 1 },
    sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18 },
    modalInput: { height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', paddingHorizontal: 12, fontFamily: fonts.semibold, fontSize: 14, color: colors.navy },
    sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    sheetTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.navy },
    fieldLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.slate, marginBottom: 6 },
    statusRow: { flexDirection: 'row', gap: 8 },
    statusChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
    statusChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
    statusText: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.navy },
    saveBtn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    saveText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },
});
