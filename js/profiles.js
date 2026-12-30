// Demo interface state only. These profiles do not authenticate anyone.
export const PROFILES = [
  { id: 'citizen', name: 'Citizen', description: 'Report neighbourhood issues and follow up on fixes.' },
  { id: 'coordinator', name: 'Ward Coordinator', description: 'Assess reports, merge duplicates and assign departments.' },
  { id: 'field', name: 'Field Department', description: 'Start assigned work and record resolutions.' }
];
const KEY = 'civiclens.demo-profile';
let current = null;
try { current = PROFILES.find(p => p.id === sessionStorage.getItem(KEY)) || null; } catch { /* Session storage may be unavailable. */ }
export function getProfile() { return current; }
export function signIn(id) {
  const profile = PROFILES.find(p => p.id === id);
  if (!profile) throw new Error('Unknown demo profile.');
  current = profile;
  try { sessionStorage.setItem(KEY, profile.id); } catch { /* Keep the profile in memory. */ }
  return profile;
}
export function signOut() {
  current = null;
  try { sessionStorage.removeItem(KEY); } catch { /* The in-memory profile is cleared. */ }
}
