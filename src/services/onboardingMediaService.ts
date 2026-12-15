/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Low-Bandwidth Media Compression, Storage Upload & "Viaja Comigo" Live Share Service
 */

import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from './firebase';

export interface LiveTripSharePayload {
  shareId: string;
  originName: string;
  destinationName: string;
  driverName: string;
  driverVerified: boolean;
  driverVoiceUrl?: string;
  vehicleModel: string;
  plateNumber: string;
  lat: number;
  lng: number;
  status: string;
  fareAOA: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Compresses an image file client-side before upload to conserve mobile data on 3G/4G Luanda networks.
 */
export async function compressImageForLowBandwidth(
  file: File,
  maxDimension: number = 960,
  quality: number = 0.72
): Promise<Blob> {
  if (file.type === 'application/pdf') {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;

      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          resolve(blob || file);
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao converter ficheiro.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha na leitura do ficheiro.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Uploads driver verification document (Livrete, BI, Carta de Condução) to private Firebase Storage.
 */
export async function uploadDriverVerificationDocument(
  uid: string,
  docType: 'livrete' | 'bi' | 'carta',
  file: File
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sessão inválida para envio de documentos.');
  }

  const compressedBlob = await compressImageForLowBandwidth(file, 900, 0.7);
  const ext = file.type === 'application/pdf' ? 'pdf' : 'jpg';
  const storageRef = ref(storage, `driver_docs/${uid}/${docType}_${Date.now()}.${ext}`);

  try {
    await uploadBytes(storageRef, compressedBlob, {
      contentType: file.type === 'application/pdf' ? 'application/pdf' : 'image/jpeg'
    });
    return await getDownloadURL(storageRef);
  } catch (err) {
    console.warn('[RIDING.ao Storage Fallback]:', err);
    if (compressedBlob.size <= 180 * 1024) {
      return await blobToDataUrl(compressedBlob);
    }
    throw new Error('Não foi possível enviar o documento. Verifique a ligação ou tente uma foto mais leve.');
  }
}

/**
 * Uploads 4-second driver welcome audio clip to Firebase Storage (with compact data URL fallback).
 */
export async function uploadDriverWelcomeAudio(uid: string, audioBlob: Blob): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Sessão inválida para gravação de voz.');
  }

  const mime = audioBlob.type || 'audio/webm';
  const ext = mime.includes('mp4') ? 'm4a' : 'webm';
  const storageRef = ref(storage, `driver_voices/${uid}/welcome.${ext}`);

  try {
    await uploadBytes(storageRef, audioBlob, { contentType: mime });
    return await getDownloadURL(storageRef);
  } catch (err) {
    console.warn('[RIDING.ao Voice Storage Fallback]:', err);
    if (audioBlob.size <= 250 * 1024) {
      return await blobToDataUrl(audioBlob);
    }
    throw new Error('Não foi possível guardar o áudio de boas-vindas.');
  }
}

/**
 * Publishes or updates a public "Viaja Comigo" live trip tracking snapshot for WhatsApp sharing.
 */
export async function publishLiveTripShare(payload: LiveTripSharePayload): Promise<string> {
  const cleanPayload: LiveTripSharePayload = {
    shareId: payload.shareId,
    originName: payload.originName,
    destinationName: payload.destinationName,
    driverName: payload.driverName,
    driverVerified: Boolean(payload.driverVerified),
    driverVoiceUrl: payload.driverVoiceUrl || '',
    vehicleModel: payload.vehicleModel,
    plateNumber: payload.plateNumber,
    lat: payload.lat,
    lng: payload.lng,
    status: payload.status,
    fareAOA: payload.fareAOA,
    createdAt: payload.createdAt,
    updatedAt: payload.updatedAt
  };

  try {
    await setDoc(doc(db, 'live_shares', payload.shareId), cleanPayload, { merge: true });
  } catch (err) {
    console.warn('[RIDING.ao LiveShare Sync]:', err);
  }

  // Always cache local fallback for immediate preview in current browser
  try {
    localStorage.setItem(`riding_live_share_${payload.shareId}`, JSON.stringify(cleanPayload));
  } catch {
    // Ignore storage quota errors
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://riding1.web.app';
  return `${origin}/live/${payload.shareId}`;
}

export function subscribeToLiveTripShare(
  shareId: string,
  onUpdate: (data: LiveTripSharePayload | null) => void
): () => void {
  // Check local fallback immediately so preview renders in milliseconds
  try {
    const cached = localStorage.getItem(`riding_live_share_${shareId}`);
    if (cached) {
      onUpdate(JSON.parse(cached) as LiveTripSharePayload);
    }
  } catch {
    // Ignore
  }

  const unsub = onSnapshot(
    doc(db, 'live_shares', shareId),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as LiveTripSharePayload);
      }
    },
    (err) => {
      console.warn('[RIDING.ao LiveShare Listener]:', err.message);
    }
  );

  return unsub;
}
