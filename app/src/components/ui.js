import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { font, fonts, useTheme } from '../lib/theme';
import { alreadyShown } from '../lib/upgrade';

export function T({ style, mute, size = 16, weight, color, center, children, ...rest }) {
  const c = useTheme();
  return (
    <Text
      style={[{ color: color || (mute ? c.mute : c.ink), fontSize: size, lineHeight: Math.round(size * 1.35), fontFamily: font(weight, size), textAlign: center ? 'center' : undefined }, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}

export const H = (p) => <T size={p.size || 24} weight="800" {...p} />;

export function Screen({ children, style, edges = ['top'] }) {
  const c = useTheme();
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: c.bg }, style]}>
      {children}
    </SafeAreaView>
  );
}

export function Button({ title, onPress, icon, variant = 'primary', small, disabled, loading, style, color }) {
  const c = useTheme();
  const bg = { primary: c.brand, soft: c.soft, outline: 'transparent', danger: c.danger, light: '#fff' }[variant];
  const fg = color || { primary: '#fff', soft: c.brand, outline: c.brand, danger: '#fff', light: c.brand }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1, paddingVertical: small ? 8 : 13, paddingHorizontal: small ? 14 : 22, minHeight: small ? 38 : 48 },
        variant === 'outline' && { borderWidth: 2, borderColor: c.brand },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 19} color={fg} /> : null}
          <Text style={{ color: fg, fontFamily: fonts.bold, fontSize: small ? 14 : 16 }}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color, bg, size = 48, iconSize, label, disabled, style }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg ?? 'transparent', opacity: disabled ? 0.35 : pressed ? 0.75 : 1 },
        bg && bg !== 'transparent' ? s.shadow : null,
        style,
      ]}
    >
      <Ionicons name={icon} size={iconSize || size * 0.48} color={color || c.brand} />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, style, small }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[{ borderWidth: 1, borderColor: selected ? c.brand : c.line, backgroundColor: selected ? c.brand : 'transparent', borderRadius: 99, paddingVertical: small ? 6 : 9, paddingHorizontal: small ? 10 : 14, minHeight: small ? 32 : 40, justifyContent: 'center' }, style]}
    >
      <Text style={{ color: selected ? '#fff' : c.ink, fontSize: small ? 13 : 14, fontFamily: selected ? fonts.bold : fonts.medium }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, style, ...props }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <T size={13} mute weight="700" style={{ marginBottom: 6 }}>{label}</T> : null}
      <TextInput
        placeholderTextColor={c.mute}
        style={[{ fontFamily: fonts.body, borderWidth: 1, borderColor: c.line, backgroundColor: c.soft, color: c.ink, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 48 }, props.multiline && { minHeight: 90, textAlignVertical: 'top' }, style]}
        {...props}
      />
    </View>
  );
}

export function Avatar({ uri, size = 48, ring }) {
  const c = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: c.soft, borderWidth: ring ? 3 : 0, borderColor: ring || 'transparent' }}>
      {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} /> : <Ionicons name="person" size={size * 0.6} color={c.mute} style={{ alignSelf: 'center', marginTop: size * 0.18 }} />}
    </View>
  );
}

export function Verified({ size = 18 }) {
  return (
    <View accessibilityLabel="Photo verified" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#2F80FF', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="checkmark" size={size * 0.7} color="#fff" />
    </View>
  );
}

export function Sheet({ visible, onClose, children, title }) {
  const c = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(20,4,10,.55)' }} onPress={onClose} accessibilityLabel="Close" />
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, maxHeight: '85%' }}>
        {title ? <H size={20} style={{ marginBottom: 10 }}>{title}</H> : null}
        {children}
      </SafeAreaView>
    </Modal>
  );
}

/** A confirm dialog that works on web too (Alert buttons do not). */
export function Confirm({ visible, title, body, confirm = 'Confirm', danger, onConfirm, onCancel }) {
  return (
    <Sheet visible={visible} onClose={onCancel} title={title}>
      {body ? <T mute style={{ marginBottom: 16 }}>{body}</T> : null}
      <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
        <Button title="Cancel" variant="soft" onPress={onCancel} />
        <Button title={confirm} variant={danger ? 'danger' : 'primary'} onPress={onConfirm} />
      </View>
    </Sheet>
  );
}

export function Row({ children, style, gap = 8, wrap }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}

export function Loading() {
  const c = useTheme();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator size="large" color={c.brand} /></View>;
}

export function Empty({ icon, title, body, children }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 }}>
      {icon ? <Ionicons name={icon} size={48} color={c.brand} /> : null}
      <H size={20} center>{title}</H>
      {body ? <T mute center>{body}</T> : null}
      <View style={{ gap: 10, marginTop: 6, alignItems: 'center' }}>{children}</View>
    </View>
  );
}

export const fmtLeft = (ms) => {
  ms = Math.max(0, ms);
  const h = Math.floor(ms / 36e5), m = Math.floor((ms % 36e5) / 6e4), sec = Math.floor((ms % 6e4) / 1e3);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(sec).padStart(2, '0')}`;
};

/** Re-render every second, for countdowns. */
export function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

// Minimal global toast: <ToastHost /> once in the root layout, toast('text') anywhere.
let showToast = () => {};
export const toast = (msg) => { if (!alreadyShown(msg)) showToast(msg); };
export function ToastHost() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let t;
    showToast = (m) => { setMsg(m); clearTimeout(t); t = setTimeout(() => setMsg(null), 2600); };
    return () => clearTimeout(t);
  }, []);
  if (!msg) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', bottom: 110, left: 20, right: 20, alignItems: 'center' }}>
      <View style={{ backgroundColor: '#1D0F15', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16, maxWidth: 420 }}>
        <Text style={{ color: '#fff', fontSize: 14, textAlign: 'center', fontFamily: fonts.medium }}>{msg}</Text>
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  btn: { borderRadius: 99, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  shadow: { shadowColor: '#3C0014', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
});
