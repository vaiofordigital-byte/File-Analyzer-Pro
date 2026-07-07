import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useRouter } from '@/context/RouterContext';
import { COMMON_ROUTER_IPS } from '@/lib/huawei';

function InputField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'url' | 'numbers-and-punctuation';
}) {
  const colors = useColors();
  return (
    <View style={styles.inputGroup}>
      <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          styles.input,
          {
            color: colors.foreground,
            backgroundColor: colors.card,
            borderColor: colors.border,
            fontFamily: 'Inter_400Regular',
          },
        ]}
      />
    </View>
  );
}

function LinkItem({
  label,
  icon,
  onPress,
  danger,
}: {
  label: string;
  icon: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const colors = useColors();
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.linkItem, { borderBottomColor: colors.border }]}>
        <MaterialCommunityIcons
          name={icon as any}
          size={20}
          color={danger ? colors.destructive : colors.primary}
        />
        <Text style={[styles.linkLabel, { color: danger ? colors.destructive : colors.foreground }]}>
          {label}
        </Text>
        <MaterialCommunityIcons name="chevron-left" size={20} color={colors.mutedForeground} />
      </View>
    </TouchableOpacity>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    config, setConfig, connect, disconnect, discoverAndConnect,
    isConnected, isConnecting, error, session,
  } = useRouter();

  const [localIp, setLocalIp] = useState(config.ip);
  const [localUser, setLocalUser] = useState(config.username);
  const [localPass, setLocalPass] = useState(config.password);
  const [discovering, setDiscovering] = useState(false);

  useEffect(() => {
    setLocalIp(config.ip);
    setLocalUser(config.username);
    setLocalPass(config.password);
  }, [config]);

  const topPad = insets.top + (Platform.OS === 'web' ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === 'web' ? 34 : 0);

  const handleConnect = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setConfig({ ip: localIp, username: localUser, password: localPass });
    await connect({ ip: localIp, username: localUser, password: localPass });
  };

  const handleDiscover = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDiscovering(true);
    await discoverAndConnect();
    setDiscovering(false);
  };

  const openRouterPage = (path: string) => {
    const url = `http://${config.ip}/${path}`;
    Linking.openURL(url).catch(() =>
      Alert.alert('تعذر الفتح', 'تأكد من الاتصال بشبكة الراوتر')
    );
  };

  const handleReboot = () => {
    Alert.alert(
      'إعادة تشغيل الراوتر',
      'هل أنت متأكد أنك تريد إعادة تشغيل الراوتر؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'نعم', style: 'destructive',
          onPress: () => openRouterPage('html/reboot.html'),
        },
      ]
    );
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.scroll, { paddingTop: topPad + 8, paddingBottom: bottomPad + 80 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* Connection Status */}
      <View style={[
        styles.statusBanner,
        {
          backgroundColor: isConnected ? colors.success + '1A' : colors.destructive + '1A',
          borderColor: isConnected ? colors.success : colors.destructive,
        },
      ]}>
        <View style={[styles.statusDot, { backgroundColor: isConnected ? colors.success : colors.destructive }]} />
        <Text style={[styles.statusText, { color: isConnected ? colors.success : colors.destructive }]}>
          {isConnected ? `متصل بـ ${config.ip}` : 'غير متصل'}
        </Text>
      </View>

      {error && (
        <View style={[styles.errorBanner, { backgroundColor: colors.destructive + '1A', borderColor: colors.destructive }]}>
          <MaterialCommunityIcons name="alert-circle" size={16} color={colors.destructive} />
          <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
        </View>
      )}

      {/* Router Config */}
      <SectionTitle title="إعدادات الاتصال" />
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <InputField
          label="عنوان الراوتر (IP)"
          value={localIp}
          onChangeText={setLocalIp}
          placeholder="192.168.8.1"
          keyboardType="url"
        />
        <InputField
          label="اسم المستخدم"
          value={localUser}
          onChangeText={setLocalUser}
          placeholder="admin"
        />
        <InputField
          label="كلمة المرور"
          value={localPass}
          onChangeText={setLocalPass}
          placeholder="admin"
          secureTextEntry
        />
      </View>

      {/* Action Buttons */}
      <View style={styles.btnRow}>
        <TouchableOpacity
          onPress={handleConnect}
          disabled={isConnecting}
          activeOpacity={0.8}
          style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: isConnecting ? 0.7 : 1 }]}
        >
          {isConnecting ? (
            <ActivityIndicator size="small" color={colors.primaryForeground} />
          ) : (
            <MaterialCommunityIcons name={isConnected ? 'lan-check' : 'lan-connect'} size={18} color={colors.primaryForeground} />
          )}
          <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
            {isConnecting ? 'جارٍ الاتصال...' : isConnected ? 'إعادة الاتصال' : 'اتصال'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleDiscover}
          disabled={isConnecting || discovering}
          activeOpacity={0.8}
          style={[styles.secondaryBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
        >
          {discovering ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <MaterialCommunityIcons name="magnify" size={18} color={colors.primary} />
          )}
          <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
            {discovering ? 'بحث...' : 'اكتشاف تلقائي'}
          </Text>
        </TouchableOpacity>
      </View>

      {isConnected && (
        <TouchableOpacity onPress={disconnect} activeOpacity={0.7}
          style={[styles.dangerBtn, { borderColor: colors.destructive }]}>
          <MaterialCommunityIcons name="lan-disconnect" size={18} color={colors.destructive} />
          <Text style={[styles.dangerBtnText, { color: colors.destructive }]}>قطع الاتصال</Text>
        </TouchableOpacity>
      )}

      {/* Quick Discovery IPs */}
      <SectionTitle title="عناوين الراوتر الشائعة" />
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {COMMON_ROUTER_IPS.map((ip, i) => (
          <TouchableOpacity
            key={ip}
            onPress={() => { setLocalIp(ip); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
            activeOpacity={0.6}
          >
            <View style={[styles.ipRow, {
              borderBottomWidth: i < COMMON_ROUTER_IPS.length - 1 ? StyleSheet.hairlineWidth : 0,
              borderBottomColor: colors.border,
            }]}>
              <MaterialCommunityIcons
                name="router-wireless"
                size={16}
                color={localIp === ip ? colors.primary : colors.mutedForeground}
              />
              <Text style={[styles.ipText, { color: localIp === ip ? colors.primary : colors.foreground }]}>
                {ip}
              </Text>
              {localIp === ip && <MaterialCommunityIcons name="check" size={16} color={colors.primary} />}
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {/* Router Web Pages (if connected) */}
      {isConnected && (
        <>
          <SectionTitle title="إدارة الراوتر" />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <LinkItem label="إعدادات الوايرلس" icon="wifi-settings" onPress={() => openRouterPage('html/wlanbasicsettings.html')} />
            <LinkItem label="إعدادات الوايرلس المتقدمة" icon="wifi-cog" onPress={() => openRouterPage('html/wlanadvanced.html')} />
            <LinkItem label="USSD" icon="phone-message" onPress={() => openRouterPage('html/ussd.html')} />
            <LinkItem label="معلومات الجهاز" icon="information" onPress={() => openRouterPage('html/deviceinformation.html')} />
            <LinkItem label="إعداد الانتينا" icon="antenna" onPress={() => openRouterPage('html/antenna.html')} />
            <LinkItem label="إعادة تشغيل الراوتر" icon="restart" onPress={handleReboot} danger />
          </View>
        </>
      )}

      {/* App Info */}
      <View style={styles.appInfo}>
        <MaterialCommunityIcons name="router-wireless" size={28} color={colors.primary} />
        <Text style={[styles.appName, { color: colors.foreground }]}>HManager Pro</Text>
        <Text style={[styles.appVersion, { color: colors.mutedForeground }]}>الإصدار 2.0  •  2026</Text>
        <Text style={[styles.appDesc, { color: colors.mutedForeground }]}>
          إدارة راوترات هواوي HiLink بالكامل
        </Text>
      </View>
    </ScrollView>
  );
}

function SectionTitle({ title }: { title: string }) {
  const colors = useColors();
  return (
    <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{title}</Text>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, gap: 0 },
  statusBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8, marginTop: 4,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8,
  },
  errorText: { fontFamily: 'Inter_400Regular', fontSize: 13, flex: 1 },
  sectionTitle: {
    fontFamily: 'Inter_500Medium', fontSize: 11, textTransform: 'uppercase',
    letterSpacing: 0.5, marginTop: 20, marginBottom: 8,
  },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginBottom: 4, padding: 16, gap: 12 },
  inputGroup: { gap: 6 },
  inputLabel: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  input: {
    borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11,
    fontSize: 15,
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  primaryBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 14, borderRadius: 14,
  },
  primaryBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  secondaryBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 14, borderRadius: 14, borderWidth: 1.5,
  },
  secondaryBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  dangerBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 13, borderRadius: 14, borderWidth: 1.5, marginTop: 8,
  },
  dangerBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  ipRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 12,
  },
  ipText: { fontFamily: 'Inter_400Regular', fontSize: 15, flex: 1 },
  linkItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  linkLabel: { fontFamily: 'Inter_400Regular', fontSize: 15, flex: 1 },
  appInfo: { alignItems: 'center', gap: 6, marginTop: 32, marginBottom: 8 },
  appName: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  appVersion: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  appDesc: { fontFamily: 'Inter_400Regular', fontSize: 12 },
});
