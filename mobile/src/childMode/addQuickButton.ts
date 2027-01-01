import { Alert } from 'react-native';
import NativeProtection, {
  type ChildModeStatus,
} from '../native/NativeProtection';

/** Android asks to add the button; if it cannot, the parent reads how. */
export async function addQuickButton(
  state: ChildModeStatus['quickSettingsButton'],
): Promise<void> {
  if (state !== 'by_hand') {
    const added = await NativeProtection?.addQuickSettingsButton().catch(
      () => false,
    );
    if (added) {
      return;
    }
  }
  Alert.alert(
    'Add it yourself',
    'Swipe down twice from the top of the screen and tap the pencil or Edit. Then drag "Child mode" to your buttons.',
  );
}
