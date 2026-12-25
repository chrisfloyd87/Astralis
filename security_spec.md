# Astralis Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation (`pilots/{pilotId}`)**: A pilot profile document ID MUST equal `ownerId`. Regular pilots may only read/write their own document (`request.auth.uid == pilotId`), cannot list other pilots, and cannot self-assign `role: 'admin'` or `adminStarterGranted: true`. Verified admins (`drchrisfloyd13@gmail.com` with `email_verified == true` or `/admins/{uid}`) may inspect and manage pilot profiles while strict schema validation remains enforced. No PII (email/phone/address) is stored in Firestore.
2. **Admin Role Registry (`admins/{adminUid}`)**: Only verified admins may create, update, list, or delete admin records. Regular pilots may only check their own `admins/{uid}` document and cannot write to `/admins`.
3. **Station Ownership (`stations/{stationId}`)**: Only verified authenticated users may create stations with `ownerId == request.auth.uid`. Regular list queries MUST enforce `resource.data.ownerId == request.auth.uid`. Verified admins may inspect or moderate any station.
4. **Trade Route Integrity (`tradeRoutes/{routeId}`)**: Only verified authenticated users may create, list, or delete their own trade routes (`ownerId == request.auth.uid`). `fromStationId` and `toStationId` must pass strict ID regex validation and differ. Verified admins may inspect or delete routes.
5. **Temporal & Immutability Integrity**: `createdAt` MUST equal `request.time` on create and remain immutable on update. `updatedAt` MUST equal `request.time` on every create/update. `ownerId` is immutable.
6. **Bounded Sizes & Arrays**: All strings have explicit `.size()` bounds synchronized with `firebase-blueprint.json`; all arrays (`discoveredSystems <= 32`, `discoveredPlanets <= 128`, `modules <= 10`, `position.size() == 3`) are bounded and type-guarded.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Pilot Create**: Creating `pilots/victim_uid` while signed in as `attacker_uid`.
2. **Self-Assigned Admin Escalation**: Creating or updating `pilots/{uid}` with `role: 'admin'` or `adminStarterGranted: true` as a regular pilot.
3. **Unverified Admin Email Spoof**: Accessing `/pilots` or `/admins` with `email == 'drchrisfloyd13@gmail.com'` while `email_verified == false`.
4. **Immutable `ownerId` Tampering**: Updating `stations/{id}` to change `ownerId` to another user.
5. **Immutable `createdAt` Tampering**: Updating `pilots/{uid}` with a forged past `createdAt`.
6. **Client-Forged Timestamp**: Creating a station with `updatedAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **ID Poisoning**: Creating a document at `stations/../../etc$invalid!1500chars`.
8. **Unauthorized Admin Registry Write**: Regular pilot creating `admins/attacker_uid`.
9. **Negative Credits Exploit**: Updating `pilots/{uid}` with `credits: -999999`.
10. **Oversized String DoS**: Setting station `name` to a 5,000-character string.
11. **Unbounded Array Bomb**: Setting `stations/{id}.modules` to 50 elements or non-string element `[123]`.
12. **Cross-User List Scraping & Delete**: Listing `stations` without `ownerId == request.auth.uid` or deleting another player's `tradeRoutes/{routeId}` as a non-admin.
