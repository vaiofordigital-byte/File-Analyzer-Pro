/**
 * Huawei HiLink Router API Client
 * Supports modern firmware (2024-2026) and legacy devices
 * Auto-discovers router IP across common gateway addresses
 */

import { buildPasswordField, sha256 } from './crypto';

// Common router gateway IPs to try (ordered by likelihood)
export const COMMON_ROUTER_IPS = [
  '192.168.8.1',
  '192.168.1.1',
  '192.168.0.1',
  '192.168.100.1',
  '192.168.8.100',
  '10.0.0.1',
  '10.0.0.138',
];

export interface RouterSession {
  ip: string;
  token: string;
  session: string;
  passwordType: string;
}

// XML value extractor — works for Huawei's simple XML API
export function xmlVal(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? match[1].trim() : '';
}

function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 5000): Promise<Response> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    fetch(url, options)
      .then(res => { clearTimeout(timer); resolve(res); })
      .catch(err => { clearTimeout(timer); reject(err); });
  });
}

async function apiGet(baseUrl: string, path: string, session: RouterSession | null): Promise<string> {
  const headers: Record<string, string> = {
    'Accept': 'application/xml, text/xml',
  };
  if (session?.token) headers['__RequestVerificationToken'] = session.token;
  if (session?.session) headers['Cookie'] = session.session;

  const res = await fetchWithTimeout(`http://${baseUrl}/${path}`, { headers }, 5000);
  if (!res.ok && res.status !== 200) {
    // Some routers return non-200 but still send valid XML — try to read it
    const text = await res.text();
    if (text && text.includes('<')) return text;
    throw new Error(`HTTP ${res.status} on ${path}`);
  }
  return res.text();
}

async function apiPost(baseUrl: string, path: string, body: string, session: RouterSession | null): Promise<string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/xml',
    'Accept': 'application/xml, text/xml',
  };
  if (session?.token) headers['__RequestVerificationToken'] = session.token;
  if (session?.session) headers['Cookie'] = session.session;

  const res = await fetchWithTimeout(`http://${baseUrl}/${path}`, {
    method: 'POST',
    headers,
    body,
  }, 8000);
  return res.text();
}

/** Check if an IP is a valid Huawei router */
async function isHuaweiRouter(ip: string): Promise<boolean> {
  try {
    const xml = await fetchWithTimeout(`http://${ip}/api/monitoring/status`, {}, 3000);
    const text = await xml.text();
    // Valid Huawei response contains <response> or connection status
    return text.includes('<ConnectionStatus>') || text.includes('<response>') || text.includes('<SignalIcon>');
  } catch {
    return false;
  }
}

/** Auto-discover router IP — tries all common IPs in parallel */
export async function discoverRouterIP(): Promise<string | null> {
  const results = await Promise.allSettled(
    COMMON_ROUTER_IPS.map(async ip => {
      const ok = await isHuaweiRouter(ip);
      if (!ok) throw new Error(`Not found at ${ip}`);
      return ip;
    })
  );

  for (const result of results) {
    if (result.status === 'fulfilled') return result.value;
  }
  return null;
}

/** Get session + token from router */
export async function getSessionToken(ip: string): Promise<{ session: string; token: string }> {
  try {
    const xml = await apiGet(ip, 'api/webserver/SesTokInfo', null);
    return {
      session: xmlVal(xml, 'SesInfo'),
      token: xmlVal(xml, 'TokInfo'),
    };
  } catch {
    // Fallback for some firmware versions
    try {
      const xml = await apiGet(ip, 'api/webserver/token', null);
      return { session: '', token: xmlVal(xml, 'token') };
    } catch {
      return { session: '', token: '' };
    }
  }
}

/** Get login state: '0' = logged in, '1' or other = not logged in */
export async function getLoginState(ip: string): Promise<{ state: string; passwordType: string }> {
  const xml = await apiGet(ip, 'api/user/state-login', null);
  return {
    state: xmlVal(xml, 'State'),
    passwordType: xmlVal(xml, 'password_type'),
  };
}

/** Login to router and return session */
export async function loginToRouter(
  ip: string,
  username: string,
  password: string
): Promise<RouterSession> {
  // Get login state
  const { state, passwordType } = await getLoginState(ip);

  // Get session token
  const { session, token } = await getSessionToken(ip);
  const partialSession: RouterSession = { ip, token, session, passwordType };

  // Already logged in
  if (state === '0') {
    return partialSession;
  }

  // Build login XML
  const passField = buildPasswordField(username, password, token, passwordType);
  const loginXml = `<?xml version="1.0" encoding="UTF-8"?><request><Username>${username}</Username><Password>${passField}</request>`;

  const resXml = await apiPost(ip, 'api/user/login', loginXml, partialSession);

  const code = xmlVal(resXml, 'code');
  const isOk = resXml.includes('<response>OK</response>');
  const isAlreadyLoggedIn = code === '125003';

  if (code === '108006') throw new Error('كلمة المرور خاطئة');
  if (code === '108007') throw new Error('تجاوزت عدد المحاولات — انتظر دقيقتين');
  if (!isOk && !isAlreadyLoggedIn && code) throw new Error(`خطأ في تسجيل الدخول: ${code}`);

  // Refresh session after login
  const newSession = await getSessionToken(ip);
  return { ip, token: newSession.token || token, session: newSession.session || session, passwordType };
}

// ─── Live Data Types ─────────────────────────────────────────────────────────

export interface RouterStatus {
  connectionStatus: string;
  signalIcon: number;
  roamingStatus: string;
  batteryStatus: string;
  batteryPercent: string;
  wanIPAddress: string;
  currentWifiUser: string;
  networkTypeEx: string;
}

export interface SignalInfo {
  rssi: string;
  sinr: string;
  rsrq: string;
  rsrp: string;
  rscp: string;
  ecio: string;
  pci: string;
  sc: string;
  cellId: string;
  dlBandwidth: string;
  ulBandwidth: string;
  neiCellId: string;
  txPower: string;
  // 5G NR indicators (newer routers)
  nrRsrp: string;
  nrRsrq: string;
  nrSinr: string;
}

export interface TrafficStats {
  connectTime: number;
  dlRate: number;
  ulRate: number;
  sessionDl: number;
  sessionUl: number;
  totalDl: number;
  totalUl: number;
}

export interface PlmnInfo {
  fullName: string;
  rat: string;
}

export interface NetModeInfo {
  networkMode: string;
  lteBand: string;
  networkBand: string;
}

// ─── Live Data Fetchers ───────────────────────────────────────────────────────

export async function fetchStatus(session: RouterSession): Promise<RouterStatus> {
  const xml = await apiGet(session.ip, 'api/monitoring/status', session);
  return {
    connectionStatus: xmlVal(xml, 'ConnectionStatus'),
    signalIcon: parseInt(xmlVal(xml, 'SignalIcon') || '0', 10),
    roamingStatus: xmlVal(xml, 'RoamingStatus'),
    batteryStatus: xmlVal(xml, 'BatteryStatus'),
    batteryPercent: xmlVal(xml, 'BatteryPercent'),
    wanIPAddress: xmlVal(xml, 'WanIPAddress'),
    currentWifiUser: xmlVal(xml, 'CurrentWifiUser'),
    networkTypeEx: xmlVal(xml, 'CurrentNetworkTypeEx'),
  };
}

export async function fetchSignal(session: RouterSession): Promise<SignalInfo> {
  const [signalXml, paraXml] = await Promise.all([
    apiGet(session.ip, 'api/device/signal', session),
    apiGet(session.ip, 'api/net/signal-para', session).catch(() => ''),
  ]);

  return {
    rssi: xmlVal(signalXml, 'rssi'),
    sinr: xmlVal(signalXml, 'sinr'),
    rsrq: xmlVal(signalXml, 'rsrq'),
    rsrp: xmlVal(signalXml, 'rsrp'),
    rscp: xmlVal(signalXml, 'Rscp') || xmlVal(paraXml, 'Rscp'),
    ecio: xmlVal(paraXml, 'Ecio'),
    pci: xmlVal(signalXml, 'pci') || xmlVal(signalXml, 'sc'),
    sc: xmlVal(signalXml, 'sc'),
    cellId: xmlVal(signalXml, 'cell_id'),
    dlBandwidth: xmlVal(signalXml, 'dlbandwidth'),
    ulBandwidth: xmlVal(signalXml, 'ulbandwidth'),
    neiCellId: xmlVal(signalXml, 'nei_cellid'),
    txPower: xmlVal(signalXml, 'txpower'),
    nrRsrp: xmlVal(signalXml, 'nrrsrp'),
    nrRsrq: xmlVal(signalXml, 'nrrsrq'),
    nrSinr: xmlVal(signalXml, 'nrsinr'),
  };
}

export async function fetchTraffic(session: RouterSession): Promise<TrafficStats> {
  const xml = await apiGet(session.ip, 'api/monitoring/traffic-statistics', session);
  return {
    connectTime: parseInt(xmlVal(xml, 'CurrentConnectTime') || '0', 10),
    dlRate: parseInt(xmlVal(xml, 'CurrentDownloadRate') || '0', 10),
    ulRate: parseInt(xmlVal(xml, 'CurrentUploadRate') || '0', 10),
    sessionDl: parseInt(xmlVal(xml, 'CurrentDownload') || '0', 10),
    sessionUl: parseInt(xmlVal(xml, 'CurrentUpload') || '0', 10),
    totalDl: parseInt(xmlVal(xml, 'TotalDownload') || '0', 10),
    totalUl: parseInt(xmlVal(xml, 'TotalUpload') || '0', 10),
  };
}

export async function fetchPlmn(session: RouterSession): Promise<PlmnInfo> {
  const xml = await apiGet(session.ip, 'api/net/current-plmn', session);
  return {
    fullName: xmlVal(xml, 'FullName'),
    rat: xmlVal(xml, 'Rat'),
  };
}

export async function fetchNetMode(session: RouterSession): Promise<NetModeInfo> {
  const xml = await apiGet(session.ip, 'api/net/net-mode', session);
  return {
    networkMode: xmlVal(xml, 'NetworkMode'),
    lteBand: xmlVal(xml, 'LTEBand'),
    networkBand: xmlVal(xml, 'NetworkBand'),
  };
}

// ─── Control Functions ────────────────────────────────────────────────────────

export async function setNetworkMode(
  session: RouterSession,
  mode: string,
  band: string,
  lteBand: string
): Promise<boolean> {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><request><NetworkMode>${mode}</NetworkMode><NetworkBand>${band}</NetworkBand><LTEBand>${lteBand}</LTEBand></request>`;
  const res = await apiPost(session.ip, 'api/net/net-mode', xml, session);
  return res.includes('<response>OK</response>') || !res.includes('<error>');
}

export async function rebootRouter(session: RouterSession): Promise<boolean> {
  const xml = '<?xml version="1.0" encoding="UTF-8"?><request><Control>1</Control></request>';
  const res = await apiPost(session.ip, 'api/device/control', xml, session);
  return res.includes('<response>OK</response>');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function formatRate(bytes: number): string {
  if (bytes < 1024) return `${bytes} B/s`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB/s`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB/s`;
}

export function formatData(bytes: number, unit: 'MB' | 'GB' = 'MB'): string {
  if (unit === 'GB') return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function networkTypeName(typeEx: string): string {
  const map: Record<string, string> = {
    '0': 'لا خدمة',
    '1': 'GSM',
    '2': 'GPRS',
    '3': 'EDGE',
    '4': 'WCDMA',
    '5': 'HSDPA',
    '6': 'HSUPA',
    '7': 'HSPA',
    '8': 'TDSCDMA',
    '9': 'HSPA+',
    '10': 'EVDO',
    '11': 'EVDO+',
    '12': 'FDD LTE',
    '13': 'TDD LTE',
    '14': '4G+',
    '15': '5G',
    '17': 'CDMA',
    '19': 'NR',
    '41': 'LTE',
    '101': 'WCDMA',
  };
  return map[typeEx] || `نوع ${typeEx}`;
}

export function connectionStatusName(status: string): string {
  const map: Record<string, string> = {
    '0': 'غير متصل',
    '1': 'متصل',
    '2': 'قيد الاتصال',
    '3': 'قطع الاتصال',
    '112': 'متصل',
    '900': 'قيد الاتصال',
    '901': 'قيد الفصل',
    '902': 'قيد الاتصال',
  };
  return map[status] || (status === '' ? 'غير معروف' : `حالة ${status}`);
}

export function signalQuality(rsrp: string, rssi: string): 'excellent' | 'good' | 'fair' | 'poor' | 'unknown' {
  const val = parseFloat(rsrp || rssi || '');
  if (isNaN(val)) return 'unknown';
  if (rsrp) {
    if (val >= -80) return 'excellent';
    if (val >= -90) return 'good';
    if (val >= -100) return 'fair';
    return 'poor';
  }
  // RSSI
  if (val >= -70) return 'excellent';
  if (val >= -85) return 'good';
  if (val >= -100) return 'fair';
  return 'poor';
}

// ─── Band Definitions ─────────────────────────────────────────────────────────

export interface BandOption {
  label: string;
  mode: string;     // NetworkMode
  band: string;     // NetworkBand
  lteBand: string;  // LTEBand hex string
}

export const NETWORK_MODES: BandOption[] = [
  { label: 'تلقائي', mode: '00', band: '3FFFFFFF', lteBand: '7FFFFFFFFFFFFFFF' },
  { label: '2G فقط', mode: '01', band: '3FFFFFFF', lteBand: '7FFFFFFFFFFFFFFF' },
  { label: '3G فقط', mode: '02', band: '3FFFFFFF', lteBand: '7FFFFFFFFFFFFFFF' },
  { label: '4G فقط', mode: '03', band: '3FFFFFFF', lteBand: '7FFFFFFFFFFFFFFF' },
];

export const G3_BANDS: BandOption[] = [
  { label: '3G 2100', mode: '02', band: '400380', lteBand: '7FFFFFFFFFFFFFFF' },
  { label: '3G 900', mode: '02', band: 'A00000', lteBand: '7FFFFFFFFFFFFFFF' },
  { label: '3G 1900', mode: '02', band: '200000', lteBand: '7FFFFFFFFFFFFFFF' },
  { label: '3G 850', mode: '02', band: '400000', lteBand: '7FFFFFFFFFFFFFFF' },
];

export const G4_BANDS: BandOption[] = [
  { label: '4G B1 2100 FDD', mode: '03', band: '3FFFFFFF', lteBand: '1' },
  { label: '4G B3 1800 FDD', mode: '03', band: '3FFFFFFF', lteBand: '4' },
  { label: '4G B7 2600 FDD', mode: '03', band: '3FFFFFFF', lteBand: '40' },
  { label: '4G B8 900 FDD', mode: '03', band: '3FFFFFFF', lteBand: '80' },
  { label: '4G B20 800 FDD', mode: '03', band: '3FFFFFFF', lteBand: '80000' },
  { label: '4G B28 700 FDD', mode: '03', band: '3FFFFFFF', lteBand: '8000000' },
  { label: '4G B38 2600 TDD', mode: '03', band: '3FFFFFFF', lteBand: '2000000000' },
  { label: '4G B40 2300 TDD', mode: '03', band: '3FFFFFFF', lteBand: '8000000000' },
  { label: '4G B41 2500 TDD', mode: '03', band: '3FFFFFFF', lteBand: '10000000000' },
];

export const G4_CA_BANDS: BandOption[] = [
  { label: '4G+ B1+B3 2100+1800', mode: '03', band: '3FFFFFFF', lteBand: '5' },
  { label: '4G+ B3+B3 1800+1800', mode: '03', band: '3FFFFFFF', lteBand: '4' },
  { label: '4G+ B1+B1 2100+2100', mode: '03', band: '3FFFFFFF', lteBand: '1' },
  { label: '4G+ B8+B3 900+1800', mode: '03', band: '3FFFFFFF', lteBand: '84' },
  { label: '4G+ B28+B3 700+1800', mode: '03', band: '3FFFFFFF', lteBand: '8000004' },
  { label: '4G+ B28+B1 700+2100', mode: '03', band: '3FFFFFFF', lteBand: '8000001' },
  { label: '4G+ B28+B1+B3', mode: '03', band: '3FFFFFFF', lteBand: '8000005' },
  { label: '4G+ B40+B40 2300+2300', mode: '03', band: '3FFFFFFF', lteBand: '8000000000' },
  { label: '4G+ B41+B41 2500+2500', mode: '03', band: '3FFFFFFF', lteBand: '10000000000' },
  { label: '4G+ B38+B38 2600+2600', mode: '03', band: '3FFFFFFF', lteBand: '2000000000' },
];
