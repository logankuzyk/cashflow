import { Readable } from 'node:stream';

import * as logger from 'firebase-functions/logger';
import type { OAuth2Client } from 'google-auth-library';
import { google, type drive_v3 } from 'googleapis';
import { v4 as uuidv4 } from 'uuid';

import { AppError } from '@src/api/errors.js';
import { db } from '@src/config/firebase.js';
import { createConverter } from '@src/converters/index.js';
import { driveWatchDoc, type DriveWatch } from '@src/schemas/index.js';

const driveWatchConverter = createConverter(driveWatchDoc);
const driveWatchesCollection = db.collection('driveWatches').withConverter(driveWatchConverter);

type DriveClient = ReturnType<typeof google.drive>;

function getDrive(oauth2Client: OAuth2Client): DriveClient {
  return google.drive({ auth: oauth2Client, version: 'v3' });
}

const EXTENSION_TO_MIME: Record<string, string> = {
  csv: 'text/csv',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  pdf: 'application/pdf',
  png: 'image/png',
  tsv: 'text/tab-separated-values',
  txt: 'text/plain',
  webp: 'image/webp',
};

function normalizeContentType(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    return '';
  }
  const base = raw.split(';')[0]?.trim().toLowerCase() ?? '';
  return base;
}

function inferMimeFromFileName(fileName: string | undefined): string | undefined {
  if (fileName === undefined || fileName === '') {
    return undefined;
  }
  const dot = fileName.lastIndexOf('.');
  if (dot === -1 || dot === fileName.length - 1) {
    return undefined;
  }
  const ext = fileName.slice(dot + 1).toLowerCase();
  return EXTENSION_TO_MIME[ext];
}

/** Drive `alt=media` downloads often report `application/octet-stream`; Gemini rejects that for inline data. */
export function resolveDownloadedMimeType({
  contentTypeHeader,
  driveMimeType,
  fileName,
}: {
  contentTypeHeader: string | undefined;
  driveMimeType: string | undefined;
  fileName: string | undefined;
}): string {
  const metaNorm = normalizeContentType(driveMimeType);
  const headerNorm = normalizeContentType(contentTypeHeader);

  let mime = '';
  if (metaNorm !== '' && metaNorm !== 'application/octet-stream') {
    mime = metaNorm;
  } else if (headerNorm !== '' && headerNorm !== 'application/octet-stream') {
    mime = headerNorm;
  } else if (metaNorm !== '') {
    mime = metaNorm;
  } else {
    mime = headerNorm;
  }

  if (mime === '' || mime === 'application/octet-stream') {
    const inferred = inferMimeFromFileName(fileName);
    if (inferred !== undefined) {
      mime = inferred;
    }
  }

  if (mime === '') {
    return 'application/octet-stream';
  }
  return mime;
}

function toDriveError(context: string, error: unknown): AppError {
  const message = error instanceof Error ? error.message : String(error);
  logger.error(context, { error });
  return AppError.driveError(`${context}: ${message}`, { error: message });
}

function toFirestoreWatchError(context: string, error: unknown): AppError {
  const message = error instanceof Error ? error.message : String(error);
  logger.error(context, { error });
  return AppError.internal(`${context}: ${message}`);
}

export async function createFolder({
  name,
  oauth2Client,
  parentFolderId,
}: {
  name: string;
  oauth2Client: OAuth2Client;
  parentFolderId?: string;
}): Promise<{ folderId: string; folderUrl: string }> {
  const drive = getDrive(oauth2Client);
  try {
    const { data } = await drive.files.create({
      fields: 'id, webViewLink',
      requestBody: {
        mimeType: 'application/vnd.google-apps.folder',
        name,
        ...(parentFolderId ? { parents: [parentFolderId] } : {}),
      },
    });
    if (typeof data.id !== 'string' || data.id.length === 0) {
      throw AppError.driveError('Create folder succeeded but response had no id');
    }
    return {
      folderId: data.id,
      folderUrl: data.webViewLink ?? `https://drive.google.com/drive/folders/${data.id}`,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to create Drive folder', error);
  }
}

export type ListedDriveFile = {
  createdTime: string;
  id: string;
  mimeType: string;
  name: string;
  size: string;
  webViewLink: string;
};

export async function listFolderFiles({
  folderId,
  oauth2Client,
}: {
  folderId: string;
  oauth2Client: OAuth2Client;
}): Promise<ListedDriveFile[]> {
  const drive = getDrive(oauth2Client);
  const files: ListedDriveFile[] = [];
  let pageToken: string | undefined;

  try {
    for (;;) {
      const folderQuery = `'${folderId}' in parents and trashed = false`;
      // Drive list pagination must request pages sequentially.
      // eslint-disable-next-line no-await-in-loop -- sequential Drive API pagination
      const { data } = await drive.files.list({
        fields:
          'files(createdTime,id,mimeType,name,size,webViewLink), nextPageToken',
        includeItemsFromAllDrives: true,
        pageSize: 100,
        pageToken,
        // Drive API query parameter name is `q`.
        // eslint-disable-next-line id-length -- Drive API parameter name
        q: folderQuery,
        supportsAllDrives: true,
      });
      for (const file of data.files ?? []) {
        const { id, mimeType, name } = file;
        if (
          id === undefined ||
          id === null ||
          id === '' ||
          name === undefined ||
          name === null ||
          name === '' ||
          mimeType === undefined ||
          mimeType === null ||
          mimeType === ''
        ) {
          continue;
        }
        files.push({
          createdTime: file.createdTime ?? '',
          id,
          mimeType,
          name,
          size: file.size ?? '',
          webViewLink: file.webViewLink ?? '',
        });
      }
      const next = data.nextPageToken;
      if (next === undefined || next === null || next === '') {
        break;
      }
      pageToken = next;
    }
    return files;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to list Drive folder files', error);
  }
}

export async function downloadFile({
  fileId,
  oauth2Client,
}: {
  fileId: string;
  oauth2Client: OAuth2Client;
}): Promise<{ content: Buffer; mimeType: string }> {
  const drive = getDrive(oauth2Client);
  try {
    const { data: meta } = await drive.files.get({
      fields: 'mimeType,name',
      fileId,
    });
    const { data, headers } = await drive.files.get(
      { alt: 'media', fileId },
      { responseType: 'arraybuffer' },
    );
    const headerRaw = typeof headers['content-type'] === 'string' ? headers['content-type'] : undefined;
    const mimeType = resolveDownloadedMimeType({
      contentTypeHeader: headerRaw,
      driveMimeType: meta.mimeType ?? undefined,
      fileName: meta.name ?? undefined,
    });
    const content = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
    return { content, mimeType };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to download Drive file', error);
  }
}

export async function uploadFile({
  content,
  folderId,
  mimeType,
  name,
  oauth2Client,
}: {
  content: Buffer;
  folderId: string;
  mimeType: string;
  name: string;
  oauth2Client: OAuth2Client;
}): Promise<{ fileId: string; webViewLink: string }> {
  const drive = getDrive(oauth2Client);
  try {
    const { data } = await drive.files.create({
      fields: 'id, webViewLink',
      media: {
        body: Readable.from(content),
        mimeType,
      },
      requestBody: {
        name,
        parents: [folderId],
      },
      supportsAllDrives: true,
    });
    if (typeof data.id !== 'string' || data.id.length === 0) {
      throw AppError.driveError('Upload succeeded but response had no file id');
    }
    return {
      fileId: data.id,
      webViewLink: data.webViewLink ?? `https://drive.google.com/file/d/${data.id}/view`,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to upload file to Drive', error);
  }
}

export async function registerWatch({
  accountId,
  channelId,
  folderId,
  oauth2Client,
  userId,
  webhookUrl,
}: {
  accountId: string;
  channelId: string;
  folderId: string;
  oauth2Client: OAuth2Client;
  userId: string;
  webhookUrl: string;
}): Promise<DriveWatch> {
  const drive = getDrive(oauth2Client);

  try {
    const { data: startData } = await drive.changes.getStartPageToken({
      supportsAllDrives: true,
    });
    const { startPageToken } = startData;
    if (startPageToken === undefined || startPageToken === null || startPageToken === '') {
      throw AppError.driveError('Drive changes.getStartPageToken returned no startPageToken');
    }

    const { data: channel } = await drive.changes.watch({
      includeItemsFromAllDrives: true,
      pageToken: startPageToken,
      requestBody: {
        address: webhookUrl,
        id: channelId,
        token: folderId,
        type: 'web_hook',
      },
      supportsAllDrives: true,
    });

    const { expiration: expirationRaw, resourceId } = channel;
    if (resourceId === undefined || resourceId === null || resourceId === '') {
      throw AppError.driveError('Drive changes.watch returned no resourceId');
    }
    if (expirationRaw === undefined || expirationRaw === null || expirationRaw === '') {
      throw AppError.driveError('Drive changes.watch returned no expiration');
    }

    const expiration = new Date(Number.parseInt(expirationRaw, 10));
    const createdAt = new Date();
    const watch: DriveWatch = {
      accountId,
      channelId,
      createdAt,
      expiration,
      folderId,
      id: channelId,
      pageToken: startPageToken,
      resourceId,
      userId,
    };

    try {
      await driveWatchesCollection.doc(channelId).set(watch);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw toFirestoreWatchError('Failed to save Drive watch document', error);
    }
    return watch;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to register Drive watch', error);
  }
}

export async function stopWatch({
  channelId,
  oauth2Client,
  resourceId,
}: {
  channelId: string;
  oauth2Client: OAuth2Client;
  resourceId: string;
}): Promise<void> {
  const drive = getDrive(oauth2Client);
  try {
    await drive.channels.stop({
      requestBody: {
        id: channelId,
        resourceId,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to stop Drive watch channel', error);
  }

  try {
    await driveWatchesCollection.doc(channelId).delete();
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toFirestoreWatchError('Failed to delete Drive watch document', error);
  }
}

export async function getChanges({
  oauth2Client,
  pageToken,
}: {
  oauth2Client: OAuth2Client;
  pageToken: string;
}): Promise<{ changes: drive_v3.Schema$Change[]; newPageToken: string | null }> {
  const drive = getDrive(oauth2Client);
  try {
    const { data } = await drive.changes.list({
      includeItemsFromAllDrives: true,
      pageSize: 100,
      pageToken,
      supportsAllDrives: true,
    });
    const { newStartPageToken, nextPageToken } = data;
    const newPageToken =
      newStartPageToken !== undefined && newStartPageToken !== null && newStartPageToken !== ''
        ? newStartPageToken
        : nextPageToken !== undefined && nextPageToken !== null && nextPageToken !== ''
          ? nextPageToken
          : null;
    return { changes: data.changes ?? [], newPageToken };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to list Drive changes', error);
  }
}

export async function renewWatch({
  oauth2Client,
  watchId,
  webhookUrl,
}: {
  oauth2Client: OAuth2Client;
  watchId: string;
  webhookUrl: string;
}): Promise<DriveWatch> {
  const snapshot = await driveWatchesCollection.doc(watchId).get();
  if (snapshot.exists !== true) {
    throw AppError.notFound(`Drive watch not found: ${watchId}`);
  }
  const existing = snapshot.data();
  if (existing === undefined) {
    throw AppError.notFound(`Drive watch not found: ${watchId}`);
  }

  const drive = getDrive(oauth2Client);
  const newChannelId = uuidv4();

  try {
    await drive.channels.stop({
      requestBody: {
        id: existing.channelId,
        resourceId: existing.resourceId,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to stop existing Drive watch channel', error);
  }

  try {
    const { data: startData } = await drive.changes.getStartPageToken({
      supportsAllDrives: true,
    });
    const { startPageToken } = startData;
    if (startPageToken === undefined || startPageToken === null || startPageToken === '') {
      throw AppError.driveError('Drive changes.getStartPageToken returned no startPageToken');
    }

    const { data: channel } = await drive.changes.watch({
      includeItemsFromAllDrives: true,
      pageToken: startPageToken,
      requestBody: {
        address: webhookUrl,
        id: newChannelId,
        token: existing.folderId,
        type: 'web_hook',
      },
      supportsAllDrives: true,
    });

    const { expiration: expirationRaw, resourceId } = channel;
    if (resourceId === undefined || resourceId === null || resourceId === '') {
      throw AppError.driveError('Drive changes.watch returned no resourceId');
    }
    if (expirationRaw === undefined || expirationRaw === null || expirationRaw === '') {
      throw AppError.driveError('Drive changes.watch returned no expiration');
    }

    const expiration = new Date(Number.parseInt(expirationRaw, 10));
    const createdAt = new Date();
    const updated: DriveWatch = {
      accountId: existing.accountId,
      channelId: newChannelId,
      createdAt,
      expiration,
      folderId: existing.folderId,
      id: newChannelId,
      pageToken: startPageToken,
      resourceId,
      userId: existing.userId,
    };

    try {
      const batch = db.batch();
      batch.delete(driveWatchesCollection.doc(watchId));
      batch.set(driveWatchesCollection.doc(newChannelId), updated);
      await batch.commit();
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw toFirestoreWatchError('Failed to update Drive watch documents', error);
    }

    return updated;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw toDriveError('Failed to renew Drive watch', error);
  }
}
