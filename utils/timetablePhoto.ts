import * as ImagePicker from 'expo-image-picker';
import { encode } from 'base64-arraybuffer';
import { readPickedBytes } from './filePicker';

export type TimetablePhoto = { base64: string; mimeType: 'image/jpeg' | 'image/png'; uri: string };

/** parse-timetable takes images of about 5 MB each. */
const MAX_BYTES = 5 * 1024 * 1024;

/** The web preview's fixtures put a picture here instead of opening a picker. */
export const timetablePhotoDevOverride: { pick?: (from: 'camera' | 'gallery') => Promise<TimetablePhoto | null> } = {};

/**
 * A timetable photo for parse-timetable (board ASnap). The phone's own
 * camera takes it (expo-image-picker; there is no in-app camera library),
 * or the student picks one from the gallery.
 */
export async function getTimetablePhoto(
  from: 'camera' | 'gallery'
): Promise<{ photo: TimetablePhoto | null; error: string | null }> {
  if (timetablePhotoDevOverride.pick) return { photo: await timetablePhotoDevOverride.pick(from), error: null };
  const permission =
    from === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return {
      photo: null,
      error: from === 'camera' ? 'GroupMate needs the camera to read your timetable.' : 'GroupMate needs your photos to read your timetable.',
    };
  }
  const options: ImagePicker.ImagePickerOptions = { base64: true, quality: 0.75, mediaTypes: ['images'] };
  const result = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) return { photo: null, error: null };
  const asset = result.assets[0];
  if ((asset.fileSize ?? 0) > MAX_BYTES) return { photo: null, error: 'That picture is too large. Try another.' };
  const bytes = await readPickedBytes(asset);
  if (!bytes) return { photo: null, error: 'Could not read that picture. Try again.' };
  if (bytes.byteLength > MAX_BYTES) return { photo: null, error: 'That picture is too large. Try another.' };
  const mimeType = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  return { photo: { base64: encode(bytes), mimeType, uri: asset.uri }, error: null };
}
