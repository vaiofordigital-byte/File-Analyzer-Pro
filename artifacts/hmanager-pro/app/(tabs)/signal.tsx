import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useRouter } from '@/context/RouterContext';
import { networkTypeName, signalQuality } from '@/lib/huawei';

interface MetricRowProps {
  label: string;
  value: string;
  unit?: string;
  quality?: 'excellent' | 'good' | 'fair' | 'poor' | 'neutral';
}

function MetricRow({ label, value, unit, quality = 'neutral' }: MetricRowProps) {
  const colors = useColors();
  const valueColor = {
    excellent: colors.success,
    good: '#76FF03',
    fair: colors.warning,
    poor: colors.destructive,
    neutral: colors.foreground,
  }[quality];

  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <View style={styles.rowRight}>
        {value !== '—' && value !== '' && (
          <View style={[styles.qualityDot, {
            backgroundColor: quality === 'neutral' ? 'transparent' : valueColor,
          }]} />
        )}
        <Text style={[styles.rowValue, { color: valueColor }]}>
          {value || '—'}{unit && value && value !== '—' ? ` ${unit}` : ''}
        </Text>
      </View>
    </View>
  );
}

function rsrpQuality(val: string): MetricRowProps['quality'] {
  const n = parseFloat(val);
  if (isNaN(n)) return 'neutral';
  if (n >= -80) return 'excellent';
  if (n >= -90) return 'good';
  if (n >= -100) return 'fair';
  return 'poor';
}

function rsrqQuality(val: string): MetricRowProps['quality'] {
  const n = parseFloat(val);
  if (isNaN(n)) return 'neutral';
  if (n >= -10) return 'excellent';
  if (n >= -15) return 'good';
  if (n >= -20) return 'fair';
  return 'poor';
}

function sinrQuality(val: string): MetricRowProps['quality'] {
  const n = parseFloat(val);
  if (isNaN(n)) return 'neutral';
  if (n >= 20) return 'excellent';
  if (n >= 13) return 'good';
  if (n >= 0) return 'fair';
  return 'poor';
}

function rssiQuality(val: string): MetricRowProps['quality'] {
  const n = parseFloat(val);
  if (isNaN(n)) return 'neutral';
  if (n >= -70) return 'excellent';
  if (n >= -85) return 'good';
  if (n >= -100) return 'fair';
  return 'poor';
}

export default function SignalScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signal, status, plmn, netMode, isConnected } = useRouter();

  const topPad = insets.top + (Platform.OS === 'web' ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === 'web' ? 34 : 0);

  const q = signalQuality(signal?.rsrp || '', signal?.rssi || '');
  const primarySignalValue = signal?.rsrp || signal?.rssi || '';
  const primarySignalLabel = signal?.rsrp ? 'RSRP' : 'RSSI';

  const qualityColor = {
    excellent: colors.success,
    good: '#76FF03',
    fair: colors.warning,
    poor: colors.destructive,
    unknown: colors.mutedForeground,
  }[q];

  const qualityLabel = {
    excellent: 'ممتاز',
    good: 'جيد',
    fair: 'مقبول',
    poor: 'ضعيف',
    unknown: 'غير معروف',
  }[q];

  if (!isConnected) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topPad }]}>
        <MaterialCommunityIcons name="signal-off" size={64} color={colors.mutedForeground} />
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>غير متصل</Text>
        <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
          اتصل بالراوتر أولاً من الإعدادات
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
      {/* Big Signal Display */}
      <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.signalCircle, { borderColor: qualityColor + '55', backgroundColor: qualityColor + '18' }]}>
          <Text style={[styles.heroValue, { color: qualityColor }]}>{primarySignalValue || '—'}</Text>
          <Text style={[styles.heroUnit, { color: qualityColor }]}>dBm</Text>
        </View>
        <View style={styles.heroMeta}>
          <Text style={[styles.heroLabel, { color: colors.foreground }]}>{primarySignalLabel}</Text>
          <View style={[styles.qualityPill, { backgroundColor: qualityColor + '22' }]}>
            <Text style={[styles.qualityPillText, { color: qualityColor }]}>{qualityLabel}</Text>
          </View>
          <Text style={[styles.networkType, { color: colors.mutedForeground }]}>
            {plmn?.fullName || ''} · {networkTypeName(status?.networkTypeEx || '')}
          </Text>
        </View>
      </View>

      {/* 4G / LTE Metrics */}
      <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>مؤشرات LTE / 4G</Text>
      <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <MetricRow label="RSRP (قوة الإشارة المرجعية)" value={signal?.rsrp || ''} unit="dBm" quality={rsrpQuality(signal?.rsrp || '')} />
        <MetricRow label="RSRQ (جودة الإشارة المرجعية)" value={signal?.rsrq || ''} unit="dB" quality={rsrqQuality(signal?.rsrq || '')} />
        <MetricRow label="RSSI (قوة الإشارة الكلية)" value={signal?.rssi || ''} unit="dBm" quality={rssiQuality(signal?.rssi || '')} />
        <MetricRow label="SINR (نسبة إشارة/ضوضاء)" value={signal?.sinr || ''} unit="dB" quality={sinrQuality(signal?.sinr || '')} />
      </View>

      {/* 3G Metrics */}
      {(signal?.rscp || signal?.ecio) ? (
        <>
          <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>مؤشرات 3G / WCDMA</Text>
          <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MetricRow label="RSCP (قوة إشارة القناة المشتركة)" value={signal?.rscp || ''} unit="dBm" />
            <MetricRow label="Ec/Io (نسبة الطاقة/التداخل)" value={signal?.ecio || ''} unit="dB" />
          </View>
        </>
      ) : null}

      {/* 5G NR Metrics */}
      {(signal?.nrRsrp || signal?.nrRsrq) ? (
        <>
          <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>مؤشرات 5G NR</Text>
          <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MetricRow label="NR-RSRP" value={signal?.nrRsrp || ''} unit="dBm" quality={rsrpQuality(signal?.nrRsrp || '')} />
            <MetricRow label="NR-RSRQ" value={signal?.nrRsrq || ''} unit="dB" quality={rsrqQuality(signal?.nrRsrq || '')} />
            <MetricRow label="NR-SINR" value={signal?.nrSinr || ''} unit="dB" quality={sinrQuality(signal?.nrSinr || '')} />
          </View>
        </>
      ) : null}

      {/* Cell Info */}
      <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>معلومات الخلية</Text>
      <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <MetricRow label="PCI (معرّف الخلية الفيزيائي)" value={signal?.pci || signal?.sc || ''} />
        <MetricRow label="Cell ID (معرّف الخلية)" value={signal?.cellId || ''} />
        <MetricRow label="DL Bandwidth (عرض النطاق نزولاً)" value={signal?.dlBandwidth || ''} unit="MHz" />
        <MetricRow label="UL Bandwidth (عرض النطاق صعوداً)" value={signal?.ulBandwidth || ''} unit="MHz" />
        {signal?.txPower ? <MetricRow label="TX Power (قوة الإرسال)" value={signal.txPower} unit="dBm" /> : null}
        {signal?.neiCellId ? <MetricRow label="الخلايا المجاورة" value={signal.neiCellId} /> : null}
      </View>

      {/* Band Info */}
      <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>معلومات الشبكة</Text>
      <View style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <MetricRow label="نوع الشبكة" value={networkTypeName(status?.networkTypeEx || '')} />
        <MetricRow label="LTE Band" value={netMode?.lteBand || ''} />
        <MetricRow label="نمط الشبكة المحدد" value={
          netMode?.networkMode === '00' ? 'تلقائي' :
          netMode?.networkMode === '01' ? '2G فقط' :
          netMode?.networkMode === '02' ? '3G فقط' :
          netMode?.networkMode === '03' ? '4G فقط' : '—'
        } />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, gap: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  heroCard: {
    flexDirection: 'row', alignItems: 'center', gap: 20,
    padding: 20, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, marginBottom: 20,
  },
  signalCircle: {
    width: 110, height: 110, borderRadius: 55, borderWidth: 2.5,
    alignItems: 'center', justifyContent: 'center',
  },
  heroValue: { fontFamily: 'Inter_700Bold', fontSize: 30 },
  heroUnit: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  heroMeta: { flex: 1, gap: 8 },
  heroLabel: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  qualityPill: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  qualityPillText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  networkType: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  sectionTitle: {
    fontFamily: 'Inter_500Medium', fontSize: 11, textTransform: 'uppercase',
    letterSpacing: 0.5, marginTop: 12, marginBottom: 8,
  },
  metricCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  rowLabel: { fontFamily: 'Inter_400Regular', fontSize: 13, flex: 1 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qualityDot: { width: 7, height: 7, borderRadius: 4 },
  rowValue: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  emptyTitle: { fontFamily: 'Inter_700Bold', fontSize: 20, marginTop: 16 },
  emptyDesc: { fontFamily: 'Inter_400Regular', fontSize: 15, textAlign: 'center' },
});
