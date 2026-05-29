import { StyleSheet, Text, View } from 'react-native';

export default function NewMemoryScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Record a new memory — form will go here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 16, textAlign: 'center', paddingHorizontal: 24 },
});
