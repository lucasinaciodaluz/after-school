import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Constants from "expo-constants";
import { Activity } from "@after-school/types";

const API_URL =
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ??
  process.env.EXPO_PUBLIC_API_URL ??
  "http://localhost:3000";

const DEMO_INPUT = {
  children: [
    {
      id: "demo-1",
      name: "Criança Demo",
      birthDate: "2021-05-10",
      interests: ["historias", "musica"],
      level: "explorando",
    },
  ],
  timePerDay: "15-30",
  bestMoments: ["antes-dormir"],
  goal: "norte",
  multiChildMode: "1a1",
};

export default function HomeScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<Activity | null>(null);

  async function fetchSuggestion() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/agents/suggest-activity`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(DEMO_INPUT),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setSuggestion(Activity.parse(await res.json()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro desconhecido.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>After School</Text>
      <Text style={styles.subtitle}>
        Scaffold nativo · consome a mesma API do web
      </Text>

      <Pressable
        style={styles.button}
        onPress={fetchSuggestion}
        disabled={loading}
      >
        <Text style={styles.buttonText}>
          {loading ? "Gerando..." : "Pedir sugestão demo"}
        </Text>
      </Pressable>

      {loading && <ActivityIndicator style={styles.loader} />}

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {suggestion && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{suggestion.title}</Text>
          <Text style={styles.cardText}>{suggestion.why}</Text>
          <Text style={styles.cardText}>{suggestion.howTo}</Text>
          <Text style={styles.cardMeta}>
            {suggestion.durationMinutes} min · para {suggestion.target}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingTop: 48,
    gap: 16,
  },
  title: { fontSize: 28, fontWeight: "700" },
  subtitle: { fontSize: 15, color: "#666" },
  button: {
    backgroundColor: "#111",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  loader: { marginTop: 16 },
  errorBox: {
    backgroundColor: "#fee",
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
  },
  errorText: { color: "#b00" },
  card: {
    backgroundColor: "#f6f6f6",
    padding: 16,
    borderRadius: 12,
    marginTop: 12,
    gap: 8,
  },
  cardTitle: { fontSize: 18, fontWeight: "600" },
  cardText: { fontSize: 14, color: "#333" },
  cardMeta: { fontSize: 12, color: "#666", marginTop: 4 },
});
