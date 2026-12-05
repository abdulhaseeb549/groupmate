import { DialogButtons, DialogFrame, DialogMessage, DialogTitle } from './settings/DialogFrame';

type Props = {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Colors the confirm button coral instead of purple. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * RN's Alert.alert is unreliable on web (react-native-web maps it to a
 * native window.confirm(), which automation and some browsers swallow
 * silently) and looks like a browser dialog rather than the app. This is
 * real app UI instead, so it behaves and looks the same everywhere.
 *
 * New look (Dec 2026): a 28-radius white card, a Cabinet Grotesk title and
 * two pill buttons (see settings/DialogFrame).
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <DialogFrame visible={visible} onClose={onCancel}>
      <DialogTitle>{title}</DialogTitle>
      {message ? <DialogMessage>{message}</DialogMessage> : null}
      <DialogButtons
        cancelLabel={cancelLabel}
        confirmLabel={confirmLabel}
        onCancel={onCancel}
        onConfirm={onConfirm}
        destructive={destructive}
      />
    </DialogFrame>
  );
}
