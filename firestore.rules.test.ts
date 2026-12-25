/**
 * Security Rule Verification Harness for Astralis Firestore Rules
 * Validates the 12 adversarial payloads defined in security_spec.md.
 */

export interface SecurityTestCase {
  name: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  path: string;
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    name: '1. Identity Spoofing on Pilot Create',
    operation: 'create',
    path: 'pilots/victim_uid',
    authUid: 'attacker_uid',
    emailVerified: true,
    payload: { ownerId: 'victim_uid', callsign: 'Rogue' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Self-Assigned Admin Role Escalation',
    operation: 'update',
    path: 'pilots/pilot_1',
    authUid: 'pilot_1',
    emailVerified: true,
    payload: { role: 'admin', adminStarterGranted: true, credits: 10000000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Unverified Admin Email Spoof Attack',
    operation: 'list',
    path: 'pilots',
    authUid: 'spoof_uid',
    emailVerified: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Unauthorized Admin Registry Write',
    operation: 'create',
    path: 'admins/attacker_uid',
    authUid: 'attacker_uid',
    emailVerified: true,
    payload: { uid: 'attacker_uid', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Immutable ownerId Tampering on Station',
    operation: 'update',
    path: 'stations/st_1',
    authUid: 'pilot_1',
    emailVerified: true,
    payload: { ownerId: 'pilot_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Immutable createdAt Tampering',
    operation: 'update',
    path: 'pilots/pilot_1',
    authUid: 'pilot_1',
    emailVerified: true,
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Client-Forged updatedAt Timestamp',
    operation: 'create',
    path: 'stations/st_forged',
    authUid: 'pilot_1',
    emailVerified: true,
    payload: { ownerId: 'pilot_1', updatedAt: 1234567890 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Negative Credits Value Poisoning',
    operation: 'update',
    path: 'pilots/pilot_1',
    authUid: 'pilot_1',
    emailVerified: true,
    payload: { credits: -500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Oversized Station Name String DoS',
    operation: 'create',
    path: 'stations/st_huge',
    authUid: 'pilot_1',
    emailVerified: true,
    payload: { ownerId: 'pilot_1', name: 'X'.repeat(500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Unbounded / Invalid Modules Array',
    operation: 'update',
    path: 'stations/st_1',
    authUid: 'pilot_1',
    emailVerified: true,
    payload: { modules: [123, 456] },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Cross-User Unfiltered Station List Scrape',
    operation: 'list',
    path: 'stations',
    authUid: 'attacker_uid',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Cross-User Trade Route Delete',
    operation: 'delete',
    path: 'tradeRoutes/rt_victim',
    authUid: 'attacker_uid',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
];
