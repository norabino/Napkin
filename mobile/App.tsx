// Aperçu mobile de NutriApp : le site Next.js (servi par Docker sur l'ordinateur) affiché dans une WebView.
// L'adresse du site est fournie par `make mobile` (EXPO_PUBLIC_SITE_URL = http://<ip-du-pc>:3000).
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

// Les types de react-native-webview 14 donnent `WebViewProps & undefined` (= never) par défaut :
// on fixe le paramètre générique à {} pour retrouver les props.
type Web = WebView<{}>;

const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function App() {
  const webview = useRef<Web>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        {error ? (
          <View style={styles.center}>
            <Text style={styles.title}>Site injoignable</Text>
            <Text style={styles.text}>{SITE_URL}</Text>
            <Text style={styles.text}>
              Vérifiez que le téléphone est sur le même Wi-Fi que l'ordinateur et que `make up` tourne.
            </Text>
            <Pressable
              style={styles.button}
              onPress={() => {
                setError(null);
                webview.current?.reload();
              }}
            >
              <Text style={styles.buttonText}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <WebView<{}>
            ref={webview}
            source={{ uri: SITE_URL }}
            style={styles.container}
            startInLoadingState
            renderLoading={() => (
              <View style={styles.center}>
                <ActivityIndicator size="large" />
              </View>
            )}
            onError={(e: { nativeEvent: { description: string } }) => setError(e.nativeEvent.description)}
            // Session (localStorage), envoi de photos et lecture des PDF dans la WebView
            domStorageEnabled
            javaScriptEnabled
            allowFileAccess
            allowsBackForwardNavigationGestures
            pullToRefreshEnabled
            mediaPlaybackRequiresUserAction={false}
            allowsInlineMediaPlayback
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 18, fontWeight: '600' },
  text: { textAlign: 'center', color: '#475569' },
  button: { marginTop: 8, backgroundColor: '#059669', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  buttonText: { color: '#fff', fontWeight: '600' },
});
