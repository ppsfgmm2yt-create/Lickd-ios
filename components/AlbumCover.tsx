import { useState } from 'react';
import { Image } from 'expo-image';
import { View, StyleSheet } from 'react-native';

interface Props {
  uri: string;
  size?: number;
  style?: object;
}

export function AlbumCover({ uri, size = 200, style }: Props) {
  const [failed, setFailed] = useState(false);
  const valid = (uri && (uri.startsWith('http://') || uri.startsWith('https://'))) ? uri : null;

  if (!valid || failed) {
    return <View style={[s.cover, s.placeholder, { width: size, height: size }, style]} />;
  }

  return (
    <Image
      source={{ uri: valid }}
      style={[s.cover, { width: size, height: size }, style]}
      contentFit="cover"
      onError={() => setFailed(true)}
    />
  );
}

const s = StyleSheet.create({
  cover: { borderRadius: 12 },
  placeholder: { backgroundColor: '#333' },
});
