import { View, Text, StyleSheet } from 'react-native';

export default function CallsScreen() {
  return <View style={s.container}><Text style={s.text}>Calls</Text></View>;
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a', justifyContent: 'center', alignItems: 'center' },
  text: { color: '#888' },
});
