import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  Vibration,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '../theme';

const SUPPORTED_BARCODE_TYPES = [
  'code128',
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code39',
  'code93',
  'itf14',
  'codabar',
  'qr',
  'pdf417',
  'aztec',
  'datamatrix',
];

export function BarcodeScannerModal(props) {
  if (!props.visible) return null;
  return <BarcodeScannerBody {...props} />;
}

function BarcodeScannerBody({
  onClose,
  onBarcodeDetected,
  lookingUp = false,
  lastScanStatus = null,
}) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [keepScanning, setKeepScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scanPaused, setScanPaused] = useState(false);
  const [lockedCode, setLockedCode] = useState('');

  const [laserAnim] = useState(() => new Animated.Value(0));
  const lastScanRef = useRef({ code: '', time: 0 });

  // Match natural camera preview height so reticle is always dead-center inside live video
  const camHeight = Math.min(Math.round(screenWidth * 0.85), Math.round(screenHeight * 0.48));
  const frameHeight = 144;

  useEffect(() => {
    const readyTimer = setTimeout(() => setCameraReady(true), 800);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose?.();
      return true;
    });
    return () => {
      clearTimeout(readyTimer);
      sub.remove();
    };
  }, [onClose]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [laserAnim]);

  const handleBarCodeScanned = async (result) => {
    const code = String(result?.data || '').trim();
    if (!code || scanPaused || lookingUp) return;

    const now = Date.now();
    if (lastScanRef.current.code === code && now - lastScanRef.current.time < 1500) {
      return;
    }

    lastScanRef.current = { code, time: now };
    setScanPaused(true);
    setLockedCode(code);

    try {
      Vibration.vibrate(55);
    } catch {
      // ignore
    }

    try {
      const handled = await onBarcodeDetected?.(code, { keepScanning });
      if (keepScanning || !handled) {
        setTimeout(() => {
          setLockedCode('');
          setScanPaused(false);
        }, 900);
      }
    } catch {
      setTimeout(() => {
        setLockedCode('');
        setScanPaused(false);
      }, 900);
    }
  };

  const handleManualSubmit = async () => {
    const code = manualCode.trim();
    if (!code || lookingUp) return;
    await onBarcodeDetected?.(code, { keepScanning });
    setManualCode('');
  };

  const laserTranslateY = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-54, 54],
  });

  const frameColor = lockedCode ? '#22C55E' : colors.orange;

  const renderCameraArea = () => {
    if (!permission) {
      return (
        <View style={s.permissionBox}>
          <ActivityIndicator size="large" color={colors.orange} />
          <Text style={s.permissionSub}>Checking camera permissions...</Text>
        </View>
      );
    }

    if (!permission.granted) {
      const canAskAgain = permission.canAskAgain !== false;
      return (
        <View style={s.permissionBox}>
          <View style={s.permissionIcon}>
            <Ionicons name="camera-outline" size={32} color={colors.orange} />
          </View>
          <Text style={s.permissionTitle}>Camera Permission Needed</Text>
          <Text style={s.permissionSub}>
            Allow camera access to scan product barcodes and auto-fill product details into your bill.
          </Text>
          {canAskAgain ? (
            <Pressable style={s.permissionBtn} onPress={requestPermission}>
              <Text style={s.permissionBtnText}>Grant Camera Access</Text>
            </Pressable>
          ) : (
            <Pressable style={s.permissionBtn} onPress={() => Linking.openSettings()}>
              <Text style={s.permissionBtnText}>Open App Settings</Text>
            </Pressable>
          )}
        </View>
      );
    }

    if (cameraError) {
      return (
        <View style={s.permissionBox}>
          <View style={s.permissionIcon}>
            <Ionicons name="videocam-off-outline" size={32} color={colors.orange} />
          </View>
          <Text style={s.permissionTitle}>Camera Unavailable</Text>
          <Text style={s.permissionSub}>{cameraError}</Text>
        </View>
      );
    }

    return (
      <View style={[s.cameraBox, { height: camHeight }]} collapsable={false}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          enableTorch={torchOn}
          onCameraReady={() => setCameraReady(true)}
          onMountError={(e) => setCameraError(e?.message || 'Unable to start camera preview.')}
          barcodeScannerSettings={{ barcodeTypes: SUPPORTED_BARCODE_TYPES }}
          onBarcodeScanned={scanPaused || lookingUp ? undefined : handleBarCodeScanned}
        />

        {/* Scanner reticle explicitly positioned at exact middle of cameraBox */}
        <View
          style={[s.reticleOverlay, { height: camHeight }]}
          pointerEvents="none"
        >
          <View style={[s.scanFrame, { height: frameHeight }]}>
            <View style={[s.corner, s.cornerTL, { borderColor: frameColor }]} />
            <View style={[s.corner, s.cornerTR, { borderColor: frameColor }]} />
            <View style={[s.corner, s.cornerBL, { borderColor: frameColor }]} />
            <View style={[s.corner, s.cornerBR, { borderColor: frameColor }]} />
            <Animated.View
              style={[
                s.scanLaser,
                {
                  backgroundColor: frameColor,
                  transform: [{ translateY: laserTranslateY }],
                },
              ]}
            />
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={[s.fullScreenOverlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={s.topBar}>
        <Pressable onPress={onClose} style={s.topIconBtn}>
          <Ionicons name="close" size={20} color="#FFFFFF" />
        </Pressable>

        <View style={s.topCenter}>
          <Text style={s.topTitle}>Scan Product Barcode</Text>
          <Text style={s.topSub}>
            {lockedCode
              ? 'Barcode Locked · Fetching...'
              : cameraReady
              ? 'Point camera at barcode to auto-fill'
              : 'Starting camera...'}
          </Text>
        </View>

        <Pressable
          onPress={() => setTorchOn((prev) => !prev)}
          style={[s.topIconBtn, torchOn && s.topIconBtnActive]}
        >
          <Ionicons name={torchOn ? 'flash' : 'flash-outline'} size={18} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={s.stageArea}>
        {renderCameraArea()}

        <View style={s.statusArea}>
          {lookingUp ? (
            <View style={s.statusPill}>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={s.statusPillText}>Locking & fetching product info...</Text>
            </View>
          ) : lastScanStatus?.message ? (
            <View
              style={[
                s.statusPill,
                { backgroundColor: lastScanStatus.ok ? '#16A34A' : '#E5484D' },
              ]}
            >
              <Ionicons
                name={lastScanStatus.ok ? 'checkmark-circle' : 'alert-circle'}
                size={18}
                color="#FFFFFF"
              />
              <Text style={s.statusPillText} numberOfLines={2}>
                {lastScanStatus.message}
              </Text>
            </View>
          ) : (
            <View style={s.hintPill}>
              <Ionicons name="scan-outline" size={16} color={colors.orange} />
              <Text style={s.hintPillText}>
                Align barcode inside the frame above · Auto-locks instantly
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={s.footer}>
        <View style={s.modeCard}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={s.modeTitle}>Continuous Multi-Scan</Text>
            <Text style={s.modeSub}>Keep camera open to scan multiple products</Text>
          </View>
          <Switch
            value={keepScanning}
            onValueChange={setKeepScanning}
            trackColor={{ false: '#334155', true: '#FBD2A5' }}
            thumbColor={keepScanning ? colors.orange : '#FFFFFF'}
          />
        </View>

        <View style={s.manualRow}>
          <TextInput
            style={s.manualInput}
            placeholder="Or enter barcode manually (e.g. BB000001)"
            placeholderTextColor="#94A3B8"
            value={manualCode}
            onChangeText={setManualCode}
            onSubmitEditing={handleManualSubmit}
            returnKeyType="search"
            autoCapitalize="none"
          />
          <Pressable
            style={[s.manualBtn, (!manualCode.trim() || lookingUp) && s.manualBtnDisabled]}
            onPress={handleManualSubmit}
            disabled={!manualCode.trim() || lookingUp}
          >
            <Text style={s.manualBtnText}>Fetch</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fullScreenOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    zIndex: 999,
    elevation: 99,
    backgroundColor: '#071222',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.navy,
  },
  topIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topIconBtnActive: {
    backgroundColor: colors.orange,
    borderColor: colors.orange,
  },
  topCenter: { flex: 1, alignItems: 'center' },
  topTitle: { fontFamily: fonts.bold, fontSize: 16, color: '#FFFFFF' },
  topSub: { fontFamily: fonts.medium, fontSize: 11.5, color: '#CBD5E1', marginTop: 1 },

  stageArea: {
    flex: 1,
    justifyContent: 'center',
  },
  cameraBox: {
    width: '100%',
    position: 'relative',
    backgroundColor: 'transparent',
  },
  reticleOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanFrame: {
    width: '74%',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: { position: 'absolute', width: 28, height: 28 },
  cornerTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 12 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 12 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 12 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 12 },
  scanLaser: { width: '90%', height: 2.5, borderRadius: 2, opacity: 0.95 },

  statusArea: {
    marginTop: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(19, 74, 133, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  hintPillText: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: '#E2E8F0',
    flexShrink: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.blue,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    width: '100%',
    justifyContent: 'center',
  },
  statusPillText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: '#FFFFFF',
    flexShrink: 1,
  },

  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  permissionIcon: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: 'rgba(242, 140, 30, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  permissionTitle: { fontFamily: fonts.bold, fontSize: 18, color: '#FFFFFF', marginBottom: 8 },
  permissionSub: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  permissionBtn: {
    backgroundColor: colors.orange,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 14,
  },
  permissionBtnText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#FFFFFF' },

  footer: {
    backgroundColor: colors.navy,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    gap: 12,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  modeTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: '#FFFFFF' },
  modeSub: { fontFamily: fonts.medium, fontSize: 11.5, color: '#CBD5E1', marginTop: 1 },
  manualRow: { flexDirection: 'row', gap: 8 },
  manualInput: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    backgroundColor: '#132F4C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 13,
    fontFamily: fonts.semibold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  manualBtn: {
    height: 46,
    paddingHorizontal: 20,
    borderRadius: 13,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualBtnDisabled: {
    backgroundColor: '#334B68',
  },
  manualBtnText: { fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF' },
});

export default BarcodeScannerModal;
