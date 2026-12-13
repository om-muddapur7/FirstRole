import { useEffect, useState } from 'react';

export const emptyProfile = {
  firstName: '', lastName: '', email: '', phone: '', city: '', education: '',
  graduationYear: '', experience: '', linkedIn: '', gitHub: '', portfolio: '', resumeLink: '', summary: '',
};

export type Profile = typeof emptyProfile;
type SavedWorkspace = { profile: Profile; selected: string[]; opened: string[] };
const storageKey = 'firstrole-application-workspace-v1';

function readWorkspace(): SavedWorkspace {
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null');
    if (value && typeof value === 'object') {
      const profile = { ...emptyProfile };
      for (const key of Object.keys(profile) as (keyof Profile)[]) {
        if (typeof value.profile?.[key] === 'string') profile[key] = value.profile[key];
      }
      const ids = (list: unknown) => Array.isArray(list) ? [...new Set(list.filter((id): id is string => typeof id === 'string'))] : [];
      return { profile, selected: ids(value.selected), opened: ids(value.opened) };
    }
  } catch {
    // An unavailable or invalid entry starts an empty workspace.
  }
  return { profile: { ...emptyProfile }, selected: [], opened: [] };
}

export function useApplicationWorkspace() {
  const [value, setValue] = useState(readWorkspace);
  const [storageWarning, setStorageWarning] = useState(false);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setValue(readWorkspace());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function update(next: SavedWorkspace, keepInMemory = true) {
    try {
      if (next.selected.length || next.opened.length || Object.values(next.profile).some(Boolean)) {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(storageKey);
      }
      setValue(next);
      setStorageWarning(false);
      return true;
    } catch {
      if (keepInMemory) setValue(next);
      setStorageWarning(true);
      return false;
    }
  }

  return {
    ...value,
    storageWarning,
    saveProfile: (profile: Profile) => update({ ...value, profile }, false),
    toggleJob: (id: string) => update({
      ...value,
      selected: value.selected.includes(id) ? value.selected.filter((selected) => selected !== id) : [...value.selected, id],
    }),
    clearSelection: () => update({ ...value, selected: [] }),
    removeUnavailable: (ids: string[]) => update({
      ...value, selected: value.selected.filter((id) => !ids.includes(id)),
    }),
    markOpened: (ids: string[]) => update({
      ...value, opened: [...new Set([...value.opened, ...ids])],
    }),
  };
}

export type ApplicationWorkspace = ReturnType<typeof useApplicationWorkspace>;

export function profileText(profile: Profile) {
  const rows = [
    ['Name', [profile.firstName, profile.lastName].filter(Boolean).join(' ')],
    ['Email', profile.email], ['Phone', profile.phone], ['City', profile.city],
    ['Education', profile.education], ['Graduation year', profile.graduationYear],
    ['Experience', profile.experience], ['LinkedIn', profile.linkedIn], ['GitHub', profile.gitHub],
    ['Portfolio', profile.portfolio], ['Resume', profile.resumeLink], ['Introduction', profile.summary],
  ];
  return rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');
}
