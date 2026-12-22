import { Linking, Platform } from 'react-native';
import { openMailApp } from '../modules/open-mail';

const WEBMAIL: Record<string, string> = {
  'gmail.com': 'https://mail.google.com',
  'googlemail.com': 'https://mail.google.com',
  'outlook.com': 'https://outlook.live.com',
  'hotmail.com': 'https://outlook.live.com',
  'live.com': 'https://outlook.live.com',
  'yahoo.com': 'https://mail.yahoo.com',
  'yahoo.co.in': 'https://mail.yahoo.com',
  'yahoo.in': 'https://mail.yahoo.com',
};

/** Opens the student's inbox: the phone's email app, else their email's website. False when neither could be opened. */
export async function openMail(email: string): Promise<boolean> {
  if (openMailApp()) return true;
  const site = WEBMAIL[email.split('@')[1]?.trim().toLowerCase() ?? ''];
  for (const url of [Platform.OS === 'ios' ? 'message://' : null, site ?? null]) {
    if (!url) continue;
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // The next way.
    }
  }
  return false;
}
