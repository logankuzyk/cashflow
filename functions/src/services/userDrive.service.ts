import { FieldValue } from 'firebase-admin/firestore';
import type { OAuth2Client } from 'google-auth-library';

import { db } from '@src/config/firebase.js';
import { createFolder } from '@src/services/drive.service.js';

/**
 * Ensures a single top-level Drive folder "Cashflow App Data" exists and returns its id.
 */
export async function ensureCashflowDriveRootFolder({
  oauth2Client,
  userId,
}: {
  oauth2Client: OAuth2Client;
  userId: string;
}): Promise<string> {
  const userRef = db.collection('users').doc(userId);
  const snap = await userRef.get();
  const existing = (snap.data() as { driveRootFolderId?: string } | undefined)?.driveRootFolderId;
  if (typeof existing === 'string' && existing.length > 0) {
    return existing;
  }
  const { folderId } = await createFolder({
    name: 'Cashflow App Data',
    oauth2Client,
  });
  await userRef.set(
    {
      driveRootFolderId: folderId,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  return folderId;
}
