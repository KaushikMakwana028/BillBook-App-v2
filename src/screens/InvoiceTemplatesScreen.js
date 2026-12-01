import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { Header } from '../components/Header';
import { InvoiceTemplateThumbnail } from '../components/InvoiceTemplateRenderer';
import { InvoicePreviewModal } from '../components/InvoicePreviewModal';
import { useAuth } from '../context/AuthContext';
import { invoiceService } from '../services/invoiceService';
import { resolveSignatureUrl } from '../utils/imageUrl';
import {
    COLOR_PAIR_THEMES,
    DEFAULT_INVOICE_PREFS,
    INVOICE_TEMPLATES,
    SAMPLE_PREVIEW_SALE,
    getLocalInvoicePrefs,
    loadMergedInvoicePrefs,
    normalizeHex,
    saveLocalInvoicePrefs,
} from '../utils/invoicePreferences';
import { colors, fonts } from '../theme';

export default function InvoiceTemplatesScreen({ navigation }) {
    const { user } = useAuth();
    const isGuest = Boolean(user?.isGuest);

    const [prefs, setPrefs] = useState(DEFAULT_INVOICE_PREFS);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [previewVisible, setPreviewVisible] = useState(false);
    const [previewDraftPrefs, setPreviewDraftPrefs] = useState(DEFAULT_INVOICE_PREFS);

    const [sigModalVisible, setSigModalVisible] = useState(false);
    const [sigInput, setSigInput] = useState('');
    const [savingSig, setSavingSig] = useState(false);

    useEffect(() => {
        let mounted = true;
        const loader = isGuest ? getLocalInvoicePrefs() : loadMergedInvoicePrefs({ bypassCache: true });
        loader
            .then((loaded) => {
                if (!mounted) return;
                setPrefs(loaded);
                setSigInput(loaded.signatureUrl || '');
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });
        return () => {
            mounted = false;
        };
    }, [isGuest]);

    const openPreview = (templateId = prefs.templateId) => {
        setPreviewDraftPrefs({ ...prefs, templateId });
        setPreviewVisible(true);
    };

    const saveActive = async () => {
        setSaving(true);
        const toSave = {
            ...prefs,
            primaryColor: normalizeHex(prefs.primaryColor, DEFAULT_INVOICE_PREFS.primaryColor),
            accentColor: normalizeHex(prefs.accentColor, DEFAULT_INVOICE_PREFS.accentColor),
        };
        try {
            await saveLocalInvoicePrefs(toSave);
            if (!isGuest) {
                const res = await invoiceService.saveInvoiceSettings({
                    template_id: toSave.templateId,
                    primary_color: toSave.primaryColor,
                    accent_color: toSave.accentColor,
                    signature_url: toSave.signatureUrl,
                });
                if (!res?.status) {
                    Alert.alert('Saved locally', res?.message || 'Could not sync settings to server.');
                    return;
                }
            }
            const activeName =
                INVOICE_TEMPLATES.find((t) => t.id === toSave.templateId)?.name ||
                `Template #${toSave.templateId}`;
            Alert.alert('Template saved', `"${activeName}" is now active across all invoices.`);
        } catch (err) {
            Alert.alert('Error', err?.message || 'Could not update invoice template settings.');
        } finally {
            setSaving(false);
        }
    };

    const saveSignature = async () => {
        const trimmed = sigInput.trim();
        if (!trimmed) {
            Alert.alert('Empty Signature', 'Please enter a valid signature image URL or path.');
            return;
        }
        setSavingSig(true);
        try {
            let finalUrl = trimmed;
            if (!isGuest) {
                try {
                    const formData = new FormData();
                    formData.append('signature_image', trimmed);
                    formData.append('signature_url', trimmed);
                    const upRes = await invoiceService.uploadSignature(formData);
                    if (upRes?.data?.signature_url) finalUrl = upRes.data.signature_url;
                } catch {
                    // fallback to saveInvoiceSettings
                }
                await invoiceService
                    .saveInvoiceSettings({
                        template_id: prefs.templateId,
                        primary_color: prefs.primaryColor,
                        accent_color: prefs.accentColor,
                        signature_url: finalUrl,
                    })
                    .catch(() => {});
            }
            const nextPrefs = await saveLocalInvoicePrefs({ ...prefs, signatureUrl: finalUrl });
            setPrefs(nextPrefs);
            setSigModalVisible(false);
            Alert.alert('Signature saved', 'Digital signature will appear on your invoices.');
        } catch (err) {
            Alert.alert('Error', err?.message || 'Could not save signature.');
        } finally {
            setSavingSig(false);
        }
    };

    const removeSignature = async () => {
        try {
            if (!isGuest) {
                await invoiceService.removeSignature().catch(() => {});
            }
            const nextPrefs = await saveLocalInvoicePrefs({ ...prefs, signatureUrl: '' });
            setPrefs(nextPrefs);
            setSigInput('');
            Alert.alert('Removed', 'Digital signature cleared from invoices.');
        } catch (err) {
            Alert.alert('Error', err?.message || 'Could not remove signature.');
        }
    };

    const activeSig = resolveSignatureUrl(prefs.signatureUrl);

    return (
        <View style={s.screen}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
                <Header
                    title="Invoice Templates"
                    subtitle="Tap any design to preview & customize"
                    bottomSpace={28}
                    onBack={() => navigation.goBack()}
                    actions={[{ icon: 'eye-outline', onPress: () => openPreview(prefs.templateId) }]}
                />

                <View style={s.body}>
                    {/* Quick Theme Color Pairs */}
                    <View style={s.paletteCard}>
                        <View style={s.paletteHead}>
                            <Text style={s.sectionTitle}>Brand Colors</Text>
                            <Pressable style={s.previewPill} onPress={() => openPreview(prefs.templateId)}>
                                <Ionicons name="color-palette-outline" size={14} color={colors.orangeDark} />
                                <Text style={s.previewPillText}>Customize Live</Text>
                            </Pressable>
                        </View>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pairList}>
                            {COLOR_PAIR_THEMES.map((pair) => {
                                const selected =
                                    normalizeHex(prefs.primaryColor) === pair.primary &&
                                    normalizeHex(prefs.accentColor) === pair.accent;
                                return (
                                    <Pressable
                                        key={pair.name}
                                        onPress={() =>
                                            setPrefs((p) => ({
                                                ...p,
                                                primaryColor: pair.primary,
                                                accentColor: pair.accent,
                                            }))
                                        }
                                        style={[s.pairChip, selected && { borderColor: pair.primary, borderWidth: 1.8 }]}
                                    >
                                        <View style={s.pairDots}>
                                            <View style={[s.dot, { backgroundColor: pair.primary }]} />
                                            <View style={[s.dot, { backgroundColor: pair.accent, marginLeft: -5 }]} />
                                        </View>
                                        <Text style={s.pairName}>{pair.name}</Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                    </View>

                    {/* Templates Grid/List with Live Mini Thumbnails */}
                    {loading ? (
                        <View style={[s.paletteCard, { alignItems: 'center', paddingVertical: 28 }]}>
                            <ActivityIndicator color={colors.orange} size="small" />
                            <Text style={s.desc}>Loading templates...</Text>
                        </View>
                    ) : (
                        INVOICE_TEMPLATES.map((t) => {
                            const active = Number(prefs.templateId) === t.id;
                            return (
                                <Pressable
                                    key={t.id}
                                    onPress={() => {
                                        setPrefs((p) => ({ ...p, templateId: t.id }));
                                        openPreview(t.id);
                                    }}
                                    style={({ pressed }) => [
                                        s.card,
                                        active && { borderColor: prefs.primaryColor, borderWidth: 2 },
                                        pressed && { opacity: 0.94 },
                                    ]}
                                >
                                    <InvoiceTemplateThumbnail
                                        templateId={t.id}
                                        primaryColor={prefs.primaryColor}
                                        accentColor={prefs.accentColor}
                                    />

                                    <View style={s.cardFooter}>
                                        <View style={{ flex: 1 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Text style={s.name}>{t.name}</Text>
                                                <View style={s.tagBadge}>
                                                    <Text style={s.tagText}>{t.badge}</Text>
                                                </View>
                                            </View>
                                            <Text style={s.desc}>{t.tagline}</Text>
                                        </View>

                                        <Pressable
                                            onPress={() => openPreview(t.id)}
                                            style={s.previewBtn}
                                            hitSlop={6}
                                        >
                                            <Ionicons name="eye-outline" size={16} color={colors.navy} />
                                            <Text style={s.previewBtnText}>Preview</Text>
                                        </Pressable>

                                        <View
                                            style={[
                                                s.radio,
                                                active && { backgroundColor: prefs.accentColor, borderColor: prefs.accentColor },
                                            ]}
                                        >
                                            {active ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
                                        </View>
                                    </View>
                                </Pressable>
                            );
                        })
                    )}

                    {/* Digital Signature Card */}
                    <View style={s.paletteCard}>
                        <View style={s.paletteHead}>
                            <Text style={s.sectionTitle}>Digital Signature</Text>
                            {activeSig ? (
                                <Pressable onPress={removeSignature}>
                                    <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.danger }}>
                                        Remove
                                    </Text>
                                </Pressable>
                            ) : null}
                        </View>
                        {activeSig ? (
                            <View style={s.sigPreviewBox}>
                                <Image source={{ uri: activeSig }} style={s.sigImg} resizeMode="contain" />
                            </View>
                        ) : (
                            <Text style={s.desc}>Add an authorized signature URL/path to print on invoices.</Text>
                        )}
                        <Pressable style={s.sigBtn} onPress={() => setSigModalVisible(true)}>
                            <Ionicons name="create-outline" size={16} color={colors.navy} />
                            <Text style={s.sigBtnText}>{activeSig ? 'Update Signature' : 'Add Signature'}</Text>
                        </Pressable>
                    </View>
                </View>
            </ScrollView>

            <View style={s.bar}>
                <Pressable style={{ flex: 1 }} onPress={saveActive} disabled={saving}>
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
                                <Text style={s.primaryText}>Save template</Text>
                            )}
                        </LinearGradient>
                    )}
                </Pressable>
            </View>

            {/* Full Interactive Preview + In-Preview Customizer */}
            <InvoicePreviewModal
                visible={previewVisible}
                onClose={() => setPreviewVisible(false)}
                sale={SAMPLE_PREVIEW_SALE}
                initialPrefs={previewDraftPrefs}
                businessInfo={user}
                isGuest={isGuest}
                startCustomizing={true}
                onSaved={(updated) => setPrefs(updated)}
            />

            {/* Signature Modal */}
            <Modal visible={sigModalVisible} transparent animationType="slide" onRequestClose={() => setSigModalVisible(false)}>
                <Pressable style={s.backdrop} onPress={() => setSigModalVisible(false)}>
                    <Pressable style={s.sheet} onPress={() => {}}>
                        <View style={s.sheetHead}>
                            <Text style={s.sectionTitle}>Digital Signature URL</Text>
                            <Pressable hitSlop={10} onPress={() => setSigModalVisible(false)}>
                                <Ionicons name="close" size={22} color={colors.navy} />
                            </Pressable>
                        </View>
                        <TextInput
                            value={sigInput}
                            onChangeText={setSigInput}
                            placeholder="https://... or upload path"
                            placeholderTextColor={colors.muted}
                            style={s.input}
                            autoCapitalize="none"
                        />
                        <Pressable onPress={saveSignature} disabled={savingSig} style={{ marginTop: 14 }}>
                            {({ pressed }) => (
                                <LinearGradient
                                    colors={colors.gradientOrange}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={[s.primaryBtn, (pressed || savingSig) && { opacity: 0.9 }]}
                                >
                                    {savingSig ? (
                                        <ActivityIndicator color="#fff" size="small" />
                                    ) : (
                                        <Text style={s.primaryText}>Save Signature</Text>
                                    )}
                                </LinearGradient>
                            )}
                        </Pressable>
                    </Pressable>
                </Pressable>
            </Modal>
        </View>
    );
}

const shadow = { shadowColor: colors.navy, shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 };

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -28 },

    paletteCard: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: 12, ...shadow },
    paletteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    previewPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF3E4', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    previewPillText: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.orangeDark },

    pairList: { gap: 8 },
    pairChip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC' },
    pairDots: { flexDirection: 'row', alignItems: 'center' },
    dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: '#fff' },
    pairName: { fontFamily: fonts.semibold, fontSize: 12, color: colors.navy },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 12, marginBottom: 12, borderWidth: 2, borderColor: 'transparent', ...shadow },
    cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
    name: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy },
    tagBadge: { backgroundColor: '#EEF3FA', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    tagText: { fontFamily: fonts.bold, fontSize: 10, color: colors.blue },
    desc: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 3 },
    previewBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#EEF3FA' },
    previewBtnText: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.navy },
    radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },

    sigPreviewBox: { height: 70, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
    sigImg: { width: 160, height: 54 },
    sigBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10, height: 42, borderRadius: 12, backgroundColor: '#EEF3FA' },
    sigBtnText: { fontFamily: fonts.bold, fontSize: 13, color: colors.navy },

    bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'rgba(255,255,255,0.98)', borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    primaryBtn: { height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },

    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,46,89,0.35)', justifyContent: 'flex-end' },
    sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 30 },
    sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    input: { height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', paddingHorizontal: 12, fontFamily: fonts.semibold, fontSize: 13.5, color: colors.navy },
});
