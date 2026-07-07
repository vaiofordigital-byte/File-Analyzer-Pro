import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useRouter } from '@/context/RouterContext';
import {
  formatRate,
  formatData,
  formatTime,
  networkTypeName,
  connectionStatusName,
  signalQuality,
  NETWORK_MODES,
} from '@/lib/huawei';

function StatCard({
  label,
  value,
  icon,
  iconColor,
  small,
}: {
  label: string;
  value: string;
  icon: string;
  iconColor: string;
  small?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <MaterialCommunityIcons name={icon as any} size={20} color={iconColor} style={styles.statIcon} />
      <Text style={[styles.statValue, { color: colors.foreground, fontSize: small ? 13 : 15 }]} numberOfLines={1}>
        {value || '—'}
      </Text>
      <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{label}</Text>
    </View>
  );
}

function SignalBars({ level }: { level: number }) {
  const colors = useColors();
  return (
    <View style={styles.signalBars}>
      {[1, 2, 3, 4, 5].map(i => (
        <View
          key={i}
          style={[
            styles.signalBar,
            {
              height: 6 + i * 7,
              backgroundColor: i <= level ? colors.primary : colors.border,
              opacity: i <= level ? 1 : 0.35,
            },
          ]}
        />
      ))}
    </View>
  );
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { status, signal, traffic, plmn, netMode, isConnected, isConnecting, error, connect, config } = useRouter();

  const handleQuickMode = useCallback(async (mode: typeof NETWORK_MODES[0]) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const quality = signalQuality(signal?.rsrp || '', signal?.rssi || '');
  const qualityColor = {
    excellent: colors.success,
    good: '#76FF03',
    fair: colors.warning,
    poor: colors.destructive,
    unknown: colors.mutedForeground,
  }[quality];

  const topPad = insets.top + (Platform.OS === 'web' ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === 'web' ? 34 : 0);

  if (!isConnected && !isConnecting) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <MaterialCommunityIcons name="router-wireless-off" size={64} color={colors.mutedForeground} />
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>غير متصل بالراوتر</Text>
        <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
          اذهب إلى الإعدادات للاتصال بالراوتر
        </Text>
        {error && (
          <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
        )}
      </View>
    );
  }

  if (isConnecting) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.emptyDesc, { color: colors.mutedForeground, marginTop: 16 }]}>
          جارٍ الاتصال بـ {config.ip}...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.scroll, { paddingTop: topPad + 8, paddingBottom: bottomPad + 80 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={[styles.dot, { backgroundColor: isConnected ? colors.success : colors.destructive }]} />
          <Text style={[styles.routerIp, { color: colors.foreground }]}>{config.ip}</Text>
        </View>
        <View style={styles.headerRight}>
          <SignalBars level={status?.signalIcon ?? 0} />
          <Text style={[styles.networkBadge, { backgroundColor: colors.primary + '22', color: colors.primary }]}>
            {plmn ? networkTypeName(status?.networkTypeEx || '') : '—'}
          </Text>
        </View>
      </View>

      {/* Operator + Network */}
      <View style={[styles.operatorCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View>
          <Text style={[styles.operatorName, { color: colors.foreground }]}>
            {plmn?.fullName || 'المشغّل غير معروف'}
          </Text>
          <Text style={[styles.operatorSub, { color: colors.mutedForeground }]}>
            {netMode?.lteBand ? `Band: ${netMode.lteBand}` : ''}
          </Text>
        </View>
        <View style={styles.qualityBadge}>
          <MaterialCommunityIcons name="signal-cellular-3" size={18} color={qualityColor} />
          <Text style={[styles.qualityText, { color: qualityColor }]}>
            {signal?.rsrp ? `${signal.rsrp} dBm` : signal?.rssi ? `${signal.rssi} dBm` : '—'}
          </Text>
        </View>
      </View>

      {/* Quick Mode Switcher */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>تبديل سريع</Text>
      </View>
      <View style={styles.modeRow}>
        {NETWORK_MODES.map((m, i) => (
          <ModeButton key={i} label={m.label} mode={m} isActive={
            i === 0 ? netMode?.networkMode === '00' :
            i === 1 ? netMode?.networkMode === '01' :
            i === 2 ? netMode?.networkMode === '02' :
            netMode?.networkMode === '03'
          } />
        ))}
      </View>

      {/* Status Grid */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>حالة الاتصال</Text>
      </View>
      <View style={styles.grid}>
        <StatCard label="الحالة" value={connectionStatusName(status?.connectionStatus || '')} icon="lan-connect" iconColor={colors.primary} />
        <StatCard label="IP الإنترنت" value={status?.wanIPAddress || '—'} icon="ip" iconColor={colors.info} small />
        <StatCard label="الأجهزة" value={status?.currentWifiUser || '0'} icon="wifi" iconColor={colors.accent} />
        <StatCard
          label="البطارية"
          value={status?.batteryPercent ? `${status.batteryPercent}%` : '—'}
          icon={status?.batteryStatus === '1' ? 'battery-charging' : 'battery'}
          iconColor={parseInt(status?.batteryPercent || '100') > 30 ? colors.success : colors.destructive}
        />
        <StatCard label="التجوال" value={status?.roamingStatus === '1' ? 'مفعّل' : 'لا'} icon="airplane" iconColor={colors.warning} />
        <StatCard label="مدة الاتصال" value={traffic ? formatTime(traffic.connectTime) : '—'} icon="timer-outline" iconColor={colors.primary} />
      </View>

      {/* Traffic */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>حركة البيانات</Text>
      </View>
      <View style={[styles.trafficCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TrafficRow
          label="سرعة التنزيل"
          value={traffic ? formatRate(traffic.dlRate) : '—'}
          icon="arrow-down-circle"
          color={colors.success}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <TrafficRow
          label="سرعة الرفع"
          value={traffic ? formatRate(traffic.ulRate) : '—'}
          icon="arrow-up-circle"
          color={colors.accent}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <TrafficRow
          label="تنزيل الجلسة"
          value={traffic ? formatData(traffic.sessionDl) : '—'}
          icon="download"
          color={colors.info}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <TrafficRow
          label="رفع الجلسة"
          value={traffic ? formatData(traffic.sessionUl) : '—'}
          icon="upload"
          color={colors.warning}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <TrafficRow
          label="إجمالي البيانات"
          value={traffic ? formatData(traffic.totalDl + traffic.totalUl, 'GB') : '—'}
          icon="database"
          color={colors.primary}
        />
      </View>
    </ScrollView>
  );
}

function ModeButton({ label, mode, isActive }: { label: string; mode: any; isActive: boolean }) {
  const colors = useColors();
  const { applyBand } = useRouter();

  const onPress = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await applyBand(mode);
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[
        styles.modeBtn,
        {
          backgroundColor: isActive ? colors.primary : colors.card,
          borderColor: isActive ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={[styles.modeBtnText, { color: isActive ? colors.primaryForeground : colors.foreground }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function TrafficRow({ label, value, icon, color }: { label: string; value: string; icon: string; color: string }) {
  const colors = useColors();
  return (
    <View style={styles.trafficRow}>
      <View style={styles.trafficLeft}>
        <MaterialCommunityIcons name={icon as any} size={18} color={color} />
        <Text style={[styles.trafficLabel, { color: colors.mutedForeground }]}>{label}</Text>
      </View>
      <Text style={[styles.trafficValue, { color: colors.foreground }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, gap: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  routerIp: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  signalBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  signalBar: { width: 5, borderRadius: 2 },
  networkBadge: { fontSize: 12, fontFamily: 'Inter_600SemiBold', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  operatorCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 16, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, marginBottom: 8,
  },
  operatorName: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  operatorSub: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  qualityBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qualityText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  sectionHeader: { marginTop: 12, marginBottom: 8 },
  sectionTitle: { fontFamily: 'Inter_500Medium', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  modeBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 1.5 },
  modeBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 },
  statCard: {
    width: '47%', padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-start', gap: 4,
  },
  statIcon: { marginBottom: 2 },
  statValue: { fontFamily: 'Inter_700Bold' },
  statLabel: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  trafficCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginBottom: 8 },
  trafficRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13 },
  trafficLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trafficLabel: { fontFamily: 'Inter_400Regular', fontSize: 14 },
  trafficValue: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  emptyTitle: { fontFamily: 'Inter_700Bold', fontSize: 20, marginTop: 16 },
  emptyDesc: { fontFamily: 'Inter_400Regular', fontSize: 15, textAlign: 'center' },
  errorText: { fontFamily: 'Inter_500Medium', fontSize: 14, textAlign: 'center', marginTop: 8 },
});
