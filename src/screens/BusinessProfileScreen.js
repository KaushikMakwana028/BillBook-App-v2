import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    KeyboardAvoidingView,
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

import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { profileService } from '../services/profileService';
import { resolveProfileImageUrl } from '../utils/imageUrl';
import { storage } from '../utils/storage';
import { colors, fonts } from '../theme';

const EXTRAS_KEY = 'billbook_business_extras';

const FIELDS = [
    { key: 'firm', label: 'Business / Firm name', placeholder: 'e.g. Vision Technolabs', icon: 'business-outline' },
    { key: 'owner', label: 'Owner name', placeholder: 'e.g. Ravi', icon: 'person-outline' },
    { key: 'phone', label: 'Mobile number', placeholder: '98765 43210', icon: 'call-outline', keyboard: 'phone-pad', maxLength: 10, digits: true },
    { key: 'email', label: 'Email address', placeholder: 'you@business.com', icon: 'mail-outline', keyboard: 'email-address', autoCapitalize: 'none' },
    { key: 'address', label: 'Address', placeholder: 'Street, area, city, PIN', icon: 'location-outline', multiline: true },
    { key: 'gstin', label: 'GSTIN', placeholder: '24ABCDE1234F1Z5', icon: 'shield-checkmark-outline', autoCapitalize: 'characters' },
    { key: 'pan', label: 'PAN', placeholder: 'ABCDE1234F', icon: 'card-outline', autoCapitalize: 'characters' },
    { key: 'website', label: 'Website', placeholder: 'www.example.in', icon: 'globe-outline', autoCapitalize: 'none' },
];

const BANK_FIELDS = [
    { key: 'bankName', label: 'Bank name', placeholder: 'HDFC Bank', icon: 'cash-outline' },
    { key: 'accountNo', label: 'Account number', placeholder: '50100123456789', icon: 'keypad-outline', keyboard: 'number-pad', digits: true },
    { key: 'ifsc', label: 'IFSC code', placeholder: 'HDFC0000123', icon: 'code-outline', autoCapitalize: 'characters' },
    { key: 'upi', label: 'UPI ID', placeholder: 'name@bank', icon: 'qr-code-outline', autoCapitalize: 'none' },
];

const mapProfileToForm = (u = {}, extras = {}) => ({
    firm: u.business_name || u.firm || extras.firm || '',
    owner: u.name || u.full_name || extras.owner || '',
    phone: String(u.mobile || u.phone || extras.phone || '').replace(/\D/g, '').slice(-10),
    email: u.email || extras.email || '',
    address: u.address || extras.address || '',
    gstin: u.gstin || u.gst_number || extras.gstin || '',
    pan: u.pan || extras.pan || '',
    website: u.website || extras.website || '',
    bankName: u.bank_name || u.bankName || extras.bankName || '',
    accountNo: String(u.account_no || u.account_number || u.accountNo || extras.accountNo || ''),
    ifsc: u.ifsc || u.ifsc_code || extras.ifsc || '',
    upi: u.upi || u.upi_id || extras.upi || '',
    terms: u.terms || u.terms_conditions || extras.terms || '',
});

export default function BusinessProfileScreen({ navigation }) {
    const { user, updateUser } = useAuth();
    const [form, setForm] = useState(() => mapProfileToForm(user || {}));
    const [profileImage, setProfileImage] = useState(user?.profile_image || user?.image || '');
    const [hasLogo, setHasLogo] = useState(Boolean(user?.profile_image || user?.image));
    const [imgError, setImgError] = useState(false);
    const [loading, setLoading] = useState(!user?.isGuest);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let mounted = true;

        (async () => {
            let extras = {};
            try {
                const rawExtras = await storage.getItem(EXTRAS_KEY);
                if (rawExtras) extras = JSON.parse(rawExtras);
            } catch {
                // ignore
            }

            if (user?.isGuest) {
                if (mounted) {
                    setForm(mapProfileToForm(user, extras));
                    setLoading(false);
                }
                return;
            }

            try {
                const res = await profileService.getMyProfile({ useCache: false });
                if (res?.status && res?.data && mounted) {
                    const u = res.data;
                    setForm(mapProfileToForm(u, extras));
                    const img = u.profile_image || u.image || '';
                    setProfileImage(img);
                    setHasLogo(Boolean(img));
                    setImgError(false);
                    updateUser(u);
                } else if (mounted) {
                    setForm(mapProfileToForm(user || {}, extras));
                }
            } catch {
                if (mounted) {
                    setForm(mapProfileToForm(user || {}, extras));
                }
            } finally {
                if (mounted) setLoading(false);
            }
        })();

        return () => {
            mounted = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

    const save = async () => {
        if (!form.firm.trim()) return Alert.alert('Firm name required', 'Please enter your business name.');
        if (!form.owner.trim()) return Alert.alert('Owner name required', 'Please enter the owner name.');
        if (!/^\d{10}$/.test(form.phone)) {
            return Alert.alert('Invalid number', 'Enter a valid 10-digit mobile number.');
        }
        if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
            return Alert.alert('Invalid email', 'Please enter a valid email address.');
        }
        if (!form.email.trim()) {
            return Alert.alert('Email required', 'Please enter your business email address.');
        }

        setSaving(true);
        try {
            const extras = {
                pan: form.pan.trim(),
                website: form.website.trim(),
                bankName: form.bankName.trim(),
                accountNo: form.accountNo.trim(),
                ifsc: form.ifsc.trim(),
                upi: form.upi.trim(),
                terms: form.terms.trim(),
            };
            await storage.setItem(EXTRAS_KEY, JSON.stringify(extras));

            if (user?.isGuest) {
                await updateUser({
                    name: form.owner.trim(),
                    business_name: form.firm.trim(),
                    mobile: form.phone,
                    email: form.email.trim(),
                    address: form.address.trim(),
                    gstin: form.gstin.trim(),
                });
                Alert.alert('Saved locally', 'Business profile saved for this guest session.');
                return;
            }

            const payload = {
                name: form.owner.trim(),
                full_name: form.owner.trim(),
                business_name: form.firm.trim(),
                email: form.email.trim(),
                mobile: form.phone.replace(/\D/g, ''),
                address: form.address.trim(),
                gstin: form.gstin.trim(),
                pan: form.pan.trim(),
                website: form.website.trim(),
                bank_name: form.bankName.trim(),
                account_no: form.accountNo.trim(),
                account_number: form.accountNo.trim(),
                ifsc: form.ifsc.trim(),
                ifsc_code: form.ifsc.trim(),
                upi: form.upi.trim(),
                upi_id: form.upi.trim(),
                terms: form.terms.trim(),
            };

            if (hasLogo && profileImage) {
                payload.profile_image = profileImage;
            } else if (!hasLogo) {
                payload.profile_image = '';
            }

            const res = await profileService.updateMyProfile(payload);
            if (res?.status) {
                await updateUser(res.data || payload);
                Alert.alert('Saved', res.message || 'Business profile updated.');
            } else {
                Alert.alert('Update failed', res?.message || 'Could not update business profile.');
            }
        } catch (err) {
            Alert.alert('Update failed', err.response?.data?.message || err.message || 'Network error while updating profile.');
        } finally {
            setSaving(false);
        }
    };

    const pickLogo = () => {
        Alert.alert('Logo', 'Image picker will be added next.');
    };

    const removeLogo = () => {
        if (!hasLogo) return;
        Alert.alert('Remove logo?', 'Your invoices will show the default billbook24 branding.', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Remove',
                style: 'destructive',
                onPress: () => {
                    setHasLogo(false);
                    setProfileImage('');
                },
            },
        ]);
    };

    const resolvedLogoUri = hasLogo ? resolveProfileImageUrl(profileImage) : null;

    return (
        <View style={s.screen}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingBottom: 120 }}
                >
                    <Header
                        title="Business Profile"
                        subtitle="Shown on every invoice"
                        bottomSpace={28}
                        onBack={() => navigation.goBack()}
                    />

                    <View style={s.body}>
                        {loading ? (
                            <View style={[s.card, { alignItems: 'center', paddingVertical: 28 }]}>
                                <ActivityIndicator size="small" color={colors.orange} />
                            </View>
                        ) : (
                            <>
                                {/* Logo card */}
                                <View style={s.card}>
                                    <Text style={s.sectionTitle}>Business logo</Text>
                                    <View style={s.logoRow}>
                                        <View style={s.logoBox}>
                                            {resolvedLogoUri && !imgError ? (
                                                <Image
                                                    source={{ uri: resolvedLogoUri }}
                                                    style={s.logo}
                                                    resizeMode="contain"
                                                    onError={() => setImgError(true)}
                                                />
                                            ) : hasLogo ? (
                                                <Image source={require('../../assets/logo.png')} style={s.logo} resizeMode="contain" />
                                            ) : (
                                                <Ionicons name="image-outline" size={28} color={colors.muted} />
                                            )}
                                        </View>
                                        <View style={{ flex: 1, gap: 8 }}>
                                            <Pressable onPress={pickLogo} style={s.smallBtn}>
                                                <Ionicons name="cloud-upload-outline" size={16} color={colors.navy} />
                                                <Text style={s.smallBtnText}>Upload new</Text>
                                            </Pressable>
                                            <Pressable onPress={removeLogo} style={[s.smallBtn, { borderColor: '#F6C9CB', backgroundColor: '#FDF2F2' }]}>
                                                <Ionicons name="trash-outline" size={16} color={colors.danger} />
                                                <Text style={[s.smallBtnText, { color: colors.danger }]}>Remove</Text>
                                            </Pressable>
                                        </View>
                                    </View>
                                    <Text style={s.hint}>PNG or JPG, at least 400×400 px. Backgrounds are fine.</Text>
                                </View>

                                {/* Business details */}
                                <View style={s.card}>
                                    <Text style={s.sectionTitle}>Business details</Text>
                                    {FIELDS.map((f) => (
                                        <Field
                                            key={f.key}
                                            label={f.label}
                                            value={form[f.key]}
                                            onChangeText={(t) =>
                                                set(
                                                    f.key,
                                                    f.digits
                                                        ? t.replace(/\D/g, '').slice(0, f.maxLength || 999)
                                                        : t
                                                )
                                            }
                                            placeholder={f.placeholder}
                                            icon={f.icon}
                                            keyboardType={f.keyboard}
                                            autoCapitalize={f.autoCapitalize}
                                            maxLength={f.maxLength}
                                            multiline={f.multiline}
                                        />
                                    ))}
                                </View>

                                {/* Bank details */}
                                <View style={s.card}>
                                    <Text style={s.sectionTitle}>Bank & payment details</Text>
                                    {BANK_FIELDS.map((f) => (
                                        <Field
                                            key={f.key}
                                            label={f.label}
                                            value={form[f.key]}
                                            onChangeText={(t) => set(f.key, f.digits ? t.replace(/\D/g, '') : t)}
                                            placeholder={f.placeholder}
                                            icon={f.icon}
                                            keyboardType={f.keyboard}
                                            autoCapitalize={f.autoCapitalize}
                                        />
                                    ))}
                                </View>

                                {/* Terms */}
                                <View style={s.card}>
                                    <Text style={s.sectionTitle}>Invoice terms</Text>
                                    <Field
                                        label="Terms & conditions"
                                        value={form.terms}
                                        onChangeText={(t) => set('terms', t)}
                                        placeholder="e.g. Payment due within 15 days."
                                        icon="document-text-outline"
                                        multiline
                                    />
                                </View>
                            </>
                        )}
                    </View>
                </ScrollView>

                <View style={s.bar}>
                    <Pressable style={{ flex: 1 }} onPress={save} disabled={saving || loading}>
                        {({ pressed }) => (
                            <LinearGradient
                                colors={colors.gradientOrange}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[s.primaryBtn, (pressed || saving || loading) && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}
                            >
                                <Ionicons name="checkmark-circle" size={18} color="#fff" />
                                <Text style={s.primaryText}>{saving ? 'Saving...' : 'Save changes'}</Text>
                            </LinearGradient>
                        )}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </View>
    );
}

function Field({ label, icon, multiline, ...props }) {
    return (
        <View style={{ marginTop: 12 }}>
            <Text style={s.fieldLabel}>{label}</Text>
            <View style={[s.fieldRow, multiline && { height: undefined, minHeight: 82, alignItems: 'flex-start', paddingTop: 12, paddingBottom: 10 }]}>
                <Ionicons name={icon} size={18} color={colors.muted} style={{ marginTop: multiline ? 2 : 0 }} />
                <TextInput
                    {...props}
                    multiline={multiline}
                    placeholderTextColor={colors.muted}
                    style={[s.fieldInput, multiline && { minHeight: 60, textAlignVertical: 'top' }]}
                />
            </View>
        </View>
    );
}

const shadow = { shadowColor: colors.navy, shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 };

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { paddingHorizontal: 16, marginTop: -28 },

    card: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginBottom: 12, ...shadow },
    sectionTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.navy, marginBottom: 4 },

    logoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
    logoBox: { width: 84, height: 84, borderRadius: 16, backgroundColor: '#F3F5F9', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
    logo: { width: 70, height: 70 },
    smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignSelf: 'flex-start' },
    smallBtnText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.navy },
    hint: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 10 },

    fieldLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.slate, marginBottom: 6 },
    fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#F9FAFC', paddingHorizontal: 12 },
    fieldInput: { flex: 1, paddingVertical: 0, fontFamily: fonts.semibold, fontSize: 14, color: colors.navy },

    bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'rgba(255,255,255,0.98)', borderTopWidth: 1, borderTopColor: '#EEF1F6' },
    primaryBtn: { height: 50, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    primaryText: { fontFamily: fonts.bold, fontSize: 15, color: '#fff' },
});
