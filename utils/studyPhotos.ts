import * as ImagePicker from 'expo-image-picker';
import { encode } from 'base64-arraybuffer';
import { readPickedBytes } from './filePicker';

/** A page photo for the study agent: JPEG base64 plus a local uri to show it. */
export type StudyPhoto = { base64: string; uri: string };

/** About 5 MB of base64 a picture: what `read-study` takes. */
const MAX_BASE64 = 6_500_000;

/** One page from the camera (a notebook page, a syllabus, a book page). */
export async function takeStudyPhoto(): Promise<{ photo: StudyPhoto | null; error: string | null }> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return { photo: null, error: 'GroupMate needs the camera to read your page.' };
  const result = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.6, mediaTypes: ['images'] });
  if (result.canceled || !result.assets?.[0]) return { photo: null, error: null };
  return toPhoto(result.assets[0]);
}

/** Several pages from the gallery, in the order picked. */
export async function pickStudyPhotos(max: number): Promise<{ photos: StudyPhoto[]; error: string | null }> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { photos: [], error: 'GroupMate needs your photos to read those pages.' };
  const result = await ImagePicker.launchImageLibraryAsync({
    base64: true,
    quality: 0.6,
    mediaTypes: ['images'],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    orderedSelection: true,
  });
  if (result.canceled || !result.assets?.length) return { photos: [], error: null };
  const photos: StudyPhoto[] = [];
  for (const asset of result.assets.slice(0, max)) {
    const { photo, error } = await toPhoto(asset);
    if (error) return { photos, error };
    if (photo) photos.push(photo);
  }
  return { photos, error: null };
}

async function toPhoto(asset: ImagePicker.ImagePickerAsset): Promise<{ photo: StudyPhoto | null; error: string | null }> {
  const bytes = await readPickedBytes(asset);
  if (!bytes) return { photo: null, error: 'Could not read that photo. Try again.' };
  const base64 = encode(bytes);
  if (base64.length > MAX_BASE64) return { photo: null, error: 'That photo is too large. Take it from a little further away.' };
  return { photo: { base64, uri: asset.uri }, error: null };
}
