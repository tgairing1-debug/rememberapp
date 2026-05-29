import { StyleSheet, Text, View } from 'react-native';

export default function ProfilesScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>People — your loved ones' profiles will appear here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 16, textAlign: 'center', paddingHorizontal: 24 },
});
