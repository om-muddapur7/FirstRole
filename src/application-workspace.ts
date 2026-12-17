import { useEffect, useState } from 'react';
import { storedProfile, type SavedProfile, type SavedResume } from './profile-storage';

export const emptyProfile = {
  firstName: '', lastName: '', email: '', phone: '', city: '', education: '',
  state: '', preferredLocation: '', skills: '', availability: '', workAuthorization: '',
  degree: '', institution: '', major: '', experienceCompany: '', experienceRole: '', experienceDuration: '', experienceStart: '', experienceEnd: '',
  certificateName: '', certificateIssuer: '', certificateDate: '', certificateUrl: '', additionalCertificates: '',
  educationStartYear: '', tenthPercentage: '', twelfthPercentage: '', graduationCgpa: '',
  graduationYear: '', experience: '', linkedIn: '', gitHub: '', portfolio: '', resumeLink: '', summary: '',
};

export type ExperienceEntry = { company: string; role: string; start: string; end: string; duration: string; details: string };
export type CertificateEntry = { name: string; issuer: string; date: string; url: string };
export type ProfileFieldKey = keyof typeof emptyProfile;
export type ApplicationAnswer = { employer: string; question: string; value: string };
export type Profile = typeof emptyProfile & {
  experiences?: ExperienceEntry[];
  certificates?: CertificateEntry[];
  applicationAnswers?: Record<string, ApplicationAnswer>;
};

export const emptyExperience: ExperienceEntry = { company: '', role: '', start: '', end: '', duration: '', details: '' };
export const emptyCertificate: CertificateEntry = { name: '', issuer: '', date: '', url: '' };

export function profileExperiences(profile: Profile): ExperienceEntry[] {
  if (profile.experiences) return profile.experiences;
  const { experienceCompany: company, experienceRole: role, experienceStart: start,
    experienceEnd: end, experienceDuration: duration, experience: details } = profile;
  return [company, role, start, end, duration, details].some(Boolean) ? [{ company, role, start, end, duration, details }] : [];
}

export function profileCertificates(profile: Profile): CertificateEntry[] {
  if (profile.certificates) return profile.certificates;
  const { certificateName: name, certificateIssuer: issuer, certificateDate: date, certificateUrl: url } = profile;
  const primary = [name, issuer, date, url].some(Boolean) ? [{ name, issuer, date, url }] : [];
  const additional = profile.additionalCertificates.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return [...primary, ...additional.map((name) => ({ ...emptyCertificate, name }))];
}
type SavedWorkspace = { profile: Profile; selected: string[]; opened: string[] };
const storageKey = 'firstrole-application-workspace-v1';

function readWorkspace(): SavedWorkspace {
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null');
    if (value && typeof value === 'object') {
      const profile = { ...emptyProfile };
      for (const key of Object.keys(profile) as ProfileFieldKey[]) {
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

const guestProfileKey = 'guest';

export function useApplicationWorkspace(account?: { userId: string; email: string }) {
  const [value, setValue] = useState(readWorkspace);
  const [storageWarning, setStorageWarning] = useState(false);
  const profileKey = account ? 'account:' + account.userId : guestProfileKey;
  const accountEmail = account?.email.toLowerCase();
  const [profileState, setProfileState] = useState<{ key: string; data: SavedProfile }>({ key: '', data: { profile: emptyProfile } });

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      const legacy = { profile: readWorkspace().profile };
      let data = await storedProfile(profileKey);
      if (!data) {
        const guest = accountEmail ? await storedProfile(guestProfileKey) ?? legacy : legacy;
        const matches = !accountEmail || guest.profile.email.trim().toLowerCase() === accountEmail;
        data = matches && Object.values(guest.profile).some(Boolean)
          ? await storedProfile(profileKey, (previous) => previous ?? guest)
          : undefined;
      }
      if (active) setProfileState({ key: profileKey, data: data ?? { profile: emptyProfile } });
    }
    void loadProfile().catch(() => {
      const legacy = readWorkspace().profile;
      const profile = !accountEmail || legacy.email.trim().toLowerCase() === accountEmail ? legacy : emptyProfile;
      if (active) setProfileState({ key: profileKey, data: { profile } });
    });
    return () => { active = false; };
  }, [profileKey, accountEmail]);

  async function saveProfile(profile: Profile | ((previous: Profile) => Profile) | undefined, resume?: SavedResume | null) {
    try {
      const data = await storedProfile(profileKey, (previous) => ({
        profile: typeof profile === 'function'
          ? profile({ ...emptyProfile, ...previous?.profile })
          : profile ?? previous?.profile ?? emptyProfile,
        resume: resume === undefined ? previous?.resume : resume ?? undefined,
      }));
      if (data) setProfileState((current) => current.key === profileKey ? { key: profileKey, data } : current);
      return Boolean(data);
    } catch {
      return false;
    }
  }

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setValue(readWorkspace());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function update(next: SavedWorkspace) {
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
      setValue(next);
      setStorageWarning(true);
      return false;
    }
  }

  return {
    ...value,
    profile: profileState.key === profileKey ? { ...emptyProfile, ...profileState.data.profile } : emptyProfile,
    resume: profileState.key === profileKey ? profileState.data.resume : undefined,
    profileKey,
    profileReady: profileState.key === profileKey,
    storageWarning,
    saveProfile,
    toggleJob: (id: string) => update({
      ...value,
      selected: value.selected.includes(id) ? value.selected.filter((selected) => selected !== id) : [...value.selected, id],
    }),
    selectJobs: (ids: string[]) => update({ ...value, selected: [...new Set([...value.selected, ...ids])] }),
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
    ['State', profile.state], ['Preferred work location', profile.preferredLocation],
    ['Skills', profile.skills], ['Availability', profile.availability], ['Work authorization', profile.workAuthorization],
    ['Degree', profile.degree], ['Institution', profile.institution], ['Major', profile.major],
    ['Education start year', profile.educationStartYear], ['Graduation year', profile.graduationYear],
    ['10th percentage', profile.tenthPercentage], ['12th percentage', profile.twelfthPercentage],
    ['Graduation CGPA (out of 10)', profile.graduationCgpa], ['Additional education', profile.education],
    ...profileExperiences(profile).flatMap(({ company, role, start, end, duration, details }) => [
      ['Company', company], ['Role', role], ['Start date', start], ['End date', end],
      ['Duration', duration], ['Responsibilities', details],
    ]),
    ...profileCertificates(profile).flatMap(({ name, issuer, date, url }) => [
      ['Certification', name], ['Issuer', issuer], ['Issue date', date], ['Credential link', url],
    ]),
    ['LinkedIn', profile.linkedIn], ['GitHub', profile.gitHub],
    ['Portfolio', profile.portfolio], ['Resume', profile.resumeLink], ['Introduction', profile.summary],
  ];
  return rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');
}
