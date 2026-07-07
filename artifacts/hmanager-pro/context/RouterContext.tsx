import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  RouterSession,
  RouterStatus,
  SignalInfo,
  TrafficStats,
  PlmnInfo,
  NetModeInfo,
  discoverRouterIP,
  loginToRouter,
  fetchStatus,
  fetchSignal,
  fetchTraffic,
  fetchPlmn,
  fetchNetMode,
  setNetworkMode,
  BandOption,
} from '../lib/huawei';

const STORE_KEYS = {
  IP: 'router_ip',
  USER: 'router_user',
  PASS: 'router_pass',
};

const POLL_INTERVAL = 2000; // ms

export interface RouterConfig {
  ip: string;
  username: string;
  password: string;
}

interface RouterState {
  config: RouterConfig;
  session: RouterSession | null;
  isConnecting: boolean;
  isConnected: boolean;
  error: string | null;
  status: RouterStatus | null;
  signal: SignalInfo | null;
  traffic: TrafficStats | null;
  plmn: PlmnInfo | null;
  netMode: NetModeInfo | null;
  lastUpdate: Date | null;
  // Actions
  setConfig: (cfg: Partial<RouterConfig>) => void;
  connect: (cfg?: RouterConfig) => Promise<void>;
  disconnect: () => void;
  discoverAndConnect: () => Promise<void>;
  applyBand: (band: BandOption) => Promise<boolean>;
  reloadConfig: () => Promise<void>;
}

const RouterContext = createContext<RouterState | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfigState] = useState<RouterConfig>({
    ip: '192.168.8.1',
    username: 'admin',
    password: 'admin',
  });
  const [session, setSession] = useState<RouterSession | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<RouterStatus | null>(null);
  const [signal, setSignal] = useState<SignalInfo | null>(null);
  const [traffic, setTraffic] = useState<TrafficStats | null>(null);
  const [plmn, setPlmn] = useState<PlmnInfo | null>(null);
  const [netMode, setNetMode] = useState<NetModeInfo | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionRef = useRef<RouterSession | null>(null);
  sessionRef.current = session;

  // Load saved config on mount
  useEffect(() => {
    (async () => {
      try {
        const ip = await AsyncStorage.getItem(STORE_KEYS.IP);
        const user = await AsyncStorage.getItem(STORE_KEYS.USER);
        const pass = await AsyncStorage.getItem(STORE_KEYS.PASS);
        if (ip) {
          setConfigState(prev => ({
            ip: ip || prev.ip,
            username: user || prev.username,
            password: pass || prev.password,
          }));
        }
      } catch { /* ignore */ }
    })();
  }, []);

  const saveConfig = useCallback(async (cfg: RouterConfig) => {
    try {
      await AsyncStorage.setItem(STORE_KEYS.IP, cfg.ip);
      await AsyncStorage.setItem(STORE_KEYS.USER, cfg.username);
      await AsyncStorage.setItem(STORE_KEYS.PASS, cfg.password);
    } catch { /* ignore */ }
  }, []);

  const setConfig = useCallback((cfg: Partial<RouterConfig>) => {
    setConfigState(prev => ({ ...prev, ...cfg }));
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const pollData = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    try {
      const [st, sig, tr, pl, nm] = await Promise.all([
        fetchStatus(s),
        fetchSignal(s),
        fetchTraffic(s),
        fetchPlmn(s),
        fetchNetMode(s),
      ]);
      setStatus(st);
      setSignal(sig);
      setTraffic(tr);
      setPlmn(pl);
      setNetMode(nm);
      setLastUpdate(new Date());
      setIsConnected(true);
      setError(null);
    } catch (e: any) {
      // Don't disconnect on transient errors — just mark stale
      setError('تعذر تحديث البيانات');
    }
  }, []);

  const startPolling = useCallback(() => {
    stopPolling();
    pollData();
    pollRef.current = setInterval(pollData, POLL_INTERVAL);
  }, [pollData, stopPolling]);

  const connect = useCallback(async (cfg?: RouterConfig) => {
    const activeConfig = cfg || config;
    setIsConnecting(true);
    setError(null);
    stopPolling();
    try {
      const newSession = await loginToRouter(
        activeConfig.ip,
        activeConfig.username,
        activeConfig.password
      );
      setSession(newSession);
      setIsConnected(true);
      await saveConfig(activeConfig);
      startPolling();
    } catch (e: any) {
      setError(e.message || 'فشل الاتصال بالراوتر');
      setIsConnected(false);
      setSession(null);
    } finally {
      setIsConnecting(false);
    }
  }, [config, saveConfig, startPolling, stopPolling]);

  const disconnect = useCallback(() => {
    stopPolling();
    setSession(null);
    setIsConnected(false);
    setStatus(null);
    setSignal(null);
    setTraffic(null);
    setPlmn(null);
    setNetMode(null);
    setError(null);
  }, [stopPolling]);

  const discoverAndConnect = useCallback(async () => {
    setIsConnecting(true);
    setError(null);
    try {
      const ip = await discoverRouterIP();
      if (!ip) throw new Error('لم يتم العثور على راوتر متوافق على الشبكة');
      const newConfig = { ...config, ip };
      setConfigState(newConfig);
      await connect(newConfig);
    } catch (e: any) {
      setError(e.message || 'فشل الاكتشاف التلقائي');
      setIsConnecting(false);
    }
  }, [config, connect]);

  const applyBand = useCallback(async (band: BandOption): Promise<boolean> => {
    const s = sessionRef.current;
    if (!s) return false;
    try {
      const ok = await setNetworkMode(s, band.mode, band.band, band.lteBand);
      return ok;
    } catch {
      return false;
    }
  }, []);

  const reloadConfig = useCallback(async () => {
    try {
      const ip = await AsyncStorage.getItem(STORE_KEYS.IP);
      const user = await AsyncStorage.getItem(STORE_KEYS.USER);
      const pass = await AsyncStorage.getItem(STORE_KEYS.PASS);
      if (ip) setConfigState({ ip: ip!, username: user || 'admin', password: pass || 'admin' });
    } catch { /* ignore */ }
  }, []);

  // Cleanup on unmount
  useEffect(() => () => stopPolling(), [stopPolling]);

  return (
    <RouterContext.Provider
      value={{
        config,
        session,
        isConnecting,
        isConnected,
        error,
        status,
        signal,
        traffic,
        plmn,
        netMode,
        lastUpdate,
        setConfig,
        connect,
        disconnect,
        discoverAndConnect,
        applyBand,
        reloadConfig,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterState {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used within RouterProvider');
  return ctx;
}
