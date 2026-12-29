/**
 * Adversarial security test cases for /players/{userId} Firestore rules.
 * Mirrors security_spec.md Dirty Dozen verification checklist.
 */
export const FIRESTORE_RULES_TEST_MATRIX = [
  {
    name: 'Unauthenticated read on /players/user_1',
    auth: null,
    op: 'get',
    path: '/players/user_1',
    expectAllow: false,
  },
  {
    name: 'Cross-user read on /players/user_2 by user_1',
    auth: { uid: 'user_1', email_verified: true },
    op: 'get',
    path: '/players/user_2',
    expectAllow: false,
  },
  {
    name: 'Collection list query on /players',
    auth: { uid: 'user_1', email_verified: true },
    op: 'list',
    path: '/players',
    expectAllow: false,
  },
  {
    name: 'Owner create with injected isAdmin field',
    auth: { uid: 'user_1', email_verified: true },
    op: 'create',
    path: '/players/user_1',
    payload: { ownerId: 'user_1', isAdmin: true },
    expectAllow: false,
  },
  {
    name: 'Owner update trying to mutate ownerId or createdAt',
    auth: { uid: 'user_1', email_verified: true },
    op: 'update',
    path: '/players/user_1',
    payload: { ownerId: 'attacker_uid' },
    expectAllow: false,
  },
  {
    name: 'Owner create with out-of-bounds upgrade level (>10)',
    auth: { uid: 'user_1', email_verified: true },
    op: 'create',
    path: '/players/user_1',
    payload: { upgrades: { hp: 99, stamina: 0, attack: 0, speed: 0, cooldown: 0 } },
    expectAllow: false,
  },
  {
    name: 'Valid owner create with serverTimestamp and bounded fields',
    auth: { uid: 'user_1', email_verified: true },
    op: 'create',
    path: '/players/user_1',
    expectAllow: true,
  },
] as const;
