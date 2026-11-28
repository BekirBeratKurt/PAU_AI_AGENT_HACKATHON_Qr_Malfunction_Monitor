import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Kameradan veya galeriden görsel seçer ve mobil ağda hızlı yüklenmesi için
 * en fazla 1024px genişliğe, %65 kalite JPEG'e sıkıştırır.
 */
export async function pickAndCompressImage(
  source: 'camera' | 'library'
): Promise<string | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Kamera İzni Gerekli',
        'Fotoğraf çekebilmek için Ayarlar üzerinden kamera izni vermelisiniz.'
      );
      return null;
    }
  } else {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Galeri İzni Gerekli',
        'Fotoğraf seçebilmek için Ayarlar üzerinden fotoğraf izni vermelisiniz.'
      );
      return null;
    }
  }

  const pickerResult =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.7,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.7,
        });

  if (pickerResult.canceled || !pickerResult.assets || pickerResult.assets.length === 0) {
    return null;
  }

  const asset = pickerResult.assets[0];
  if (!asset?.uri) {
    return null;
  }

  try {
    const context = ImageManipulator.manipulate(asset.uri);
    if (asset.width && asset.width > 1024) {
      context.resize({ width: 1024 });
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({
      compress: 0.65,
      format: SaveFormat.JPEG,
    });
    return saved.uri;
  } catch {
    return asset.uri;
  }
}
