import { createContext, useCallback, useEffect, useState, ReactNode } from 'react';

const PROFILES_KEY = 'imp_profiles';
const ACTIVE_KEY = 'imp_active_profile';
const DEFAULT_PROFILE = 'Default';

// Bases that ProfileContext will migrate/rename/delete across profiles.
const PROFILE_BASES = [
  'papers-v1',
  'app_cover_settings',
  'devices',
  'paperSizes',
  'job-defaults',
  'papers-catalog',
] as const;

// Legacy (pre-profile) un-namespaced keys that should be seeded into "Default".
const LEGACY_MIGRATIONS: Array<{ legacy: string; base: string }> = [
  { legacy: 'papers-v1', base: 'papers-v1' },
  { legacy: 'app_cover_settings', base: 'app_cover_settings' },
];

export interface ProfileContextValue {
  profiles: string[];
  activeProfile: string;
  setActiveProfile: (name: string) => void;
  createProfile: (name: string) => boolean;
  renameProfile: (oldName: string, newName: string) => boolean;
  deleteProfile: (name: string) => boolean;
  /** Build a localStorage key namespaced by the active profile. */
  scopedKey: (base: string) => string;
}

export const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

const scoped = (base: string, profile: string) => `${base}::${profile}`;

const readProfiles = (): string[] => {
  if (typeof window === 'undefined') return [DEFAULT_PROFILE];
  try {
    const raw = window.localStorage.getItem(PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every(v => typeof v === 'string') && parsed.length > 0) {
        return parsed as string[];
      }
    }
  } catch { /* ignore */ }
  return [DEFAULT_PROFILE];
};

const readActive = (profiles: string[]): string => {
  if (typeof window === 'undefined') return profiles[0];
  try {
    const raw = window.localStorage.getItem(ACTIVE_KEY);
    if (raw && profiles.includes(raw)) return raw;
  } catch { /* ignore */ }
  return profiles[0];
};

/** One-time legacy migration: seed un-namespaced keys into the Default profile. */
const migrateLegacy = () => {
  if (typeof window === 'undefined') return;
  try {
    for (const { legacy, base } of LEGACY_MIGRATIONS) {
      const existingScoped = window.localStorage.getItem(scoped(base, DEFAULT_PROFILE));
      if (existingScoped) continue;
      const legacyVal = window.localStorage.getItem(legacy);
      if (legacyVal !== null) {
        window.localStorage.setItem(scoped(base, DEFAULT_PROFILE), legacyVal);
        // Intentionally do NOT remove the legacy key (safe rollback).
      }
    }
  } catch { /* ignore */ }
};

export const ProfileProvider = ({ children }: { children: ReactNode }) => {
  const [profiles, setProfiles] = useState<string[]>(() => {
    const list = readProfiles();
    if (typeof window !== 'undefined') {
      try { window.localStorage.setItem(PROFILES_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    }
    migrateLegacy();
    return list;
  });
  const [activeProfile, setActiveProfileState] = useState<string>(() => readActive(profiles));

  useEffect(() => {
    try { window.localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles)); } catch { /* ignore */ }
  }, [profiles]);
  useEffect(() => {
    try { window.localStorage.setItem(ACTIVE_KEY, activeProfile); } catch { /* ignore */ }
  }, [activeProfile]);

  const setActiveProfile = useCallback((name: string) => {
    setProfiles(prev => (prev.includes(name) ? prev : prev));
    setActiveProfileState(prev => (name && name !== prev ? name : prev));
  }, []);

  const createProfile = useCallback((rawName: string): boolean => {
    const name = rawName.trim();
    if (!name) return false;
    let created = false;
    setProfiles(prev => {
      if (prev.includes(name)) return prev;
      created = true;
      return [...prev, name];
    });
    if (created) setActiveProfileState(name);
    return created;
  }, []);

  const renameProfile = useCallback((oldName: string, rawNew: string): boolean => {
    const newName = rawNew.trim();
    if (!newName || oldName === newName) return false;
    let ok = false;
    setProfiles(prev => {
      if (!prev.includes(oldName) || prev.includes(newName)) return prev;
      ok = true;
      // Migrate storage keys `${base}::${oldName}` → `${base}::${newName}`.
      try {
        for (const base of PROFILE_BASES) {
          const from = scoped(base, oldName);
          const to = scoped(base, newName);
          const val = window.localStorage.getItem(from);
          if (val !== null) {
            window.localStorage.setItem(to, val);
            window.localStorage.removeItem(from);
          }
        }
      } catch { /* ignore */ }
      return prev.map(p => (p === oldName ? newName : p));
    });
    if (ok) {
      setActiveProfileState(prev => (prev === oldName ? newName : prev));
    }
    return ok;
  }, []);

  const deleteProfile = useCallback((name: string): boolean => {
    let ok = false;
    setProfiles(prev => {
      if (!prev.includes(name) || prev.length <= 1) return prev;
      ok = true;
      // Remove all namespaced keys for this profile.
      try {
        for (const base of PROFILE_BASES) {
          window.localStorage.removeItem(scoped(base, name));
        }
      } catch { /* ignore */ }
      const next = prev.filter(p => p !== name);
      setActiveProfileState(cur => (cur === name ? next[0] : cur));
      return next;
    });
    return ok;
  }, []);

  const scopedKey = useCallback((base: string) => scoped(base, activeProfile), [activeProfile]);

  return (
    <ProfileContext.Provider
      value={{ profiles, activeProfile, setActiveProfile, createProfile, renameProfile, deleteProfile, scopedKey }}
    >
      {children}
    </ProfileContext.Provider>
  );
};

export { useProfile } from './useProfile';