import * as SplashScreen from 'expo-splash-screen';
import { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Switch, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useGame } from '../store/GameContext';

export default function Onboarding() {
  useEffect(() => { SplashScreen.hideAsync(); }, []);
  const [name, setName] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const { setUsername } = useGame();
  const router = useRouter();

  const start = () => {
    if (!ageConfirmed) {
      Alert.alert('Age requirement', 'You must be 13 years or older to use this app.');
      return;
    }
    setUsername(name.trim() || 'Player');
    router.replace('/(tabs)');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.container}>
      <View style={s.content}>
        <Text style={s.title}>MusicInvestor</Text>
        <Text style={s.subtitle}>Call albums before they blow up.</Text>
        <TextInput
          style={s.input}
          placeholder="Choose a username"
          placeholderTextColor="#666"
          value={name}
          onChangeText={setName}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <View style={s.ageRow}>
          <Switch value={ageConfirmed} onValueChange={setAgeConfirmed} trackColor={{ false: '#333', true: '#22c55e' }} thumbColor="#fff" />
          <Text style={s.ageText}>I am 13 years or older</Text>
        </View>
        <Text style={s.disclaimer}>Simulation game. No real money.</Text>
        <Text style={s.cash}>Start with 10,000 Virtual Points</Text>
        <TouchableOpacity style={s.btn} onPress={start} activeOpacity={0.8}>
          <Text style={s.btnText}>Let's go</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a', justifyContent: 'center', padding: 24 },
  content: { gap: 16 },
  title: { fontSize: 32, fontWeight: '700', color: '#fff', textAlign: 'center' },
  subtitle: { fontSize: 16, color: '#888', textAlign: 'center', marginBottom: 24 },
  input: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, color: '#fff', fontSize: 18 },
  ageRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ageText: { fontSize: 14, color: '#888' },
  disclaimer: { fontSize: 13, color: '#666', textAlign: 'center', fontStyle: 'italic' },
  cash: { fontSize: 15, color: '#22c55e', textAlign: 'center', fontWeight: '600' },
  btn: { backgroundColor: '#22c55e', borderRadius: 12, padding: 18, marginTop: 16 },
  btnText: { color: '#000', fontSize: 18, fontWeight: '700', textAlign: 'center' },
});
